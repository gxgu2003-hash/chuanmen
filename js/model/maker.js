// In the "add a thing" form: as soon as there is a first photo, make the model by itself.
// Nothing to do if it guessed right. If not: tap a shape (圆的 / 方的 / 软的), or tap the thing in the photo
// to cut out something else, or say no model (the shelf then shows the photo as before).
//   modelMaker(recipe | undefined, photos) → { el, get() → recipe | null, busy() }
//   photos is the photo picker (needs first() and onChange()).
import { h, toast } from '../dom.js';
import { cutout, warmUp } from './cutout.js';
import { smallPicture, maskOf, guessShape } from './shape.js';
import { modelViewer } from './viewer.js';

const NAMES = { round: '圆的', block: '方的', soft: '软的' };
const HINT = { round: '杯子、瓶子、话筒', block: '书、盒子、相框', soft: '玩偶、鞋、其他' };

// Load a photo into a canvas, at most `max` px on the long side.
function loadCanvas(src, max = 512) {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, c.width, c.height);
      ok(c);
    };
    img.onerror = () => fail(new Error('打不开这张照片'));
    img.src = src;
  });
}

// The cut-out may come back at another size than the canvas: resample it (nearest pixel).
function toSize(m, w, h) {
  if (m.w === w && m.h === h) return m;
  const a = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = m.a[Math.floor((y * m.h) / h) * m.w + Math.floor((x * m.w) / w)];
  return { w, h, a };
}

function toDataUrl(pic) {
  const c = document.createElement('canvas');
  c.width = pic.w; c.height = pic.h;
  c.getContext('2d').putImageData(new ImageData(pic.data, pic.w, pic.h), 0, 0);
  return c.toDataURL('image/png');
}

export function modelMaker(initial, photos) {
  let recipe = initial || null;
  let off = false, busy = false, picking = false, chosen = null;
  let doneFor = initial ? photos.first() : null; // the photo the current model was made from
  let viewer = null;
  const el = h('div', { class: 'mk' });

  async function make(src, point) {
    busy = true; paint();
    try {
      const canvas = await loadCanvas(src);
      const { mask } = await cutout(canvas, point);
      const m = toSize(mask, canvas.width, canvas.height);
      const g = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);
      const small = smallPicture({ w: g.width, h: g.height, data: g.data }, m, 96, 5);
      if (!small) throw new Error('没找到它');
      recipe = { v: 1, shape: chosen || guessShape(maskOf(small)), aspect: +(small.w / small.h).toFixed(3), tex: toDataUrl(small) };
      doneFor = src;
    } catch (e) {
      toast('模型没做成：' + (e.message || e));
    }
    busy = false; picking = false; paint();
  }

  photos.onChange(() => {
    const src = photos.first();
    if (!src) { recipe = null; doneFor = null; paint(); return; }
    if (src !== doneFor && !off && !busy) { chosen = null; make(src); }
  });

  function paint() {
    if (viewer) { viewer.dispose(); viewer = null; }
    const src = photos.first();
    if (!src) { el.replaceChildren(h('p', { class: 'mk-note' }, '拍了照片，会照着它自动做一个小模型，摆进房间里。')); return; }
    if (off) {
      el.replaceChildren(h('p', { class: 'mk-note' }, '不做模型：房间里会立一个相框。 ',
        h('button', { type: 'button', class: 'pn-link', onclick: () => { off = false; make(src); } }, '还是做一个')));
      return;
    }
    if (busy) {
      el.replaceChildren(h('div', { class: 'mk-busy' }, h('i', { class: 'mk-spin' }), h('span', {}, '正在照着照片做模型…', h('small', {}, '第一次要下载抠图工具，稍等一会儿'))));
      return;
    }
    if (picking) {
      const img = h('img', { class: 'mk-pick-img', src, alt: '', onclick: (e) => {
        const r = img.getBoundingClientRect();
        make(src, { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
      } });
      el.replaceChildren(h('p', { class: 'mk-note' }, '点一下照片里的它'), img,
        h('button', { type: 'button', class: 'pn-link', onclick: () => { picking = false; paint(); } }, '取消'));
      return;
    }
    if (!recipe) {
      el.replaceChildren(h('p', { class: 'mk-note' }, '模型没做成。 ', h('button', { type: 'button', class: 'pn-link', onclick: () => make(src) }, '再试一次')));
      return;
    }
    viewer = modelViewer(recipe, { height: 200 });
    el.replaceChildren(
      viewer.el,
      h('div', { class: 'pn-chips mk-shapes' }, Object.keys(NAMES).map((s) => h('button', {
        type: 'button', class: 'pn-chip' + (recipe.shape === s ? ' on' : ''), title: HINT[s],
        onclick: () => { chosen = s; recipe = { ...recipe, shape: s }; paint(); },
      }, NAMES[s]))),
      h('p', { class: 'mk-note' }, '形状不对就点上面换。',
        h('button', { type: 'button', class: 'pn-link', onclick: () => { picking = true; paint(); } }, '抠错了？'),
        ' · ',
        h('button', { type: 'button', class: 'pn-link', onclick: () => { off = true; paint(); } }, '不要模型')),
    );
  }

  if (!initial) warmUp();
  paint();
  return { el, get: () => (off ? null : recipe), busy: () => busy };
}
