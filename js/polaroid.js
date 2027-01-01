// 拍立得: photos of a house with the little people who are in it. A photo = { id, src, text, at (ms), world, who (whose house), scene, place (its name) }.
// They are kept in 我的相册 (content.js: loadAlbum), seen by nobody else until their owner puts one in a room. There it is a piece like
// those made by AI (room.js: kind 'own') that also carries `photo`; tapping it shows it large.
import * as content from './content.js';
import { h, toast } from './dom.js';
import { T, isEn } from './i18n.js';
import { modal } from './login.js';

export const MAX_ALBUM = 200, MAX_LINE = 40;
const SIDE = 800, PLAZA = 'plaza'; // world of a photo taken on the plaza
const text = (s) => { const e = document.createElement('span'); e.textContent = s; return e; }; // people's own words are never taken for interface text
export const dayOf = (at) => new Date(at).toLocaleDateString(isEn ? 'en-US' : 'zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });
const whose = (p) => (p.world === PLAZA ? T('在广场') : p.world === content.account().me?.world ? T('在我家') : T`在${p.who || T('朋友')}的家`);
export function card(p, ...more) { return h('figure', { class: 'pl-card' }, h('img', { src: p.src, alt: '', crossorigin: 'anonymous' }), ...(more.length ? more : [h('figcaption', {}, text(p.text || ''))]), h('small', {}, text(`${dayOf(p.at)} · ${whose(p)}`))); }

// What a photo is in the room (room.js draws the picture on it).
export const FRAME = { w: 0.4, h: 0.48, d: 0.014, pic: 0.35 };
export const pieceOf = ({ gift, ...p }) => ({ name: p.text || '拍立得', cat: 'wall', photo: p, ...(gift ? { gift } : {}), model: { dim: [FRAME.w, FRAME.h, FRAME.d], mats: [{ c: '#fbf8f1', r: 0.8 }], parts: [{ g: ['b', FRAME.w, FRAME.h, FRAME.d], at: [0, FRAME.h / 2, 0], m: 0 }] } });

// draw(): a fresh picture on the canvas, without the things that are only interface · hang(photo): put it up at home, or null · where(): { scene, place }
export function createPolaroid({ canvas, draw, sky, where, hang }) {
  let view = null;
  const close = () => { view?.remove(); view = null; document.body.classList.remove('shooting'); removeEventListener('keydown', key); };
  const key = (e) => { if (e.key === 'Escape') close(); };
  function open() {
    if (view) return close();
    view = h('div', { class: 'pl-view' }, h('div', { class: 'pl-hole' }), h('div', { class: 'pl-bar' },
      h('button', { type: 'button', class: 'hr-btn', onclick: () => { close(); showAlbum({ hang }); } }, '我的相册'),
      h('button', { type: 'button', class: 'pl-shoot', 'aria-label': '拍一张', onclick: shoot }), h('button', { type: 'button', class: 'hr-btn', onclick: close }, '不拍了')));
    document.body.append(view); document.body.classList.add('shooting'); addEventListener('keydown', key);
  }
  async function shoot() {
    const r = view.querySelector('.pl-hole').getBoundingClientRect(), box = canvas.getBoundingClientRect(), k = canvas.width / box.width;
    const c = h('canvas', { width: SIDE, height: SIDE }), g = c.getContext('2d'), [top, low] = sky(), y0 = -((r.top - box.top) / r.height) * SIDE;
    const fill = g.createLinearGradient(0, y0, 0, y0 + (box.height / r.height) * SIDE); fill.addColorStop(0, top); fill.addColorStop(1, low); // the sky lies behind the canvas
    g.fillStyle = fill; g.fillRect(0, 0, SIDE, SIDE);
    draw(); // in the same moment, or the canvas is empty again
    g.drawImage(canvas, (r.left - box.left) * k, (r.top - box.top) * k, r.width * k, r.height * k, 0, 0, SIDE, SIDE);
    close(); develop(c);
  }
  function develop(c) {
    const p = { src: c.toDataURL('image/jpeg', 0.88), text: '', at: Date.now(), world: content.worldId(), who: content.ownerName(), ...where() };
    const line = h('input', { class: 'pl-line', type: 'text', maxlength: MAX_LINE, placeholder: '写一句…', 'aria-label': '写一句' });
    const keep = h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: async () => {
      keep.disabled = true;
      try {
        const album = await content.loadAlbum(); if (album.length >= MAX_ALBUM) { keep.disabled = false; return toast('相册满了，先删掉几张', 4000); }
        const src = await content.uploadMedia(await (await fetch(p.src)).blob(), 'polaroid.jpg');
        const mine = { id: 'ph' + Date.now().toString(36), ...p, src, text: line.value.trim() };
        await content.saveAlbum([mine, ...album]); box.remove(); toast('收进相册了'); showAlbum({ hang });
      } catch (e) { console.warn(e); keep.disabled = false; toast('没存上，再点一次试试', 4000); }
    } }, '收进相册');
    const box = modal(card(p, line), h('div', { class: 'gate-form' }, keep), h('div', { class: 'gate-links' }, h('button', { type: 'button', class: 'pn-link', onclick: () => { box.remove(); open(); } }, '重拍')));
    box.querySelector('.lg-card').classList.add('pl-new');
  }
  return { open, close, isOpen: () => !!view, album: (pick) => showAlbum({ hang, pick }) };
}

// pick(photo): somebody is choosing one (gift.js, the editor), else a tap shows it large.
export async function showAlbum({ hang = null, pick = null } = {}) {
  const grid = h('div', { class: 'pl-grid' }, h('p', { class: 'muted' }, '正在打开…')), box = modal(h('h3', {}, pick ? '选一张拍立得' : '我的相册'), grid);
  box.querySelector('.lg-card').classList.add('dy', 'pl-album');
  let list; try { list = await content.loadAlbum(); } catch (e) { console.warn(e); return grid.replaceChildren(h('p', {}, '没打开，过一会儿再试')); }
  const paint = () => grid.replaceChildren(...(list.length ? list.map((p) => h('button', { type: 'button', class: 'pl-pick', 'data-tap': '相册里的照片', onclick: () => { if (pick) { box.remove(); pick(p); } else large(p); } }, card(p))) : [h('p', { class: 'muted' }, '还没有照片。在自己家或者朋友家，点左下角的「拍立得」拍一张。')]));
  paint();
  function large(p) {
    const big = showPhoto(p, [
      hang ? h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: () => { big.remove(); box.remove(); hang(p); } }, '摆到家里') : null,
      h('button', { type: 'button', class: 'pn-link', onclick: async (e) => {
        if (!confirm(T('从相册里删掉这张？删了就找不回来了。摆在家里的不受影响。'))) return;
        e.target.disabled = true; try { const next = (await content.loadAlbum()).filter((x) => x.id !== p.id); await content.saveAlbum(next); list = next; big.remove(); paint(); } catch (err) { console.warn(err); e.target.disabled = false; toast('没删掉，再试一次', 4000); }
      } }, '删掉这张')], p.gift || null);
  }
}
// One photo, large. gift: { from, text, at } when it was a present.
export function showPhoto(p, more = [], gift = null) {
  const there = p.world && p.world !== PLAZA && p.world !== content.worldId() ? h('a', { class: 'pn-btn', href: placeUrl(p) }, p.world === content.account().me?.world ? '回我家看看' : '再去 TA 家看看') : null;
  const box = modal(card(p), gift ? giftLine(gift) : null, h('div', { class: 'gate-form' }, there, ...more));
  box.querySelector('.lg-card').classList.add('pl-new'); return box;
}
export const giftLine = (g) => h('div', { class: 'gf-from' }, h('b', {}, T`${g.from || T('朋友')} 送的`), g.text ? h('p', {}, text(g.text)) : null, h('small', {}, dayOf(g.at)));
function placeUrl(p) { const u = new URL(content.pageUrl('index.html', p.world), location.href); if (p.scene && !['home', 'garden', 'studio', 'office'].includes(p.scene)) u.searchParams.set('s', p.scene); return u.pathname + u.search; }
