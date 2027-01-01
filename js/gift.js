// 送礼物: at a friend's house a polaroid, a copy of something of mine, or a new thing made by AI from words and photos goes to them, with a
// card. It waits in a box at their door until they unwrap it. A present carries all it needs (the photo inside the text), and nothing in it
// is trusted when it arrives: cleanGift. The giver is not told what becomes of it. Database: schema.sql (gifts, give, my_gifts, take_gift).
import * as THREE from 'three';
import * as content from './content.js';
import { h, toast } from './dom.js';
import { T } from './i18n.js';
import { modal } from './login.js';
import { painter } from './own-room.js';
import { B, group } from './kit.js';
import { cleanFx } from './fx.js';
import { ownAi } from './own-ai.js';
import { isOn } from './features.js';
import { showAlbum, card, dayOf, pieceOf } from './polaroid.js';
import { readLook, readThing, canRead, MAX_THING_PHOTOS } from './from-photos.js';

const MAX_CARD = 200;
const text = (s) => { const e = document.createElement('span'); e.textContent = s; return e; };

// A small picture of a thing. One drawing surface, let go when the card closes.
export function pictures() {
  let gl = null, sc, cam;
  return {
    of(model) { const g = new THREE.Group(); painter({ mats: model.mats }).parts(g, model.parts); return this.draw(g); },
    draw(g) {
      if (!gl) {
        gl = new THREE.WebGLRenderer({ antialias: true, alpha: true }); gl.setSize(240, 180, false);
        sc = new THREE.Scene(); cam = new THREE.PerspectiveCamera(28, 4 / 3, 0.01, 60);
        sc.add(new THREE.HemisphereLight('#fff6e8', '#8a7766', 2.4)); const k = new THREE.DirectionalLight('#fff1dc', 2.2); k.position.set(2, 4, 3); sc.add(k);
      }
      sc.add(g); g.updateMatrixWorld(true);
      const s = new THREE.Box3().setFromObject(g).getBoundingSphere(new THREE.Sphere());
      cam.position.copy(s.center).add(new THREE.Vector3(0.75, 0.6, 1).normalize().multiplyScalar(Math.max(0.05, s.radius) / 0.255)); cam.lookAt(s.center);
      gl.render(sc, cam); sc.remove(g); g.traverse((o) => o.geometry?.dispose()); // drawn anew when it is needed again
      return gl.domElement.toDataURL();
    },
    stop() { if (gl) { gl.dispose(); gl.forceContextLoss(); gl = null; } },
  };
}
export const small = async (src, side = 640, most = Infinity) => { // the photo itself, small enough to travel: a square out of its middle
  const img = new Image(); img.crossOrigin = 'anonymous'; img.src = src; await img.decode();
  const c = h('canvas', { width: side, height: side }), k = Math.min(img.naturalWidth, img.naturalHeight), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, side, side); g.drawImage(img, (img.naturalWidth - k) / 2, (img.naturalHeight - k) / 2, k, k, 0, 0, side, side);
  let out = ''; for (const q of [0.82, 0.7, 0.55, 0.4, 0.25]) { out = c.toDataURL('image/jpeg', q); if (out.length < most) break; } return out;
};

/* ---------------- giving ---------------- */
// unbuilt: they have no house yet (presents.js) · world: whose door, when it is not the house I am in · hand: what I am holding (plaza-hand.js), now: give that one · here: they can unwrap it at once
export function showGive({ name, world = '', hand = null, now = false, here = false, unbuilt = false, onSent = null }) {
  const pics = pictures(), body = h('div', { class: 'dy-body gf-body' }), box = modal(h('h3', {}, T`送给${name}`), body);
  box.querySelector('.lg-card').classList.add('dy');
  new MutationObserver((_, o) => { if (!box.isConnected) { o.disconnect(); pics.stop(); } }).observe(document.body, { childList: true });
  const back = () => h('button', { type: 'button', class: 'pn-link', onclick: start }, '‹ 换一样');
  const way = (title, what, fn) => h('div', { class: 'gd-row' }, h('div', {}, h('b', {}, title), h('p', {}, what)), h('button', { type: 'button', class: 'pn-btn', onclick: fn }, '选这个'));
  function start() {
    body.replaceChildren(...(hand ? [way('手上这件', hand.name, () => wrap(hand))] : []), way('一张拍立得', '从你的相册里挑。', () => showAlbum({ pick: (p) => wrap({ photo: p }) })), way('我做过的东西', '送的是一份复制品，你自己那件还在。', mine), way('新做一件', '写几句话或者拍照，AI 做出来。用你的 AI 额度。', make));
  }
  async function mine() {
    body.replaceChildren(h('p', { class: 'muted' }, '正在打开…'));
    let list = []; try { list = await content.myThings(); } catch (e) { console.warn(e); }
    body.replaceChildren(back(), list.length ? h('div', { class: 'gf-things' }, list.slice(0, 60).map((x) => h('button', { type: 'button', class: 'gf-thing', 'data-tap': '我做过的东西', onclick: () => wrap(x) }, h('img', { src: pics.of(x.model), alt: '' }), text(x.name)))) : h('p', { class: 'muted' }, '你还没有自己做的东西。在「编辑房间」里让 AI 做一件，或者现在就新做一件。'));
  }
  function make() {
    let files = [], plan = null, busy = false;
    const say = h('textarea', { class: 'pn-input', rows: 4, maxlength: 600, 'aria-label': '想送什么', placeholder: '想送什么？比如：一盏蘑菇形状的小台灯，红色的帽子' }), told = h('p', { class: 'lg-msg', role: 'status', hidden: true });
    const count = h('small', { class: 'muted' }), file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: () => { files = [...files, ...file.files].slice(0, MAX_THING_PHOTOS); file.value = ''; count.textContent = files.length ? T`${files.length} 张照片` : ''; } });
    const go = h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: async () => {
      if (busy || (!say.value.trim() && !files.length)) return say.focus();
      busy = go.disabled = true; go.textContent = T(plan ? '正在做，大概半分钟…' : '正在写描述…'); told.hidden = true;
      try {
        if (!(await canRead())) throw new Error(T('AI 生成还没开通，或者网络不通'));
        if (!plan) { plan = await readLook({ files, text: say.value.trim() }, 'item'); say.value = plan.description; told.textContent = T('会照这段话做，哪里不对直接改。'); told.hidden = false; }
        else { const got = await readThing({ files, text: say.value.trim() }, 'item'); if (box.isConnected) return wrap({ ...got, name: got.name || plan.name || '礼物' }); }
      } catch (e) { console.warn(e); told.textContent = e.message; told.hidden = false; }
      busy = go.disabled = false; go.textContent = T(plan ? '就这样，开始做' : '下一步');
    } }, '下一步');
    body.replaceChildren(back(), ...(isOn('craft') ? [h('button', { type: 'button', class: 'pn-link', onclick: () => { if (!say.value.trim() && !files.length) return say.focus(); body.replaceChildren(back(), ownAi('item', () => ({ text: say.value.trim(), photos: files.length > 0 }), (got) => wrap({ ...got, name: got.name || '礼物' }))); } }, '用自己的 AI 做，不花这里的额度 ›')] : []), say, h('div', { class: 'dy-read' }, h('button', { type: 'button', class: 'pn-btn', onclick: () => file.click() }, '加照片'), count, file), told, h('div', { class: 'gate-form' }, go));
  }
  function wrap(x) { // what goes into the box, and the card
    const line = h('textarea', { class: 'pn-input', rows: 3, maxlength: MAX_CARD, placeholder: '写张卡片（可以不写）', 'aria-label': '写张卡片（可以不写）' });
    const send = h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: async () => {
      send.disabled = true;
      try {
        const data = x.photo ? { photo: { ...x.photo, src: await small(x.photo.src) } } : { name: x.name, cat: x.cat, model: x.model };
        await (world ? content.giveTo(world, data, line.value.trim()) : content.give(data, line.value.trim())); box.remove(); toast(here ? T`送到了，${name}现在就能拆开` : unbuilt ? T`送出去了，${name}打开串门就能拆，收进自己的库里` : T`送出去了，礼物盒放在${name}的家门口`, 5000); onSent?.(x);
      } catch (e) { console.warn(e); send.disabled = false; toast(/too_many/.test(e.message) ? '今天送得够多了，明天再送' : /door_full/.test(e.message) ? 'TA 门口的礼物已经堆满了，等 TA 拆几个再送' : '没送出去，再点一次试试', 5000); }
    } }, '包好送出');
    body.replaceChildren(back(), h('div', { class: 'gf-pick' }, x.photo ? card(x.photo) : h('img', { src: pics.of(x.model), alt: '' }), x.photo ? null : h('b', {}, text(x.name))), line, h('div', { class: 'gate-form' }, send));
  }
  if (now && hand) wrap(hand); else start();
}

/* ---------------- receiving ---------------- */
const str = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n), uuid = (s) => (/^[0-9a-f-]{36}$/i.test(s) ? s : '');
export function cleanGift({ id, data, card: said, giver, at }) { // what somebody else sent: only what can be drawn
  const gift = { from: str(giver, 24), text: String(said || '').slice(0, MAX_CARD), at: Date.parse(at) || Date.now() }, p = data?.photo, m = data?.model;
  if (p && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.src || '')) return { id, gift, photo: { id: 'ph' + Date.now().toString(36), src: p.src, text: str(p.text, 40), at: Number.isFinite(p.at) ? p.at : gift.at, world: p.world === 'plaza' ? 'plaza' : uuid(p.world), who: str(p.who, 24), scene: /^[a-z0-9]{4,16}$/.test(p.scene) ? p.scene : '', place: str(p.place, 24) } };
  if (Array.isArray(m?.parts) && m.parts.length && Array.isArray(m.mats)) return { id, gift, thing: { name: str(data.name, 24) || '礼物', cat: ['floor', 'top', 'wall'].includes(data.cat) ? data.cat : 'top', model: { dim: [0, 1, 2].map((i) => (Number.isFinite(m.dim?.[i]) ? Math.min(3, Math.max(0.005, m.dim[i])) : 0.2)), parts: m.parts.slice(0, 200), mats: m.mats.slice(0, 60).map(({ c, r, m: metal, o, s, e, i } = {}) => ({ c, r, m: metal, o, s, e, i })), ...(cleanFx(m.fx).length ? { fx: cleanFx(m.fx) } : {}) } } };
  return null;
}
export function buildBox(n) { // the boxes at the door, up to three on show
  const g = new THREE.Group();
  [['#d9744a', '#fbf0d9', 0.3, 0, 0], ['#7a9a6a', '#fbf8f1', 0.22, 0.29, 0.06], ['#a58cc4', '#f0c65a', 0.18, -0.26, 0.1]].slice(0, Math.max(1, n)).forEach(([c, r, s, x, z]) => {
    const b = group(g, x, 0, z); B(b, s, s * 0.72, s, c, 0, 0, 0, 0.02); B(b, s * 1.08, s * 0.2, s * 1.08, c, 0, s * 0.68, 0, 0.02);
    B(b, s * 0.18, s * 0.9, s * 1.1, r, 0, 0, 0, 0.005); B(b, s * 1.1, s * 0.9, s * 0.18, r, 0, 0, 0, 0.005);
    for (const k of [-1, 1]) { const w = B(b, s * 0.34, s * 0.12, s * 0.16, r, k * s * 0.17, s * 0.9, 0, 0.02); w.rotation.z = k * 0.45; }
  });
  return g;
}
// put(piece): into the room, with the editor open · done(): it is unwrapped and has a place
export function showUnwrap(g, { put, keep, putLabel = '摆到房间里', keepLabel = g.photo ? '收进相册' : '先收起来' }) {
  const pics = pictures(), shown = h('div', { class: 'gf-body', hidden: true }), wrapped = h('div', { class: 'gate-form' }, h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: open }, '拆开'));
  const box = modal(h('h3', {}, T`${g.gift.from || T('朋友')}送来一份礼物`), h('p', { class: 'muted' }, dayOf(g.gift.at)), wrapped, shown);
  function open() {
    wrapped.remove(); shown.hidden = false;
    const act = (label, fn, main) => { const b = h('button', { type: 'button', class: 'pn-btn' + (main ? ' pn-btn--main' : ''), onclick: async () => { b.disabled = true; try { await fn(); box.remove(); } catch (e) { console.warn(e); b.disabled = false; toast('没存上，再点一次试试', 4000); } } }, label); return b; };
    shown.replaceChildren(h('div', { class: 'gf-pick' }, g.photo ? card(g.photo) : h('img', { src: pics.of(g.thing.model), alt: '' }), g.photo ? null : h('b', {}, text(g.thing.name))), g.gift.text ? h('div', { class: 'gf-from' }, h('p', {}, text(g.gift.text))) : '',
      h('div', { class: 'gate-form' }, put ? act(putLabel, () => put(g), true) : null, act(keepLabel, () => keep(g), !put)));
    pics.stop(); box.querySelector('.lg-card').classList.add('pl-new');
  }
}
export const giftPiece = (g) => ({ ...(g.photo ? pieceOf(g.photo) : g.thing), gift: { ...g.gift, id: g.id } });
