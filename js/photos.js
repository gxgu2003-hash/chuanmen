// Pick photos (camera or album). Each is shrunk to ~0.2 MB and saved right away.
//   photoPicker(paths, { max }) → { el, ready, get() → paths, first() → picture to look at, busy(), onChange(fn) }
import { h, toast } from './dom.js';
import { uploadPhoto, photoUrl } from './store.js';

export async function shrink(file, max = 1280, quality = 0.8) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('打不开这张照片')); i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('照片处理失败'))), 'image/jpeg', quality));
  } finally { URL.revokeObjectURL(url); }
}

export function photoPicker(paths = [], { max = 6 } = {}) {
  let list = paths.map((path) => ({ path, src: '' }));
  const subs = new Set(), grid = h('div', { class: 'photos' });
  const file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
  const ready = Promise.all(list.map(async (p) => { p.src = await photoUrl(p.path).catch(() => ''); })).then(paint);
  file.addEventListener('change', async () => {
    const files = [...file.files].slice(0, max - list.length); file.value = '';
    for (const f of files) {
      const p = { path: '', src: '' };
      try {
        const blob = await shrink(f);
        p.src = URL.createObjectURL(blob); list.push(p); paint();
        p.path = await uploadPhoto(blob);
      } catch (e) { list = list.filter((x) => x !== p); toast('有一张照片没存上：' + e.message, 4000); }
      paint();
    }
  });
  function paint() {
    grid.replaceChildren(...list.map((p) => h('div', { class: 'photo' + (p.path ? '' : ' busy'), style: p.src ? { backgroundImage: `url("${p.src}")` } : {} },
      h('button', { type: 'button', 'aria-label': '去掉这张', onclick: () => { list = list.filter((x) => x !== p); paint(); } }, '×'))),
    ...(list.length < max ? [h('button', { type: 'button', class: 'photo-add', onclick: () => file.click() }, h('b', {}, '+'), list.length ? '再加一张' : '拍照或选照片')] : []), file);
    subs.forEach((f) => f());
  }
  paint();
  return { el: grid, ready, get: () => list.map((p) => p.path).filter(Boolean), first: () => list[0]?.src || '', busy: () => list.some((p) => !p.path), onChange: (f) => subs.add(f) };
}
