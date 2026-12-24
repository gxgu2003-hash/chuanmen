// One item: look at it (anyone) or fill it in (its owner). Also "photograph a new thing".
import { h, safeUrl, toast } from './dom.js';
import { openSheet, closeSheet, field, input, area, btn, slider, busy } from './ui.js';
import { photoPicker } from './photos.js';
import { modelMaker } from './model/maker.js';
import { modelViewer } from './model/viewer.js';
import { defOf } from './place-scene.js';
import * as store from './store.js';

export const nameOf = (it) => it.name || defOf(it)?.name || '一件东西';
export const hasStory = (it) => it.kind === 'thing' || !!(it.name || it.text || it.photos?.length || it.link);

export function showItem(it, { mine, edit, onTop = [], open }) {
  const pics = h('div', { class: 'show-photos' }), link = safeUrl(it.link, { mail: false });
  for (const p of it.photos || []) { const img = h('img', { alt: nameOf(it), loading: 'lazy' }); pics.append(img); store.photoUrl(p).then((u) => { img.src = u; }).catch(() => img.remove()); }
  openSheet(nameOf(it), [
    it.model ? modelViewer(it.model, { height: 210 }).el : null, it.photos?.length ? pics : null,
    it.text ? h('p', { class: 'story' }, it.text) : null,
    link ? h('a', { class: 'btn main', href: link, target: '_blank', rel: 'noopener noreferrer' }, '打开链接') : null,
    onTop.length ? h('div', { class: 'on-top' }, h('small', {}, '上面放着'), h('div', { class: 'chips' }, onTop.map((c) => h('button', { type: 'button', class: 'chip', onclick: () => open(c) }, nameOf(c))))) : null,
    !hasStory(it) && mine ? h('p', { class: 'note' }, '还没写它的故事。') : null,
    mine ? btn('写点什么、加照片', edit, 'wide') : null,
  ]);
}

// it = existing item, or null for a new photographed thing. done(item) after saving.
export async function editItem(it, { base, done }) {
  const isThing = !it || it.kind === 'thing', photos = photoPicker(it?.photos || []);
  await photos.ready;
  const maker = isThing ? modelMaker(it?.model, photos) : null;
  const name = input(it?.name, { maxlength: 40, placeholder: it ? nameOf(it) : '比如：外婆的搪瓷杯' }), text = area(it?.text, { maxlength: 5000, placeholder: '它从哪里来？为什么留着它？' }), link = input(it?.link, { type: 'url', placeholder: 'https://' });
  const size = isThing ? slider(Math.round((it?.size || 0.25) * 100), 5, 200, 5, ' 厘米') : null;
  const save = btn(it ? '保存' : '放进去', () => busy(save, async () => {
    if (photos.busy()) return toast('照片还在保存，等一下');
    if (maker?.busy()) return toast('模型还在做，等一下');
    if (!it && !photos.get().length) return toast('先拍一张它的照片');
    if (link.value.trim() && !safeUrl(link.value, { mail: false })) return toast('链接要以 http 开头');
    const next = { ...(it || base()), name: name.value.trim(), text: text.value.trim(), photos: photos.get(), link: link.value.trim() };
    if (isThing) { next.model = maker.get(); next.size = size.get() / 100; }
    await store.saveItems([next]); closeSheet(); done(it ? Object.assign(it, next) : next);
  }), 'main wide');
  openSheet(it ? '它的故事' : '放一件自己的东西', [photos.el, maker?.el, field('叫什么', name), size && field('最长的一边大概多长', size.el), field('它的故事', text), h('details', {}, h('summary', {}, '加一个链接'), link), save]);
}
