// Cut a thing out of its photo, on the phone itself (the photo is not sent anywhere).
// Uses Google's free MediaPipe "magic touch" segmenter: give it one point on the thing, get the thing's mask.
// It is downloaded the first time it is needed (~15 MB, then cached by the browser), only when I add a thing.
// If it cannot load, falls back to borderMask(): good enough on a plain table or wall.
//   cutout(canvas, point = {x, y} from 0 to 1) → { mask, how: 'ai' | 'plain' }
import { borderMask, largestBlob, fillHoles, area } from './shape.js';

const V = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/interactive_segmenter/magic_touch/float32/1/magic_touch.tflite';

let seg = null;
function segmenter() {
  if (!seg) seg = (async () => {
    const { FilesetResolver, InteractiveSegmenter } = await import(V + '/vision_bundle.mjs');
    const files = await FilesetResolver.forVisionTasks(V + '/wasm');
    return InteractiveSegmenter.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' },
      outputCategoryMask: true, outputConfidenceMasks: false,
    });
  })().catch((e) => { seg = null; throw e; });
  return seg;
}

// Start the download early (when the form opens) so the cut-out is quick when the photo arrives.
export function warmUp() { segmenter().catch(() => {}); }

async function aiMask(canvas, point) {
  const s = await segmenter();
  const res = s.segment(canvas, { keypoint: point });
  const cm = res.categoryMask;
  const w = cm.width, h = cm.height, raw = cm.getAsUint8Array();
  // the selected object is the label under the point, or else the rarer label
  const counts = new Map();
  for (let i = 0; i < raw.length; i++) counts.set(raw[i], (counts.get(raw[i]) || 0) + 1);
  const under = raw[Math.round(point.y * (h - 1)) * w + Math.round(point.x * (w - 1))];
  const rare = [...counts].sort((a, b) => a[1] - b[1])[0][0];
  const want = counts.size === 2 ? (under !== undefined ? under : rare) : rare;
  const a = new Uint8Array(w * h);
  for (let i = 0; i < raw.length; i++) a[i] = raw[i] === want ? 1 : 0;
  res.close && res.close();
  return { w, h, a };
}

const clean = (m, point) => fillHoles(largestBlob(m, { x: point.x * (m.w - 1), y: point.y * (m.h - 1) }));
const sane = (m) => { const f = area(m) / (m.w * m.h); return f > 0.015 && f < 0.97; };

export async function cutout(canvas, point = { x: 0.5, y: 0.5 }) {
  try {
    const m = clean(await aiMask(canvas, point), point);
    if (sane(m)) return { mask: m, how: 'ai' };
  } catch (e) { console.warn('cut-out tool did not load, using the plain-background guess', e); }
  const g = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);
  const m = clean(borderMask({ w: g.width, h: g.height, data: g.data }), point);
  if (sane(m)) return { mask: m, how: 'plain' };
  // nothing found: keep the middle of the photo
  const a = new Uint8Array(canvas.width * canvas.height);
  for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
    if (Math.abs(x / canvas.width - 0.5) < 0.35 && Math.abs(y / canvas.height - 0.5) < 0.4) a[y * canvas.width + x] = 1;
  }
  return { mask: { w: canvas.width, h: canvas.height, a }, how: 'box' };
}
