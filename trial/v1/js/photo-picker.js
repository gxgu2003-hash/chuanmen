// Pick several photos (camera or album), see them as squares, remove or reorder them.
// Each photo is shrunk and uploaded as soon as it is picked, so saving is instant.
// Used by the moment form and the "add a thing" form.
//   photoPicker(urls) → { el, get() → urls in order, busy() → still uploading? }
import { T } from './i18n.js';
import { h, toast } from './dom.js';
import { isCloud, uploadMedia } from './content.js';
import { shrinkImage } from './admin/editor.js';

export function photoPicker(initial = [], { max = 12, label = '加照片' } = {}) {
  // items: { src (shown), url (saved; '' while uploading) }
  let items = initial.filter(Boolean).map((u) => ({ src: u, url: u }));
  const grid = h('div', { class: 'mf-photos' });
  const file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
  const listeners = new Set();

  async function upload(f) {
    const it = { src: URL.createObjectURL(f), url: '' };
    items.push(it); paint();
    try {
      const small = await shrinkImage(f, 1600);
      it.url = isCloud() ? await uploadMedia(await (await fetch(small)).blob(), 'photo.jpg') : small;
    } catch (e) {
      toast(T('有一张照片没传上去：') + (e.message || e));
      items = items.filter((x) => x !== it);
    }
    paint();
  }
  file.addEventListener('change', async () => {
    const files = [...file.files].slice(0, Math.max(0, max - items.length));
    file.value = '';
    await Promise.all(files.map(upload));
  });

  const move = (i, d) => { const j = i + d; if (j < 0 || j >= items.length) return; [items[i], items[j]] = [items[j], items[i]]; paint(); };
  function paint() {
    grid.replaceChildren(...[
      ...items.map((it, i) => h('div', { class: 'mf-ph' + (it.url ? '' : ' busy'), style: { backgroundImage: `url("${String(it.src).replace(/"/g, '')}")` } },
        i === 0 && items.length > 1 ? h('span', { class: 'mf-ph-first' }, '封面') : null,
        h('button', { type: 'button', class: 'mf-ph-x', 'aria-label': '删除', onclick: () => { items.splice(i, 1); paint(); } }, '×'),
        i > 0 ? h('button', { type: 'button', class: 'mf-ph-mv mf-ph-mv--l', 'aria-label': '往前', onclick: () => move(i, -1) }, '‹') : null,
        i < items.length - 1 ? h('button', { type: 'button', class: 'mf-ph-mv mf-ph-mv--r', 'aria-label': '往后', onclick: () => move(i, 1) }, '›') : null)),
      items.length < max ? h('button', { type: 'button', class: 'mf-add', onclick: () => file.click() }, h('b', {}, '＋'), label) : null,
      file,
    ].filter(Boolean));
    listeners.forEach((fn) => fn());
  }
  paint();
  return {
    el: grid,
    get: () => items.map((it) => it.url).filter(Boolean),
    busy: () => items.some((it) => !it.url),
    onChange: (fn) => listeners.add(fn),
  };
}
