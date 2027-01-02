// The plaza (plaza.html): one square for all members, where people meet. Home is where one shows oneself; here one finds the others.
// Only members, and only who says they are 18 or older. The place itself: plaza-place.js · what opens: plaza-cards.js · who may what: schema.sql (plaza_…).
// Everybody may put up ten things (schema.sql: plaza_room), as at home; whether a tap opens something, and what, is up to them.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as content from './content.js';
import { h, toast } from './dom.js';
import { T, applyDom, langButton } from './i18n.js';
import { isOn } from './features.js';
import { mountAccount } from './account.js';
import { createDusk, lightAt } from './dusk.js';
import { createPeople } from './people.js';
import { GHOST } from './avatar.js';
import { KINDS } from './furniture.js';
import { buildPlaza, REACH, CENTER, FIXED } from './plaza-place.js';
import { canLike } from './likes.js';
import { stepFx } from './fx.js';
import { createHand } from './plaza-hand.js';
import { mountTidy } from './tidy.js';
import { createPace } from './pace.js';
import { dressPlaza } from './plaza-newyear.js';
import { createPets } from './plaza-pets.js';
import { createFeast, onTable } from './plaza-feast.js';
import { createStall } from './plaza-stall.js';
import { NEWYEAR, newYearStall, buildStall } from './stalls.js';
import { createCards, KIND_NAMES, saved, why } from './plaza-cards.js';
import { createTrade } from './plaza-trade.js';
import { createShop } from './plaza-shop.js';
import { createPolaroid } from './polaroid.js';
import { strangerCard, when, isNow } from './plaza-event.js';

const $ = (s) => document.querySelector(s), EVERY = 30000, MAX_THINGS = 10, asked = new URLSearchParams(location.search).get('e')?.trim().slice(0, 24) || ''; // the link of an event
applyDom(); $('.hud-nav').append(langButton());
new ResizeObserver(([e]) => document.documentElement.style.setProperty('--head', Math.ceil(e.target.offsetHeight) + 'px')).observe($('.hud-top'));
const say = (...kids) => { $('#loading').classList.add('done'); document.body.append(h('div', { class: 'gate' }, h('div', { class: 'gate-card' }, ...kids))); };
const home = () => h('a', { class: 'pn-btn', href: 'index.html' }, '回我的家');

content.ready.then(begin).catch((e) => { console.warn(e); say(h('h1', {}, '广场没打开'), h('p', { class: 'lg-msg' }, '网络不太好，过一会儿再试。'), h('div', { class: 'gate-form' }, h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: () => location.reload() }, '再试一次'), home())); });

async function begin() {
  const { me } = content.account();
  if (!isOn('plaza')) return location.replace('index.html');
  if (!me) return asked ? strangerCard(await content.eventCard(asked), asked, say) : location.replace('index.html'); // strangers log in there first
  mountAccount($('#account')); import('./clicks.js').then((m) => m.startClicks());
  let state; try { state = await content.plaza('me'); } catch (e) {
    if (!/find the function|does not exist/i.test(e.message)) throw e;
    return say(h('h1', {}, '广场还在准备'), h('p', { class: 'lg-msg' }, '数据库还差一步，很快就好。'), h('div', { class: 'gate-form' }, home()));
  }
  if (state.barred) return say(h('h1', {}, '广场暂时不能进'), h('p', { class: 'lg-msg' }, '管理员请你先离开广场。你的家和朋友的家照常。有疑问可以在头像菜单的「提意见」里写。'), h('div', { class: 'gate-form' }, home()));
  if (!state.in) return say(h('h1', {}, '社区广场'), h('p', { class: 'lg-msg' }, '家是展示自己的地方，广场是认识别人的地方。这里能碰到所有成员：走一走，说句话，写下你能给什么、想要什么，也可以摆上自己的东西。'),
    h('p', { class: 'gate-small' }, '放在广场的东西和说的话，进来的成员都看得到。请别写住址和电话。遇到不舒服的事，点那个人，可以拉黑和举报。'),
    h('div', { class: 'gate-form' }, h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: async (e) => { e.currentTarget.disabled = true; try { await content.plaza('enter', { grown: true }); location.reload(); } catch (x) { toast(why(x)); e.target.disabled = false; } } }, '我满 18 岁，进去'), home()));
  await open(me, state);
}

async function open(me, state) {
  let all = await content.plaza('all'), look = null; try { look = await content.myLook(); } catch (e) { console.warn(e); }
  /* ---------- the picture ---------- */
  const host = $('#scene'), renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.1, 160), canvas = renderer.domElement;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; const pace = createPace(renderer, { resize: () => resize() }); host.append(canvas);
  const controls = new OrbitControls(camera, canvas); Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, minDistance: 4, maxDistance: 24, minPolarAngle: 0.2, maxPolarAngle: 1.4, enablePan: false });
  const resize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }; resize(); addEventListener('resize', resize);
  const far = innerWidth < innerHeight ? 1.25 : 1; controls.target.set(0, 0.9, 7); camera.position.set(0, 0.9 + 4.4 * far, 7 + 9.6 * far);
  const hemi = new THREE.HemisphereLight('#fff6e6', '#7d6a58', 1.6), sun = new THREE.DirectionalLight('#fff0d8', 2.4), dusk = createDusk(scene, () => new THREE.Vector3(0, 0, 0));
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 0.5, far: 60 }); scene.add(hemi, sun, sun.target);
  const place = buildPlaza(scene), glow = new THREE.PointLight('#ffc67a', 0, 16, 1.4); glow.position.set(0, 3.2, 1.5); scene.add(glow); const inside = new THREE.PointLight('#ffc67a', 0, 9, 1.4); inside.position.set(0, 2.2, (CENTER.z0 + CENTER.z1) / 2); scene.add(inside);
  const party = isOn('newyear') ? dressPlaza(place.root, { REACH, CENTER }) : null;
  function applyTime() {
    const d = new Date(), hour = d.getHours() + d.getMinutes() / 60, l = lightAt(hour), ang = ((hour - 6) / 12) * Math.PI;
    $('#sky').style.setProperty('--sky-top', '#' + l.top.getHexString()); $('#sky').style.setProperty('--sky-bottom', '#' + l.low.getHexString());
    hemi.intensity = l.soft; hemi.color.copy(l.above); hemi.groundColor.copy(l.below); sun.intensity = l.strong; sun.color.copy(l.sun); dusk.set(l, true); party?.set(l, hemi, sun);
    sun.userData.from = l.night > 0.6 ? new THREE.Vector3(8, 18, 9) : new THREE.Vector3(-Math.cos(ang) * 14, 7 + Math.max(0.25, Math.sin(ang)) * 15, 9);
    for (const b of place.bulbs) b.emissiveIntensity = 0.25 + 1.5 * l.night; glow.intensity = (party ? 34 : 16) * l.night; inside.intensity = (party ? 15 : 9) * l.night; glow.visible = inside.visible = l.night > 0.05; document.body.classList.toggle('night', l.night > 0.5);
  }
  applyTime(); setInterval(applyTime, 60000);

  /* ---------- the people ---------- */
  let folk = null, placing = null, hand = null, stall = null, pets = null, feast = null;
  const events = () => all.things.filter((t) => t.event && !t.gone && !t.old && isNow(t.event)), beside = (t, p, d) => !!p && Math.hypot(p.x - t.x, p.z - t.z) < d;
  const hush = (u) => !!u && events().some((t) => t.event.out.includes(u) && beside(t, folk?.where(), 9)); // the host sent them away: nobody at the event hears them
  const draw = () => { const was = layer.style.display; layer.style.display = 'none'; renderer.render(scene, camera); layer.style.display = was; }, skyNow = () => { const s = getComputedStyle($('#sky')); return [s.getPropertyValue('--sky-top').trim() || '#a4c5d8', s.getPropertyValue('--sky-bottom').trim() || '#f6e0c2']; };
  const polaroid = createPolaroid({ canvas, draw, sky: skyNow, hang: null, where: () => ({ world: 'plaza', who: '', scene: '', place: T('广场') }) });
  const picture = (g, w, l) => { // for a poster: the square as one sees it when coming in, whatever the screen
    const [a, b] = skyNow(), f = g.createLinearGradient(0, 0, 0, l), cam = new THREE.PerspectiveCamera(52, w / l, 0.1, 160); f.addColorStop(0, a); f.addColorStop(1, b); g.fillStyle = f; g.fillRect(0, 0, w, l);
    cam.position.set(0.3, 3.3, 12.1); cam.lookAt(0, 2.4, 0); place.whole(true); renderer.setSize(w, l, false); renderer.render(scene, cam); g.drawImage(canvas, 0, 0, w, l); place.whole(false); resize(); renderer.render(scene, camera);
  };
  const nobody = { group: new THREE.Group() }; nobody.group.visible = false;
  folk = createPeople({ scene, camera, canvas, controls, nameOf: () => '', avatar: nobody, look: look || GHOST, settle() {}, paused: () => !!placing || polaroid.isOpen(), hush, shoot: () => polaroid.open(), flyTo: (t, p) => { controls.target.copy(t); camera.position.copy(p); last = null; },
    gifted: (who, u) => { folk.note(who, T`送给${name(u)}一份礼物`); if (u === me.id) hand?.came(); },
    pets: (key, p) => pets?.got(key, p), left: (key) => pets?.left(key),
    tapped: (who) => (who.u === me.id ? stall?.open() : stall?.see(who.u)),
    ordered: (from, u, text) => { if (u === me.id) stall?.ordered(from, text); }, passed: (who, u, thing) => { folk.note(who, T`递给${name(u)}`); if (u === me.id && thing && !who.me) hand?.passed(who.u, thing); },
    at: { world: place.world, place: 'square', shut: false, cap: 60, common: 'plaza', pace: 2.3, hide: (u) => all.blocked.includes(u) } });
  if (isOn('tidy')) mountTidy();
  const name = (u) => (u === me.id ? me.name : content.houses().find((w) => w.owner === u)?.name) || T('一位成员');

  /* ---------- what is in the plaza ---------- */
  let mark = state.mark;
  const live = () => all.things.filter((t) => t.place === 'square' && !t.gone && !t.old && !onTable(t)); const mineUp = () => all.things.filter((t) => t.place === 'square' && !t.gone && !t.old && t.by === me.id);
  function paint() {
    place.setThings(live()); place.setOnTop(all.things.filter((t) => onTable(t) && !t.gone && !t.old)); place.setTree(all.things.filter((t) => t.place === 'tree' && !t.gone)); folk.changed(); tags();
    const offers = all.offers || []; place.boards.trade.write(T('以物换物'), offers.length ? offers : [T('拿一样出来，'), T('看看别人用什么换')]);
    const here = content.houses().filter((w) => w.name), give = all.things.filter((t) => t.place === 'give' && !t.gone && !t.old).reverse(), news = all.things.filter((t) => t.place === 'center' && !t.gone).reverse();
    place.boards.people.write(T('社区成员'), here.length > 5 ? [...here.slice(-4).reverse().map((w) => w.name), T`一共 ${here.length} 位`] : here.map((w) => w.name));
    place.boards.give.write('Give & Gain', give.length ? give.map((t) => (t.title ? T`能给：${t.title}` : T`想要：${t.text}`)) : [T('写下你能给什么'), T('也写下你想要什么')]);
    place.boards.center.write(T('社区公告'), news.length ? news.map((t) => t.title) : [T('现在还没有公告。')]);
  }
  async function reload() { all = await content.plaza('all'); clearTable(); paint(); }
  // The shared table came later than some things: what stood there is shown beside it.
  function clearTable() { if (!feast) return; feast.settle(all.things); const [x, z] = FIXED.feast; for (const t of all.things) if (t.place === 'square' && !onTable(t) && Math.abs(t.x - x) < 2.1 && Math.abs(t.z - z) < 1.5) t.x = x + (t.x < x ? -2.5 : 2.5); }
  const unread = (n) => { const i = $('#bar .pz-mail'); if (i) { i.textContent = n; i.hidden = !n; } };
  async function check() {
    try { const m = await content.plaza('me'); if (!m.in) return location.reload(); unread(m.unread); waiting(m.trade); if (m.mark !== mark) { mark = m.mark; await reload(); } } catch (e) { console.warn('plaza', e); }
  }
  setInterval(() => { if (!document.hidden) check(); }, EVERY); document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });

  // What I put up before it was kept: into my library from its card
  const toLibrary = (t) => h('button', { type: 'button', class: 'pn-btn', onclick: (e) => cards.doing(e.currentTarget, async () => { const { on: _, dish: __, was: ___, ...piece } = t.piece; if ((await content.loadLibrary()).items.some((x) => !x.gone && x.name === (t.title || piece.name) && JSON.stringify(x.piece.model?.parts) === JSON.stringify(piece.model.parts))) return toast('库里已经有这件了', 3000); await content.addToLibrary({ id: 'plaza-' + t.id.replaceAll('-', ''), name: String(t.title || piece.name || T('物品')).slice(0, 24), cat: ['floor', 'top', 'wall'].includes(piece.cat) ? piece.cat : 'top', piece, ...(t.text ? { opens: { open: true, name: String(t.title || piece.name || T('物品')).slice(0, 24), hint: t.text.slice(0, 200) } } : {}) }); toast('收进你的库了', 3500); })() }, '收进我的库');
  const cards = createCards({ me: me.id, admin: content.isAdmin(), all: () => all, reload, name, here: () => folk.here(), walk: (x, z) => folk.goTo(x, z), showCard: (id) => place.showCard(id), picture, move: (t) => startPlacing(t), look: (t) => shop.look(t), again: () => folk.again(), unread: check,
    pets: isOn('pets') ? () => pets.choose() : null,
    offers: (t) => [...(feast?.offers(t) || []), ...(t.by === me.id && !t.kind && t.piece?.kind === 'own' && isOn('library') ? [toLibrary(t)] : [])],
    carry: isOn('craft') ? () => hand.carry() : null,
    gift: isOn('craft') ? (u) => hand.give(u) : null,
    dress: async () => (await import('./avatar-setup.js')).showAvatarSetup({ look, onSave: (l) => { look = l; folk.look(l); } }) });
  const trade = createTrade(cards, { me: me.id, admin: content.isAdmin(), name, reload, unread: check });
  const shop = createShop(cards, { put: (piece, t) => startPlacing(t ? { ...t, piece: { ...piece, ...(t.piece?.room ? { room: t.piece.room } : {}) } } : { piece }) });
  if (isOn('craft')) hand = createHand({ shape: place.shape, table: () => (feast ? feast.serveHeld : null), served: (u) => stall?.done(u), me: me.id, folk, cards, name, worldOf: (u) => content.houses().find((w) => w.owner === u)?.id || '', place: (piece, then) => (mineUp().length >= MAX_THINGS ? toast('放满了。拿走一样，就能换新的。', 4500) : startPlacing({ piece }, then)) });
  if (hand && isOn('stall')) stall = createStall({ me: me.id, folk, cards, name, events, make: hand.order, fold: hand.fold, reload, showCard: (id) => place.showCard(id), putUp: () => mine() });
  if (isOn('pets')) pets = createPets({ scene, me: me.id, folk, cards, name });
  if (hand && isOn('feast')) { place.addFeast(); feast = createFeast({ me: me.id, cards, all: () => all, place, hand, reload, where: () => folk.where() }); clearTable(); }
  const street = stall && isOn('newyear') ? Object.keys(NEWYEAR) : []; for (const id of street) place.addStall(id, buildStall(newYearStall(id)).group, NEWYEAR[id].at);
  if (street.length) setInterval(() => { let other = false; for (const id of street) { const g = place.items.get('ny-' + id).group, on = !folk.taken(id); if (g.visible !== on) { g.visible = on; other = true; } } if (other) { folk.changed(); tags(); } }, 700);
  const OPENS = { people: cards.members, give: cards.give, center: cards.center, tree: () => cards.hangUp(), trade: trade.board, feast: () => feast.open() };
  let tradeTag = null, waits = 0; const waiting = (n) => { waits = n || 0; if (tradeTag) { tradeTag.textContent = waits; tradeTag.hidden = !waits; } };

  /* ---------- small labels over what can be opened ---------- */
  const layer = h('div', { class: 'pz-tags' }), labels = []; document.body.append(layer);
  function tags() {
    layer.replaceChildren(); labels.length = 0;
    const add = (x, y, z, kind, text, near, fn) => { const el = h('button', { type: 'button', class: 'pz-tag', 'data-kind': kind, 'data-tap': kind === 'fixed' ? text : '广场上能点的东西', onclick: fn }); el.textContent = kind === 'fixed' ? T(text) : text; layer.append(el); labels.push({ el, at: new THREE.Vector3(x, y, z), near }); };
    add(FIXED.people[0], 2.75, FIXED.people[1], 'fixed', '社区成员', 99, cards.members); add(FIXED.trade[0], 2.3, FIXED.trade[1], 'fixed', '以物换物', 99, trade.board); labels.at(-1).el.append(tradeTag = h('i', { hidden: true }, '0')); waiting(waits); add(FIXED.give[0], 2.75, FIXED.give[1], 'fixed', 'Give & Gain', 99, cards.give); add(0, 3.9, CENTER.z1, 'fixed', '社区中心', 99, () => { const p = folk.where(); if (p && p.z < CENTER.z1) cards.center(); else { folk.goTo(0, CENTER.z0 + 1.6); toast('走进社区中心，里面的板子可以点开', 3500); } });
    if (feast) add(FIXED.feast[0], 0.3, FIXED.feast[1] + 1.1, 'fixed', '大桌子', 99, () => feast.open());
    for (const id of street) { const it = place.items.get('ny-' + id); if (it.group.visible) add(it.group.position.x, 2.25, it.group.position.z, 'event', T(NEWYEAR[id].name), 12, () => stall.street(id)); }
    for (const t of live()) if (t.kind) { const it = place.items.get(t.id); if (it) add(t.x, place.boxOf(it).max.y + 0.35, t.z, t.kind, (t.event && isNow(t.event) && new Date(t.event.starts) < Date.now() ? T('进行中 · ') : '') + (t.title || T(KIND_NAMES[t.kind])), t.event || t.kind === 'shop' ? 14 : 9, () => cards.thing(t)); }
  }
  const v = new THREE.Vector3();
  function showTags() {
    const head = parseFloat(document.documentElement.style.getPropertyValue('--head')) || 66;
    const p = folk.where() || controls.target, hide = folk.seeing() ? 7 : 99;
    for (const l of labels) {
      const d = Math.hypot(l.at.x - p.x, l.at.z - p.z); v.copy(l.at).project(camera);
      const on = d < Math.min(l.near, hide) && !(l.at.z === CENTER.z1 && p.z < CENTER.z1 + 0.5) && v.z < 1 && Math.abs(v.x) < 1 && v.y > -1 && ((1 - v.y) / 2) * innerHeight > head + 34; l.el.style.display = on ? '' : 'none';
      if (on) l.el.style.transform = `translate(${((v.x + 1) / 2) * innerWidth}px, ${((1 - v.y) / 2) * innerHeight}px) translate(-50%, -100%)`;
    }
  }

  /* ---------- tapping ---------- */
  const ray = new THREE.Raycaster(), aim = (e) => { ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera); return ray; }, flat = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); ray.params.Line.threshold = 0.02;
  const spot = () => (placing?.small && place.tableHit(ray, placing.t.id)) || ray.ray.intersectPlane(flat, v); // small things: also on a table
  const itemOf = (o) => { for (let n = o; n; n = n.parent) if (n.userData.item) return place.items.get(n.userData.item); return null; };
  const visible = (o) => { for (let n = o; n; n = n.parent) if (!n.visible) return false; return true; };
  const cardNear = (e, far) => { // a card is small on a phone: a tap right beside one means it
    let best = null, least = 20; for (const [id, c] of place.hung) { if (!c.g.visible) continue; v.copy(c.g.position); v.y -= 0.22; if (v.distanceTo(camera.position) > far + 1) continue; v.project(camera); if (v.z > 1) continue; const d = Math.hypot(((v.x + 1) / 2) * innerWidth - e.clientX, ((1 - v.y) / 2) * innerHeight - e.clientY); if (d < least) { least = d; best = id; } }
    return best;
  };
  // On a seat: lie down, get up, or see what there is about it
  const seatRow = h('div', { class: 'ph', hidden: true }); document.querySelector('.hr').insertBefore(seatRow, document.querySelector('.hr-row')); let seated = null, seatAs = '';
  function sitOn(it, t, pose, point) { seated = { it, t, point: point.clone() }; folk.rest(it, pose, point); seatRows(); }
  function seatRows() {
    const r = folk.resting(), on = r && seated && place.items.get(seated.it.id) === seated.it && r.on === seated.it.id ? seated : null, as = on ? `${on.it.id} ${r.pose}` : ''; if (as === seatAs) return; seatAs = as; seatRow.hidden = !on; if (!on) return seatRow.replaceChildren();
    const b = (label, fn, main) => h('button', { type: 'button', class: 'hr-btn' + (main ? ' on' : ''), onclick: fn }, label);
    seatRow.replaceChildren(...[folk.seat(on.it)?.lie ? (r.pose === 'sleep' ? b('坐起来', () => sitOn(on.it, on.t, 'sit', on.point)) : b('躺下', () => sitOn(on.it, on.t, 'sleep', on.point), true)) : null, b('起来', () => folk.up()), on.t ? b('看看这件', () => { const t = all.things.find((x) => x.id === on.t.id); if (t) cards.thing(t); }) : null].filter(Boolean));
  }
  setInterval(seatRows, 400);
  let down = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) { down = null; return; } down = [e.clientX, e.clientY, performance.now()];
    if (placing && aim(e).intersectObject(placing.g, true).length) { placing.drag = true; controls.enabled = false; canvas.setPointerCapture(e.pointerId); }
  });
  canvas.addEventListener('pointermove', (e) => { if (placing?.drag && e.isPrimary) { aim(e); const p = spot(); if (p) putAt(p.x, p.z); } });
  addEventListener('pointercancel', () => { down = null; if (placing) placing.drag = false; controls.enabled = !folk.seeing(); });
  canvas.addEventListener('pointerup', (e) => {
    if (!e.isPrimary) return; const was = down; down = null;
    if (placing?.drag) { placing.drag = false; controls.enabled = true; return; }
    if (!was || Math.hypot(e.clientX - was[0], e.clientY - was[1]) > 8 || performance.now() - was[2] > 600) return;
    aim(e); if (placing) { const p = spot(); if (p) putAt(p.x, p.z); return; }
    const hit = ray.intersectObject(place.root, true).find((x) => visible(x.object) && !(x.object.material.transparent && x.object.material.opacity < 0.9)), who = folk.touched(ray);
    const pet = pets?.touched(ray); if (pet && (!hit || pet.distance < hit.distance + 0.05) && (!who || pet.distance < who.distance)) return pets.see(pet.p);
    if (who && (!hit || who.distance < hit.distance + 0.05)) return !who.u ? null : stall && folk.stallOf(who.u) ? (who.u === me.id ? stall.open() : stall.see(who.u)) : cards.person(who.u);
    if (hit && feast) for (let n = hit.object; n; n = n.parent) if (n.userData.top) { const t = all.things.find((x) => x.id === n.userData.top); if (t) return cards.thing(t); }
    if (!hit) return; for (let n = hit.object; n; n = n.parent) if (n.userData.card && n.userData.card !== 'new') return cards.tree(n.userData.card);
    const it = itemOf(hit.object), close = it?.hot && it.hot !== 'tree' ? null : cardNear(e, hit.distance); if (close) return close === 'new' ? cards.hangUp() : cards.tree(close);
    for (let n = hit.object; n; n = n.parent) if (n.userData.card) return cards.hangUp();
    if (it?.hot) return OPENS[it.hot](); if (it?.ny) return stall.street(it.ny);
    const t = it?.thing && all.things.find((x) => x.id === it.thing); if (t && t.kind === 'shop' && t.by !== me.id && cards.enter(t)) return; if (it && !t?.kind && folk.seat(it)) return folk.seat(it).here ? folk.up() : sitOn(it, t, 'sit', hit.point); if (t && (t.kind || t.by === me.id)) return cards.thing(t);
    if (t && canLike()) return cards.thing(t);
    folk.tap(hit);
  });

  /* ---------- putting something up ---------- */
  const bar = h('div', { class: 'pz-place', hidden: true }), told = h('p', {}, ''), okay = h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: finish }, '放这里'); document.body.append(bar);
  bar.append(told, h('div', {}, h('button', { type: 'button', class: 'pn-btn', onclick: () => { placing.turned = true; placing.r += Math.PI / 8; placing.g.rotation.y = placing.r; } }, '转一转'), okay, h('button', { type: 'button', class: 'pn-btn', onclick: () => stopPlacing() }, '取消')));
  function putAt(x, z) {
    const k = Math.min(1, (REACH - 0.6) / Math.max(0.01, Math.hypot(x, z))); x *= k; z *= k; placing.g.position.set(x, 0, z);
    const top = placing.small ? place.tableAt(x, z, placing.t.id) : null; placing.on = top; placing.g.position.y = top ? top.y : 0;
    if (top) { placing.ok = place.roomOn(x, z, placing.half, placing.t.id); okay.disabled = !placing.ok; told.textContent = T(placing.ok ? '放在这张桌子上' : '这里已经有东西了，挪开一点'); return; }
    placing.ok = place.free(x, z, placing.half, placing.t.id, placing.shop); okay.disabled = !placing.ok; told.textContent = T(placing.ok ? '拖着它走，或者点一个地方' : placing.shop ? '店开在外圈的草地上，点那里试试' : '这里放不下，换个地方');
    if (placing.shop && !placing.turned) placing.g.rotation.y = placing.r = Math.atan2(-x, -z); // its door looks at the tree
  }
  function startPlacing(t, then = null) { // t: one of mine that moves, or { piece }
    if (folk.seeing()) folk.leave(false); cards.shut(); const { g } = place.shape(t.piece), p = folk.where() || new THREE.Vector3(0, 0, 7), size = place.sizeOf(g);
    placing = { small: !!feast && !t.kind && !t.piece.shop && t.piece.kind !== 'board' && Math.max(size.x, size.z) < 0.9 && size.y < 1.2, on: null, t, g, then, r: t.r || 0, half: Math.max(size.x, size.z) / 2, drag: false, ok: false, shop: !!t.piece.shop, turned: false }; g.rotation.y = placing.r; g.traverse((o) => { o.castShadow = true; }); scene.add(g); if (t.id && place.groupOf(t.id)) place.groupOf(t.id).visible = false;
    document.body.classList.add('pz-placing'); bar.hidden = false;
    let at = t.id ? [t.x, t.z] : null;
    if (placing.shop && !at) for (const d of [10.3, 13.4]) for (const a of [1.95, -1.95, 1.2, -1.2, 2.2, -2.2, 0.85, -0.85]) { const q = [Math.sin(a) * d, Math.cos(a) * d]; if (!at && place.free(...q, placing.half, null, true)) at = q; } // left and right of the tree first
    for (let d = 1.3; !at && d < (placing.shop ? 18 : 9); d += 0.5) for (let i = 0; i < 12 && !at; i++) { const a = Math.PI + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.52, q = [p.x + Math.sin(a) * d, p.z + Math.cos(a) * d]; if (place.free(...q, placing.half, null, placing.shop)) at = q; }
    putAt(...(at || [p.x, p.z]));
    if (placing.shop && !t.id) { const g = placing.g.position; placing.shift = new THREE.Vector3(g.x - controls.target.x, 0, g.z - controls.target.z); controls.target.add(placing.shift); camera.position.add(placing.shift); }
    if (t.id) { placing.shift = new THREE.Vector3(t.x - controls.target.x, 0, t.z - controls.target.z); controls.target.add(placing.shift); camera.position.add(placing.shift); } // look there; and back afterwards
  }
  function stopPlacing() {
    if (!placing) return; const { g, t, shift } = placing; placing = null; if (shift) { controls.target.sub(shift); camera.position.sub(shift); } g.removeFromParent(); if (t.id && place.groupOf(t.id)) place.groupOf(t.id).visible = true; bar.hidden = true; document.body.classList.remove('pz-placing'); controls.enabled = true;
  }
  async function finish() {
    if (!placing?.ok) return; const { t, g, r } = placing, n = { ...t, place: 'square', x: g.position.x, z: g.position.z, r: Math.atan2(Math.sin(r), Math.cos(r)) }, { on } = placing; { const { on: _, dish: __, was: ___, ...piece } = t.piece; n.piece = on ? { ...piece, on: { id: on.id, x: Math.round(on.x * 1000) / 1000, z: Math.round(on.z * 1000) / 1000, r: r - place.items.get(on.id).group.rotation.y } } : piece; }
    if (on && !t.id) { const { then } = placing; okay.disabled = true; try { await content.plaza('put', { t: saved({ ...n, title: String(t.piece.name || '').slice(0, 24), text: '', link: '' }) }); await reload(); stopPlacing(); then?.(); toast('放到桌上了，大家都能来吃', 3500); } catch (e) { toast(why(e), 4500); okay.disabled = false; } return; }
    if (t.id) { okay.disabled = true; try { await content.plaza('put', { t: saved(n) }); await reload(); stopPlacing(); toast('挪好了'); } catch (e) { toast(why(e), 4500); okay.disabled = false; } return; }
    const { then } = placing; bar.hidden = true; cards.edit(n, (saved) => { stopPlacing(); if (saved) then?.(); if (saved) toast('放好了，大家都看得到', 3500); });
  }
  const openShop = () => (mineUp().length >= MAX_THINGS ? toast(T`一家店也算一样。你已经放满 ${MAX_THINGS} 样了，先在「放东西」里拿走一样`, 5000) : shop.look());
  // What I have here, what I took away in the last days, and what can be put up
  async function mine() {
    const here = mineUp(), past = all.things.filter((t) => t.old && t.event && t.by === me.id), gone = all.things.filter((t) => t.gone && t.by === me.id), full = here.length >= MAX_THINGS, label = (t) => t.title || T(t.place === 'tree' ? '树上的卡片' : t.piece?.kind === 'board' ? '留言板' : t.piece?.name || KINDS[t.piece?.kind]?.name || (t.place === 'give' ? 'Give & Gain' : '物品'));
    const body = cards.open('放东西', hand ? h('button', { type: 'button', class: 'pz-plus', onclick: () => hand.make() }, '＋ 现做一件') : null, h('p', { class: 'pz-note' }, T`每人能放 ${MAX_THINGS} 样，你放了 ${here.length} 样。`),
      here.length ? h('div', { class: 'pz-list' }, here.map((t) => h('button', { type: 'button', class: 'pz-row', 'data-tap': '我放在广场的东西', onclick: () => cards.thing(t) }, cards.own(label(t)), h('em', {}, t.kind ? KIND_NAMES[t.kind] : '只是摆着')))) : null);
    if (past.length) body.append(h('p', { class: 'pz-note' }, '办完的活动，改个时间就能再办'), h('div', { class: 'pz-list' }, past.map((t) => h('div', { class: 'pz-row' }, cards.own(label(t)), cards.btn('再办一次', () => cards.edit({ ...t, event: null }, (n) => { if (n) toast('又放上去了', 3000); }))))));
    if (gone.length) body.append(h('p', { class: 'pz-note' }, '最近拿走的，留 7 天'), h('div', { class: 'pz-list' }, gone.map((t) => h('div', { class: 'pz-row' }, cards.own(label(t) || t.text), cards.btn('放回去', async (e) => { const b = e.currentTarget; b.disabled = true; try { await content.plaza('gone', { i: t.id, away: false }); await reload(); mine(); } catch (x) { b.disabled = false; toast(why(x), 4500); } })))));
    if (full) return void body.append(h('p', {}, '放满了。拿走一样，就能换新的。'));
    const { createPicker } = await import('./plaza-pick.js'); if (!body.isConnected) return;
    const picker = createPicker({ shape: place.shape, own: cards.own, pick: (piece) => startPlacing({ piece }) }); body.append(picker.box);
    const timer = setInterval(() => { if (!picker.box.isConnected) { clearInterval(timer); picker.stop(); } }, 1000);
  }

  /* ---------- the map ---------- */
  const COLORS = { event: '#f2914a', shop: '#5e8a3e', words: '#8d78c9', board: '#5b9bb5' };
  function map() {
    const s = (tag, a, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, x] of Object.entries(a)) e.setAttribute(k, x); e.append(...kids); return e; }, dots = s('g', {}), K = CENTER;
    const svg = s('svg', { viewBox: '-17.5 -17.5 35 35', role: 'img', 'aria-label': T('广场地图') }, s('circle', { r: 17, fill: '#a9bf7c' }), s('rect', { x: -1.3, y: 6, width: 2.6, height: 10.6, fill: '#e4d2b2' }), s('rect', { x: -16.4, y: -1, width: 32.8, height: 2, fill: '#e4d2b2' }), s('circle', { r: 7.7, fill: '#e4d2b2' }),
      s('rect', { x: K.x0, y: K.z0, width: K.x1 - K.x0, height: K.z1 - K.z0, rx: 0.4, fill: '#c9704a' }), s('text', { x: 0, y: (K.z0 + K.z1) / 2 + 0.3 }, T('社区中心')), s('circle', { r: 2.7, fill: '#6d8a45' }), s('text', { x: 0, y: 0.35 }, T('大树')),
      ...[['people', '社区成员'], ['give', 'Give & Gain']].flatMap(([k, n]) => [s('rect', { x: FIXED[k][0] - 1.1, y: FIXED[k][1] - 0.2, width: 2.2, height: 0.5, rx: 0.1, fill: '#7a5436' }), s('text', { x: FIXED[k][0], y: FIXED[k][1] + 1.45 }, T(n))]), dots);
    const paintDots = () => {
      dots.replaceChildren(...live().flatMap((t) => [s('rect', { x: t.x - 0.4, y: t.z - 0.4, width: 0.8, height: 0.8, rx: 0.2, fill: COLORS[t.kind] || '#b9824f' }), ...(t.kind && t.title ? [s('text', { x: t.x, y: t.z - 0.75 }, [...t.title].slice(0, 9).join(''))] : [])]),
        ...folk.here().filter((p) => p.pos).flatMap((p) => [s('circle', { cx: p.pos.x, cy: p.pos.z, r: p.me ? 0.62 : 0.5, fill: p.me ? '#c8553d' : '#2b2440', stroke: '#fff8ea', 'stroke-width': 0.18 }), s('text', { x: p.pos.x, y: p.pos.z + 1.6 }, p.me ? T('我') : [...p.name].slice(0, 9).join(''))]));
    };
    svg.addEventListener('click', (e) => { const m = svg.getScreenCTM().inverse(), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); cards.shut(); folk.goTo(p.x, p.y); });
    const body = cards.open('地图', h('p', { class: 'pz-note' }, '点一个地方，小人就走过去。'), h('div', { class: 'pz-map' }, svg)); paintDots(); const timer = setInterval(() => (body.isConnected ? paintDots() : clearInterval(timer)), 700);
  }
  $('#bar').append(h('button', { type: 'button', onclick: map }, '地图'), h('button', { type: 'button', onclick: cards.talks }, h('span', {}, '私信'), h('i', { class: 'pz-mail', hidden: true }, '0')), h('button', { type: 'button', class: 'pz-add', 'data-tap': '放东西', onclick: mine }, h('b', { 'aria-hidden': 'true' }, '＋'), h('span', {}, '放东西')), h('button', { type: 'button', class: 'pz-add', 'data-tap': '开店', onclick: openShop }, h('b', { 'aria-hidden': 'true' }, '＋'), h('span', {}, '开店')), ...(stall ? [h('button', { type: 'button', class: 'pz-add', 'data-tap': '摆摊', onclick: stall.open }, h('b', { 'aria-hidden': 'true' }, '＋'), h('span', {}, '摆摊'))] : [])); $('#bar').hidden = false; unread(state.unread); waiting(state.trade);
  // Whoever a host sent away does not stand at the event
  setInterval(() => { const p = folk.where(), t = p && events().find((x) => x.event.out.includes(me.id) && beside(x, p, 5)); if (!t || placing) return; const a = Math.atan2(p.x - t.x, p.z - t.z), go = [0, 0.6, -0.6, 1.2, -1.2, 2, -2, Math.PI].map((d) => [t.x + Math.sin(a + d) * 7.5, t.z + Math.cos(a + d) * 7.5]).find(([x, z]) => Math.hypot(x, z) < REACH - 1 && folk.floor().open(x, z, 0)); if (folk.seeing()) folk.leave(); folk.voice.quiet(); if (go) folk.goTo(...go); toast(T`「${t.title}」的主办人请你先离开`, 5000); }, 4000);

  /* ---------- every moment ---------- */
  let last = null, before = performance.now();
  function frame(now) {
    requestAnimationFrame(frame); if (!pace.due(now, folk.moving() || !!placing)) return; const dt = Math.min(0.1, (now - before) / 1000); before = now; stepFx(dt);
    folk.step(dt, now / 1000, now); pets?.step(dt, now / 1000); const p = folk.where();
    if (p && !folk.seeing()) { const y = p.y + 1.3; if (!last) last = new THREE.Vector3(controls.target.x, controls.target.y, controls.target.z); const k = Math.min(1, dt * 5), dx = (p.x - last.x) * k, dy = (y - last.y) * k, dz = (p.z - last.z) * k; last.x += dx; last.y += dy; last.z += dz; if (!placing) { const go = v.set(dx, dy, dz); controls.target.add(go); camera.position.add(go); } }
    if (!folk.seeing()) controls.update();
    const c = p || controls.target; sun.position.copy(c).add(sun.userData.from); sun.target.position.copy(c); place.step(dt, camera, p); party?.step(camera, p); dusk.step(now / 1000, camera); showTags();
    renderer.render(scene, camera);
  }
  window.__pz = { hand: () => hand?.state, stall: () => stall?.state, pets: () => pets?.state, petsOf: pets, feastOf: feast, cards, feast: () => feast?.list(), sitOn, seats: () => ({ row: seatAs, rest: folk.resting() }), folk, place, camera, controls, renderer, all: () => all }; // for tests
  const go = new URLSearchParams(location.search), which = all.things.find((x) => x.id === go.get('t')); // from a message (inbox.js)
  if (go.get('t') || go.get('swap')) { history.replaceState(null, '', 'plaza.html'); if (go.get('swap')) trade.board(); else if (which) ({ tree: () => cards.tree(which.id), give: cards.give, center: cards.center }[which.place] || (() => cards.thing(which)))(); else toast('这样东西已经拿走了', 4000); }
  if (asked) { const card = await content.eventCard(asked).catch(() => null), t = all.things.find((x) => x.id === card?.id); history.replaceState(null, '', 'plaza.html'); if (t) { cards.thing(t); setTimeout(() => folk.goTo(t.x, t.z + 1.4), 2500); } else toast('这个活动结束了', 4000); }
  else if (state.soon?.length) setTimeout(() => toast(T`快开始了：「${state.soon[0].title}」${when({ starts: state.soon[0].starts }, { month: undefined, day: undefined })}`, 7000), 3500);
  paint(); requestAnimationFrame(frame); $('#loading').classList.add('done');
  if (!look) setTimeout(() => toast('你还没有打扮小人，现在是透明的。点自己可以换个样子', 6000), 2500);
}
