// Presents for somebody whose house is not built yet, or is a page of their own: there is no door to put the box at, so it is unwrapped here.
// What was in it goes into their own 我的库 (library.js) or album, which everybody has, house or not.
import * as content from './content.js';
import { h, toast } from './dom.js';
import { T } from './i18n.js';
import { modal } from './login.js';
import { cleanGift, giftPiece, pictures, showUnwrap } from './gift.js';
import { showAlbum } from './polaroid.js';

// Out of the box, and only then gone from the door. Twice the same one: kept once.
export async function keepGift(g) {
  if (g.photo) {
    if (g.photo.src.startsWith('data:')) g.photo.src = await content.uploadMedia(await (await fetch(g.photo.src)).blob(), 'polaroid.jpg');
    const album = await content.loadAlbum(); await content.saveAlbum([{ ...g.photo, gift: g.gift }, ...(album || []).filter((p) => p.id !== g.photo.id)]);
  } else { const { name, cat, model } = g.thing; await content.addToLibrary({ id: 'gift-' + g.id.replaceAll('-', ''), name, cat, piece: { kind: 'own', name, cat, model, gift: giftPiece(g).gift } }); }
  await content.takeGift(g.id);
}
const own = (s, tag = 'b') => { const b = document.createElement(tag); b.textContent = s; return b; };
async function showMine() { // what lies in it; it is put up once there is a room
  const body = h('div', { class: 'gf-body' }, h('p', { class: 'muted' }, '正在打开…')), box = modal(h('h3', {}, '我的库'), body), pics = pictures();
  new MutationObserver((_, o) => { if (!box.isConnected) { o.disconnect(); pics.stop(); } }).observe(document.body, { childList: true });
  let list; try { list = (await content.loadLibrary()).items.filter((x) => !x.gone); } catch (e) { console.warn(e); return body.replaceChildren(h('p', {}, '没打开，过一会儿再试')); }
  const pic = (x) => { try { return x.piece.model ? h('img', { src: pics.of(x.piece.model), alt: '' }) : null; } catch (e) { console.warn(e); return null; } };
  body.replaceChildren(h('p', { class: 'muted' }, list.length ? '都替你存着。小屋搭好以后，在「编辑房间」的我的库里拿出来摆。' : '还是空的。朋友送你的东西会收在这里。'),
    h('div', { class: 'gf-things' }, list.slice(0, 60).map((x) => h('div', { class: 'gf-thing' }, pic(x), own(x.name), x.opens?.hint ? h('small', { class: 'gf-said' }, own(x.opens.hint, 'span')) : null))),
    h('div', { class: 'gate-links' }, h('button', { type: 'button', class: 'pn-link', onclick: () => { box.remove(); showAlbum(); } }, '我的相册')));
}
// el: where the buttons go · lib: with a way into 我的库 as well
export async function giftCorner(el, { lib = true } = {}) {
  let waiting = []; el.classList.add('gf-corner');
  const paint = () => {
    el.replaceChildren(...[waiting.length ? h('button', { type: 'button', class: 'pn-btn pn-btn--main', 'data-tap': '拆礼物', onclick: unwrap }, T`🎁 拆礼物（${waiting.length}）`) : null,
      lib ? h('button', { type: 'button', class: 'pn-btn', onclick: showMine }, '我的库') : null].filter(Boolean)); el.hidden = !el.children.length;
  };
  const look = async () => { try { waiting = (await content.myGifts()).map(cleanGift).filter(Boolean); } catch (e) { console.warn('gifts', e); } paint(); };
  function unwrap() {
    const g = waiting[0]; if (!g) return;
    showUnwrap(g, { put: null, keepLabel: g.photo ? '收进相册' : '收进我的库', keep: async () => { try { await keepGift(g); } catch (e) { if (e.message === 'library full') return toast('你的库满了，先清掉几件', 4500); throw e; } waiting = waiting.filter((x) => x !== g); paint(); toast(g.photo ? '收进相册了' : '收进你的库了', 3500); } });
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && el.isConnected) look(); });
  paint(); await look();
}
