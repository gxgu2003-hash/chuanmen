// 以物换物 on the plaza: a thing or a whole room of mine, and what others would give for it. When both agree, each gets a copy of the other's and keeps their own.
// What travels is only the building and the furniture: no posts, photos, notes, presents or animals. It is checked again when it arrives, because somebody else sent it.
// The database gives it to nobody before the two agreed (schema.sql: plaza_offers, plaza_bids, plaza_fetch).
import * as THREE from 'three';
import * as content from './content.js';
import { h, toast } from './dom.js';
import { T, bilingual } from './i18n.js';
import { isOn } from './features.js';
import { heart } from './likes.js';
import { isOwnRoom } from './own-room.js';
import { landOf, cleanLand, MAX_LANDS } from './lands.js';
import { pictures, cleanGift } from './gift.js';

const MAX_OFFERS = 6;
/* ---------- a room that can be given away ---------- */
const ROOM = ['size', 'look', 'items', 'added', 'inner', 'floors', 'openings', 'sides', 'around'], HOUSE = ['size', 'look', 'walls', 'sides', 'around', 'mats', 'tex', 'items', 'keep', 'absent', 'me', 'cats', 'hides', 'lamps', 'slots', 'front', 'outside'];
const only = (o, keys) => Object.fromEntries(keys.filter((k) => o?.[k] != null).map((k) => [k, o[k]])), kept = /media:\/\/|\/storage\/v1\//; // a file that belongs to somebody
export function cleanRoom({ house, room, land }) {
  if (!isOwnRoom(house) || house.page) return null;
  const piece = ({ gift, photo, words, text, at, ...x }) => x, r = only(room || {}, ROOM);
  if (r.items) r.items = Object.fromEntries(Object.entries(r.items).filter(([, x]) => x && typeof x === 'object' && !kept.test(JSON.stringify(x))).map(([id, { gone, away, ...x }]) => [id, gone || away ? { ...x, off: true } : x]));
  if (Array.isArray(r.added)) r.added = r.added.filter((x) => x && !x.off && !x.gone && !x.away && !x.photo && x.kind !== 'stairs' && !kept.test(JSON.stringify(x))).map(piece); // stairs lead to a floor that does not come along
  const l = land ? cleanLand(land) : null; for (const o of [r, house]) if (/^own-/.test(o.around || '') && o.around !== l?.id) { if (o === r) delete r.around; else house = { ...house, around: 'grass' }; }
  return structuredClone({ house: only(house, HOUSE), room: r, ...(l ? { land: l } : {}) });
}
async function roomOf(id) {
  const got = await content.loadPlace(id); if (!got?.house) return null; const around = got.room?.around || got.house.around; return cleanRoom({ ...got, land: landOf(around) });
}
const jpeg = (c, most = 62000) => { let s = ''; for (const q of [0.86, 0.74, 0.6, 0.45, 0.3]) { s = c.toDataURL('image/jpeg', q); if (s.length < most) break; } return s; };
const onPaper = (img, w = 480, l = 360) => { const c = h('canvas', { width: w, height: l }), g = c.getContext('2d'); g.fillStyle = '#f6ead2'; g.fillRect(0, 0, w, l); g.drawImage(img, 0, 0, w, l); return jpeg(c); };
// The room from above and the side, as in the setup. One drawing surface, let go at once.
export async function roomPicture({ house, room, land }) {
  const [{ buildWorld }, { cutWalls }, { knowLands, myLands }] = await Promise.all([import('./world.js'), import('./walls.js'), import('./lands.js')]);
  if (land && !landOf(land.id)) knowLands([...myLands().map(([id]) => landOf(id)), land]);
  const gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, 4 / 3, 0.1, 140); gl.setSize(640, 480, false); gl.shadowMap.enabled = true; scene.background = new THREE.Color('#cfe0e4');
  try {
    const w = buildWorld(scene, { posts: [], house, yard: true, near: true }); w.setLayout(room); for (const c of w.cats) c.visible = false; if (w.garden?.root) w.garden.root.visible = false;
    const s = w.room.size, l = s.l + (s.d || 0), at = new THREE.Vector3(s.w / 2, s.h * 0.3, l / 2), span = Math.hypot(s.w, l); cam.position.copy(at).addScaledVector(new THREE.Vector3(5, 6.2, 6.4).normalize(), (span * 0.62) / Math.tan(17 * Math.PI / 180) + 0.6); cam.lookAt(at);
    scene.add(new THREE.HemisphereLight('#fff6e6', '#7d6a58', 1.9)); const sun = new THREE.DirectionalLight('#fff0d8', 2.3); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = 0.02; Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 44 }); sun.position.set(at.x + 3, 11, at.z + 6); sun.target.position.copy(at); scene.add(sun, sun.target);
    scene.updateMatrixWorld(true); cutWalls(w.walls, cam); gl.render(scene, cam); await new Promise((r) => setTimeout(r, 350)); cutWalls(w.walls, cam); gl.render(scene, cam); // pictures in the room come a moment later
    return onPaper(gl.domElement);
  } finally { scene.traverse((o) => o.geometry?.dispose()); gl.dispose(); gl.forceContextLoss(); }
}

/* ---------- taking home what I got ---------- */
async function asOwner(fn) { const was = content.isOwner(); if (!was) content.setOwner(true); try { return await fn(); } finally { if (!was) content.setOwner(false); } }
export const bringHome = (got) => asOwner(async () => {
  if (got.kind === 'thing') {
    const x = cleanGift({ id: '', data: { ...got.data, name: got.name }, at: Date.now() })?.thing; if (!x) throw new Error('piece');
    const layout = (await content.loadRoom('')) || {}; (layout.added ||= []).push({ id: 'add-' + Date.now().toString(36), kind: 'own', ...x, name: got.name, x: 1, y: 0, z: 1, r: 0, off: true }); await content.saveRoom(layout); return { thing: true };
  }
  const room = cleanRoom(got.data); if (!room) throw new Error('piece');
  let all = await content.loadScenes(); if (content.sceneCount(all) >= content.maxRooms()) throw new Error('no_room');
  if (room.land) { const id = 'own-' + Date.now().toString(36).slice(-6); let fits = (all.lands || []).filter((l) => !l.off).length < MAX_LANDS; if (fits) all = content.withLand(all, { ...room.land, id }); for (const o of [room.room, room.house]) if (o.around === room.land.id) o.around = fits ? id : 'grass'; }
  const id = 's' + Date.now().toString(36), next = { ...all, list: [...all.list, { id, name: got.name.slice(0, 24) }] };
  await content.saveOther(id, room); await content.saveScenes(isOn('map') || all.sets ? content.intoSet(next, id) : next); return { id }; // last, so that a room in the list always has its furniture
});

/* ---------- the stand on the square ---------- */
// cards: what plaza-cards.js gives (open, shut, btn, link, own, by, doing, report) · ask: the plaza
export function createTrade(cards, ask) {
  const { open, btn, link, own, by, doing } = cards, call = content.plaza, kindName = (k) => (k === 'room' ? '一间房间' : '一件东西');
  const pic = (src) => h('img', { class: 'pz-pic', src: /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(src || '') ? src : '', alt: '' });
  async function board() {
    const body = open('以物换物', h('p', { class: 'pz-note' }, '正在打开…')); let all; try { all = await call('trades'); } catch (e) { return body.replaceChildren(h('p', {}, cards.why(e))); }
    if (!body.isConnected) return; ask.unread();
    const mine = all.offers.filter((o) => o.by === ask.me && !o.gone), gone = all.offers.filter((o) => o.gone), wait = all.bids.filter((b) => b.state === 'wait' && b.owner === ask.me), yes = all.bids.filter((b) => b.state === 'yes' && !b.got), out = all.bids.filter((b) => b.by === ask.me && b.state !== 'yes');
    const again = async () => { await ask.reload(); board(); };
    body.replaceChildren(...[h('p', { class: 'pz-note' }, '拿一件东西或一间房间出来，看看别人愿意拿什么换。换成以后，两边都得到一份复制品，自己的那份还在。'),
      yes.length ? h('div', { class: 'pz-cards' }, yes.map((b) => { const iGot = b.owner === ask.me ? b.name : b.for; return h('div', { class: 'pz-card pz-hot' }, h('b', {}, '换成了'), h('div', { class: 'pz-row2' }, b.owner === ask.me ? pic(b.pic) : pic(b.forpic), h('div', {}, own(iGot), h('p', { class: 'pz-note' }, T`${ask.name(b.owner === ask.me ? b.by : b.owner)} 给你的`))), h('div', { class: 'pz-do' }, btn('收下', (e) => take(e.currentTarget, b), true), link('谢谢 TA', () => cards.talk(b.owner === ask.me ? b.by : b.owner)))); })) : null,
      wait.length ? h('div', { class: 'pz-cards' }, wait.map((b) => { const w = b.words ? own(b.words, 'p', 'pz-text') : null; return h('div', { class: 'pz-card pz-hot' }, h('div', { class: 'pz-row2' }, pic(b.pic), h('div', {}, own(b.name, 'b'), h('p', { class: 'pz-note' }, kindName(b.kind)), h('p', { class: 'pz-note' }, T('想换你的：'), own(b.for)))), w, w ? bilingual([w], { small: true }) : null, h('div', {}, by(b.by)),
        h('div', { class: 'pz-do' }, btn('换', async (e) => doing(e.currentTarget, async () => { await call('answer', { b: b.id, yes: true }); await again(); })(), true), btn('这次不换', async (e) => doing(e.currentTarget, async () => { await call('answer', { b: b.id, yes: false }); await again(); })()))); })) : null,
      h('button', { type: 'button', class: 'pz-plus', onclick: () => (mine.length >= MAX_OFFERS ? toast('已经放满了，先拿走一样', 4000) : choose('拿一样出来换', (x) => offer(x))) }, '＋ 拿一样出来换'),
      h('div', { class: 'pz-grid' }, all.offers.filter((o) => !o.gone).map((o) => { const n = own(o.name, 'b'), w = o.want ? own(o.want) : null, asked = out.find((b) => b.offer === o.id && b.state === 'wait'); return h('div', { class: 'pz-card' }, pic(o.pic), n, h('p', { class: 'pz-note' }, kindName(o.kind)), w ? h('p', {}, h('span', { class: 'pz-note' }, '想换：'), w) : null, bilingual(w ? [n, w] : [n], { small: true }), h('div', {}, by(o.by)), heart('offer|' + o.id, { plaza: true }),
        h('div', { class: 'pz-do' }, o.by === ask.me ? [link('改', () => offer(o)), link('拿下来', () => away(o))] : [asked ? h('span', { class: 'pz-note' }, T('等 TA 答复：'), own(asked.name)) : btn('我想换', () => choose('你拿什么换？', (x) => bid(o, x)), true), asked ? link('撤回', async (e) => doing(e.currentTarget, async () => { await call('bid_drop', { b: asked.id }); await again(); })()) : null, ask.admin ? link('拿下来', () => away(o)) : link('举报', () => cards.report(o.by, { about: o.name }))])); })),
      all.offers.some((o) => !o.gone) ? null : h('p', { class: 'pz-note' }, '还没有人拿东西出来。第一样可以是你的。'),
      out.some((b) => b.state === 'no') ? h('p', { class: 'pz-note' }, T`这次没换成：${out.filter((b) => b.state === 'no').map((b) => b.for).join('、')}`) : null,
      gone.length ? h('p', { class: 'pz-note' }, '最近拿下来的，留 7 天') : null, gone.length ? h('div', { class: 'pz-list' }, gone.map((o) => h('div', { class: 'pz-row' }, own(o.name), btn('放回去', async (e) => doing(e.currentTarget, async () => { await call('offer_gone', { i: o.id, away: false }); await again(); })())))) : null].filter(Boolean));
  }
  const away = (o) => doing(null, async () => { await call('offer_gone', { i: o.id, away: true }); await ask.reload(); board(); toast('拿下来了。7 天内能在这里放回去', 4000); })({ currentTarget: document.activeElement });
  async function take(b, bid) {
    if (b.disabled) return; b.disabled = true; b.textContent = T('正在搬回家…');
    try {
      const got = await call('fetch', { b: bid.id }), home = await bringHome(got); await call('fetch', { b: bid.id, took: true }); ask.unread();
      open('收下了', h('p', {}, home.thing ? '放在你家里了，还没摆出来。在「编辑房间」里把它拿出来摆。' : '你家多了一间房间，里面的家具都能改。'), h('div', { class: 'pz-do' }, h('a', { class: 'pn-btn pn-btn--main', href: home.id ? content.sceneUrl(home.id) : 'index.html' }, home.id ? '去看看' : '回我的家'), btn('留在广场', board)));
    } catch (e) { b.disabled = false; b.textContent = T('收下'); toast(/no_room|too many rooms/.test(e.message) ? '你的房间满了。先删掉一间不要的，再来收下，它会等你' : cards.why(e), 6000); }
  }
  // One of my things, or one of my rooms. then({ kind, name, pic, data })
  async function choose(title, then) {
    const body = open(title, h('p', { class: 'pz-note' }, '正在打开…')); let things = [], scenes = null; try { [things, scenes] = await Promise.all([content.myThings(), content.loadScenes()]); } catch (e) { console.warn(e); }
    if (!body.isConnected) return;
    const homes = scenes ? [['home', T`${content.memberName()}的家`], ...scenes.list.filter((s) => !s.off && !s.page).map((s) => [s.id, s.name])] : [], pics = pictures(), shot = (x) => { try { return pics.of(x.model); } catch (e) { console.warn(e); return ''; } };
    const rooms = h('div', { class: 'pz-list' }, homes.map(([id, name]) => h('button', { type: 'button', class: 'pz-row', 'data-tap': '拿一间房间来换', onclick: async (e) => {
      const b = e.currentTarget; if (b.disabled) return; b.disabled = true; const tag = h('em', {}, '正在拍照…'); b.append(tag);
      try { const data = await roomOf(id); if (!data) { toast('这间不能换：它是固定的，或者是整个搬进来的网页', 4500); return; } if (JSON.stringify(data).length > 800000) { toast('这间太大了，换一间', 4000); return; } const p = await roomPicture(data); if (body.isConnected) then({ kind: 'room', name, pic: p, data }); } catch (x) { toast(cards.why(x), 4500); } finally { b.disabled = false; tag.remove(); }
    } }, h('i', { class: 'nb-roof', 'aria-hidden': 'true' }), own(name))));
    body.replaceChildren(h('p', { class: 'pz-note' }, '我的房间。过去的是墙、地板和家具，帖子、照片和留言都不会跟着走。'), rooms, h('p', { class: 'pz-note' }, '我做过的东西'),
      things.length ? h('div', { class: 'gf-things' }, things.slice(0, 40).map((x) => { const src = shot(x); return h('button', { type: 'button', class: 'gf-thing', 'data-tap': '拿一件东西来换', onclick: async () => { const img = new Image(); img.src = src; try { await img.decode(); } catch { return; } then({ kind: 'thing', name: x.name, pic: onPaper(img), data: { cat: x.cat, model: x.model } }); } }, h('img', { src, alt: '' }), own(x.name)); })) : h('p', { class: 'pz-note' }, '你还没有自己做的东西。'));
    pics.stop();
  }
  function offer(x) { // new, or the words of one that is up
    const name = h('input', { class: 'pn-input', maxlength: 40, value: x.name }), want = h('textarea', { class: 'pn-input', rows: 2, maxlength: 200, placeholder: '比如：一张木头桌子，或者什么都行' }); want.value = x.want || '';
    open(x.id ? '改几个字' : '拿出来换', pic(x.pic), h('div', { class: 'pz-form' }, h('label', {}, '名字', name), h('label', {}, '想换什么（可以不写）', want), h('div', { class: 'pz-do' }, btn(x.id ? '保存' : '放上去', async (e) => { if (!name.value.trim()) return name.focus(); await doing(e.currentTarget, async () => { await call('offer', { t: x.id ? { id: x.id, name: name.value, want: want.value } : { kind: x.kind, name: name.value, want: want.value, pic: x.pic, data: x.data } }); await ask.reload(); board(); toast(x.id ? '改好了' : '放上去了。有人想换，「串门」上会有提醒', 4500); })(); }, true), btn('取消', board))));
  }
  function bid(o, x) {
    const words = h('input', { class: 'pn-input', maxlength: 200, placeholder: '想说的话（可以不写）', 'aria-label': '想说的话（可以不写）' });
    open(T`换 ${o.name}`, h('div', { class: 'pz-swap' }, h('div', {}, pic(x.pic), h('p', { class: 'pz-note' }, '你给 TA'), own(x.name)), h('b', { 'aria-hidden': 'true' }, '⇄'), h('div', {}, pic(o.pic), h('p', { class: 'pz-note' }, '你得到'), own(o.name))), words, h('p', { class: 'pz-note' }, 'TA 同意以后，两边各得一份复制品。你自己的那份还在。'),
      h('div', { class: 'pz-do' }, btn('问问 TA', async (e) => doing(e.currentTarget, async () => { await call('bid', { o: o.id, t: { kind: x.kind, name: [...x.name].slice(0, 40).join(''), words: words.value, pic: x.pic, data: x.data } }); await ask.reload(); board(); toast('发过去了，等 TA 答复', 3500); })(), true), btn('取消', board)));
  }
  return { board };
}
