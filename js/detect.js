// Photo of a room → a first guess at the room: wall and floor colour, and which furniture is where.
// Runs inside the browser (Google MediaPipe, free). The photo is not sent anywhere or kept.
// It knows ~20 kinds of household things; positions are rough, people fix them in the editor.
import { palette } from './model/shape.js';
import { CATALOG } from './catalog.js';

const V = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite2/float16/1/efficientdet_lite2.tflite';
const IS = { bed: 'bed', couch: 'sofa', chair: 'chair', 'dining table': 'longtable', tv: 'tv', laptop: 'laptop', refrigerator: 'fridge', oven: 'stove', microwave: 'stove', sink: 'sink', 'potted plant': 'plant', vase: 'succulent', clock: 'clock', book: 'books', cat: 'cat', dog: 'dog', bench: 'bench' };
const MOST = { chair: 4, plant: 3, books: 2, sofa: 2 }; // more than this is usually a mistake

let det = null;
const detector = () => (det ??= (async () => {
  const { FilesetResolver, ObjectDetector } = await import(V + '/vision_bundle.mjs');
  return ObjectDetector.createFromOptions(await FilesetResolver.forVisionTasks(V + '/wasm'), { baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' }, scoreThreshold: 0.3, maxResults: 30, runningMode: 'IMAGE' });
})().catch((e) => { det = null; throw e; }));

function bandColor(canvas, y0, y1) {
  const w = canvas.width, y = Math.floor(canvas.height * y0), hh = Math.max(1, Math.floor(canvas.height * (y1 - y0)));
  const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, y, w, hh).data, px = [];
  const step = Math.max(1, Math.floor((w * hh) / 3000));
  for (let i = 0; i < w * hh; i += step) px.push([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]);
  const c = palette(px, 4)[0].map((v) => Math.round(v + (255 - v) * 0.18)); // a little lighter: photos of rooms are dark
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}

// → { wall, floor, found: [{ type, x, z, score }], failed }   x, z from -0.5 to 0.5 of the room
export async function readRoom(blob) {
  const bmp = await createImageBitmap(blob), k = Math.min(1, 1024 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d', { willReadFrequently: true }).drawImage(bmp, 0, 0, c.width, c.height);
  const out = { wall: bandColor(c, 0.05, 0.35), floor: bandColor(c, 0.82, 1), found: [], failed: false };
  try {
    const seen = {};
    for (const { categories: [cat], boundingBox: b } of (await detector()).detect(c).detections.sort((a, b2) => b2.categories[0].score - a.categories[0].score)) {
      const type = IS[cat.categoryName];
      if (!type || (seen[type] = (seen[type] || 0) + 1) > (MOST[type] || 1)) continue;
      const cx = (b.originX + b.width / 2) / c.width, foot = (b.originY + b.height) / c.height;
      out.found.push({ type, score: cat.score, x: cx - 0.5, z: Math.min(1, Math.max(0, (foot - 0.45) / 0.55)) - 0.5 }); // lower in the photo = nearer
    }
  } catch (e) { console.warn('object detector', e); out.failed = true; }
  return out;
}

// Turn the guess into items inside a place, pushing apart things that would overlap.
export function layOut(found, place) {
  const items = [], big = [];
  const sorted = [...found].sort((a, b) => !!CATALOG[a.type].top - !!CATALOG[b.type].top || b.score - a.score);
  for (const f of sorted) {
    const def = CATALOG[f.type], [iw, , id] = def.size, it = { id: crypto.randomUUID(), world: place.world, place: place.id, kind: 'furn', type: f.type, y: 0, rot: 0, s: 1 };
    const keep = (v, half, size) => Math.min(half - size / 2, Math.max(-half + size / 2, v));
    it.x = keep(f.x * place.w, place.w / 2, iw); it.z = keep(f.z * place.d, place.d / 2, id);
    if (def.wall) { if (place.outdoor) continue; it.wall = 0; delete it.y; }
    else {
      const desk = def.top && ['tv', 'laptop', 'books', 'succulent'].includes(f.type) && big.find((b) => ['desk', 'longtable', 'table', 'dresser'].includes(b.type) && !items.some((o) => o.on === b.id));
      if (desk) Object.assign(it, { on: desk.id, x: 0, y: CATALOG[desk.type].size[1] , z: 0 });
      else {
        const clash = () => big.some((b) => { const s = CATALOG[b.type].size; return Math.abs(b.x - it.x) < (s[0] + iw) / 2 - 0.05 && Math.abs(b.z - it.z) < (s[2] + id) / 2 - 0.05; });
        const x0 = it.x, z0 = it.z;
        for (let n = 1; clash() && n < 160; n++) { const a = n * 2.4, r = 0.12 * Math.sqrt(n) * 1.6; it.x = keep(x0 + Math.cos(a) * r, place.w / 2, iw); it.z = keep(z0 + Math.sin(a) * r, place.d / 2, id); }
        big.push(it);
      }
    }
    items.push(it);
  }
  return items;
}
