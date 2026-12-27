// 搭小屋: what a member sees before their house exists (gate.js), and again when they want another one (?setup).
// Two ways: photos of a real room (from-photos.js) or put together here; both end in the same screen, where colours and
// furniture are chosen, and both become the same kind of house (starter.js). Nothing is saved before 住进去.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as content from './content.js';
import { h, toast } from './dom.js';
import { buildWorld } from './world.js';
import { bakeStatic } from './kit.js';
import { cutWalls } from './walls.js';
import { mountAccount } from './account.js';
import { SIZES, WALLS, FLOORS, PIECES, pieceById, defaults, standardOpenings, makeHouse } from './starter.js';
import { readRoom, canRead, MAX_PHOTOS } from './from-photos.js';
import { isOwnRoom } from './own-room.js';

const ICON = {
  photo: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><path d="M7 15h8l3-5h12l3 5h8v24H7z"/><circle cx="24" cy="26" r="7.5"/></svg>',
  build: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><path d="M6 22 24 8l18 14"/><path d="M11 19v21h26V19"/><path d="M20 40V28h8v12"/></svg>',
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function showSetup({ first = true } = {}) {
  const state = { size: { ...SIZES.medium }, look: { wall: WALLS[0], floor: FLOORS[0] }, wanted: defaults(), room: null, away: new Set() };
  const view = createView();
  const plan = () => {
    const r = state.room;
    return makeHouse({ size: state.size, look: state.look, wanted: state.wanted, openings: r?.openings || standardOpenings(state.size), items: (r?.items || []).map(strip), mats: r?.mats, covers: r?.covers, taken: r?.taken, away: state.away });
  };
  const strip = ({ type, dim, color, photos, world, ...it }) => it;
  let shown = null;
  function draw(fresh = false) { shown = plan(); view.show(shown, fresh); return shown.full; }

  const card = h('div', { class: 'su' }), corner = h('div', { class: 'acct gate-acct su-acct' });
  document.body.append(card, corner);
  document.body.classList.add('at-setup');
  mountAccount(corner);
  const screen = (cls, ...kids) => { card.className = 'su ' + cls; card.replaceChildren(...kids.filter(Boolean)); card.scrollTop = 0; view.fit(cls === 'su--make'); };
  const back = (fn) => h('button', { type: 'button', class: 'su-back', onclick: fn }, '‹ 返回');
  const mainBtn = (text, fn) => h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: fn }, text);

  /* ---------- 1. how? ---------- */
  let ready = null; // can photos be read? asked once, early
  const asked = canRead().then((r) => (ready = r));
  function start() {
    state.room = null; state.away.clear();
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => fromFile(file.files[0]) });
    const way = (icon, title, text, fn) => h('button', { type: 'button', class: 'su-way', onclick: fn }, h('i', { html: icon, 'aria-hidden': 'true' }), h('b', {}, title), h('span', {}, text));
    screen('su--start', h('h1', {}, first ? '搭一间你的小屋' : '重新搭一间小屋'), h('p', { class: 'lg-msg' }, '选一种方式开始，之后随时能改。'),
      h('div', { class: 'su-ways' },
        way(ICON.photo, '上传照片生成', '拍几张你的房间，照着搭出一间', photos),
        way(ICON.build, '自己搭', '选大小、颜色和家具，一分钟就好', () => { draw(true); make(); })),
      h('div', { class: 'gate-links' }, h('button', { type: 'button', class: 'pn-link', onclick: () => file.click() }, '我有做好的小屋文件'), first ? null : h('a', { class: 'pn-link', href: 'index.html' }, '不搭了，回家')), file);
  }

  /* ---------- 2a. photos ---------- */
  let picked = []; // { file, src }
  function photos() {
    const input = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: () => {
      const more = [...input.files].filter((f) => f.type.startsWith('image/') || /\.hei[cf]$/i.test(f.name));
      if (picked.length + more.length > MAX_PHOTOS) toast(`最多 ${MAX_PHOTOS} 张`);
      picked.push(...more.slice(0, MAX_PHOTOS - picked.length).map((f) => ({ file: f, src: URL.createObjectURL(f) })));
      input.value = ''; paint();
    } });
    const grid = h('div', { class: 'su-photos' }), go = mainBtn('开始生成', run), note = h('p', { class: 'su-note', hidden: true });
    function paint() {
      grid.replaceChildren(...picked.map((p, i) => h('div', { class: 'su-photo', style: { backgroundImage: `url("${p.src}")` } }, h('button', { type: 'button', 'aria-label': `去掉第 ${i + 1} 张`, onclick: () => { URL.revokeObjectURL(p.src); picked.splice(i, 1); paint(); } }, '×'))),
        ...(picked.length < MAX_PHOTOS ? [h('button', { type: 'button', class: 'su-add', onclick: () => input.click() }, h('b', {}, '＋'), picked.length ? '再加几张' : '选照片')] : []));
      go.disabled = !picked.length || ready === false;
    }
    screen('su--photos', back(start), h('h2', {}, '上传房间的照片'),
      h('ul', { class: 'su-tips' }, h('li', {}, '全景照最好，或者站在四个角落各拍一张'), h('li', {}, '拍到墙、地板、窗户、门和大件家具'), h('li', {}, '收起有名字、地址的东西，人也别入镜')),
      grid, input, note, go, h('p', { class: 'gate-small' }, '照片会发给 AI（Anthropic 的 Claude）看，用来搭房间。串门不保存这些照片。'));
    paint();
    asked.then(() => {
      if (ready || !note.isConnected) return;
      note.hidden = false; paint();
      note.replaceChildren('照片生成还没开通。可以先自己搭一间，开通后再用照片换掉。', h('button', { type: 'button', class: 'pn-link', onclick: () => { draw(true); make(); } }, '先自己搭 ›'));
    });
  }
  async function run() {
    const bar = h('i', {}), text = h('p', { class: 'lg-msg', role: 'status' }, '正在看照片，认出墙、窗户和家具……');
    let at = 0.04, stop = false;
    const set = (v) => { at = Math.max(at, v); bar.style.width = at * 100 + '%'; };
    const creep = setInterval(() => set(at + (0.45 - at) * 0.02), 500); // the first look takes a while
    const stay = (e) => { e.preventDefault(); };
    addEventListener('beforeunload', stay);
    screen('su--work', h('h2', {}, '正在搭你的房间'), h('div', { class: 'su-bar' }, bar), text, h('p', { class: 'gate-small' }, '一般要一两分钟，先别关这个页面。'), h('div', { class: 'gate-links' }, h('button', { type: 'button', class: 'pn-link', onclick: () => { stop = true; done(); photos(); } }, '取消')));
    const done = () => { clearInterval(creep); removeEventListener('beforeunload', stay); };
    const use = (room) => { Object.assign(state, { room, size: { ...room.size }, look: { ...room.look }, wanted: new Set(), away: new Set() }); draw(true); };
    try {
      const room = await readRoom(picked.map((p) => p.file), (step, k, found) => {
        if (stop) return;
        if (found) { clearInterval(creep); text.textContent = `认出了 ${found.items.length} 样东西，正在一件一件做出来……`; set(0.48); use(found); }
        if (step === 'build') set(0.48 + 0.5 * k);
      });
      if (stop) return;
      use(room); make();
      if (room.simple) toast('有几件家具没做细，先用简单的样子代替', 5000);
    } catch (e) {
      if (stop) return;
      console.warn(e); photos(); toast(e.message, 6000);
    } finally { done(); }
  }

  /* ---------- 2b. a house that is already made ---------- */
  async function fromFile(file) {
    if (!file) return;
    try {
      const house = JSON.parse(await file.text());
      if (!isOwnRoom(house) || JSON.stringify(house).length > 900000) throw new Error('not a house');
      view.show({ house, room: {} }, true);
      const go = mainBtn('就用这间，住进去', () => save(go, { house, room: {} }));
      screen('su--make', h('div', { class: 'su-head' }, back(start), h('h2', {}, '这是文件里的小屋')), h('p', { class: 'lg-msg' }, '拖动画面可以转着看。住进去以后，家具和尺寸都还能改。'), h('div', { class: 'su-foot' }, go));
    } catch (e) { console.warn(e); toast('这个文件不是小屋文件，或者坏了', 4000); }
  }

  /* ---------- 3. colours and furniture ---------- */
  let tab = '家具';
  function make() {
    const body = h('div', { class: 'su-body' }), names = state.room ? ['家具', '颜色'] : ['大小', '颜色', '家具'];
    if (!state.room) tab = '大小'; else tab = '家具';
    const bar = h('div', { class: 'gate-tabs su-tabs', role: 'tablist' }), go = mainBtn('搭好了，住进去', () => save(go, shown));
    const change = (fresh) => { const before = new Set(shown.full), full = draw(fresh).filter((id) => !before.has(id)); if (full.length) toast(`${full.map((id) => pieceById(id).name).join('、')}放不下了，房间大一点就能放`, 4000); paint(); };
    const chip = (name, on, fn, does) => h('button', { type: 'button', class: 'su-chip' + (on ? ' on' : ''), 'aria-pressed': String(on), onclick: fn }, name, does ? h('small', {}, does) : null);
    function toggle(id) {
      const p = pieceById(id), w = state.wanted;
      if (w.has(id)) { w.delete(id); for (const q of PIECES) if (q.upon === id) w.delete(q.id); }
      else { w.add(id); if (p.upon && !state.room?.covers[p.upon]) w.add(p.upon); }
      change();
      if (w.has(id) && shown.full.includes(id)) { w.delete(id); toast(`${p.name}放不下，收起一两件或者把房间变大`, 4000); change(); }
    }
    const pieces = (list) => h('div', { class: 'su-chips' }, list.map((p) => chip(p.name, state.wanted.has(p.id) && !shown.full.includes(p.id), () => toggle(p.id), p.does)));
    const swatch = (value, now, name, fn) => h('button', { type: 'button', class: `su-swatch${same(value, now) ? ' on' : ''} ${value.kind || ''}`, style: { '--c': value.color || value }, 'aria-label': name, 'aria-pressed': String(same(value, now)), onclick: fn });
    const own = (now, fn) => h('label', { class: 'su-swatch su-own', style: { '--c': now }, title: '自己挑' }, h('input', { type: 'color', value: now, 'aria-label': '自己挑颜色', onchange: (e) => fn(e.target.value) }), '＋');
    const look = (more) => { Object.assign(state.look, more); shown = plan(); view.look(state.look); paint(); };
    function slider(key, name) {
      const out = h('output', {}, `${state.size[key].toFixed(1)} 米`);
      return h('label', { class: 'su-range' }, h('span', {}, name, out), h('input', { type: 'range', min: key === 'h' ? 2.2 : 2.4, max: key === 'h' ? 3.4 : 6, step: 0.1, value: state.size[key], oninput: (e) => { state.size[key] = +e.target.value; out.textContent = `${state.size[key].toFixed(1)} 米`; draw(); }, onchange: () => change() }));
    }
    const BODY = {
      大小: () => [h('div', { class: 'su-chips su-three' }, [['small', '小'], ['medium', '中'], ['large', '大']].map(([id, n]) => chip(n, same(state.size, SIZES[id]), () => { state.size = { ...SIZES[id] }; change(); }))),
        slider('w', '宽'), slider('l', '长'), slider('h', '高')],
      颜色: () => [h('h3', {}, '墙'), h('div', { class: 'su-swatches' }, WALLS.map((c, i) => swatch(c, state.look.wall, `墙的颜色 ${i + 1}`, () => look({ wall: c }))), own(state.look.wall, (c) => look({ wall: c }))),
        h('h3', {}, '地板'), h('div', { class: 'su-swatches' }, FLOORS.map((f, i) => swatch(f, state.look.floor, `地板 ${i + 1}`, () => look({ floor: f }))), own(state.look.floor.color || state.look.floor, (c) => look({ floor: state.look.floor.kind ? { ...state.look.floor, color: c } : c })))],
      家具: () => [
        state.room ? [h('h3', {}, '照片里的'), h('p', { class: 'su-hint' }, '认错的点一下收起来。'), h('div', { class: 'su-chips' }, state.room.items.map((it) => chip(it.name, !state.away.has(it.id), () => { const on = state.away.has(it.id); if (on) state.away.delete(it.id); else state.away.add(it.id); change(); })))] : null,
        h('h3', {}, '能往里放东西的'), h('p', { class: 'su-hint' }, '以后点开它，就能放照片和文字。'), pieces(PIECES.filter((p) => p.does && !state.room?.covers[p.id])),
        state.room ? null : [h('h3', {}, '其他家具'), pieces(PIECES.filter((p) => !p.does))],
        h('p', { class: 'su-hint' }, '摆在哪、换款式、加窗户，住进去以后点「编辑房间」。')],
    };
    function paint() {
      const top = body.scrollTop;
      bar.replaceChildren(...names.map((n) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(n === tab), class: n === tab ? 'on' : '', onclick: () => { tab = n; paint(); body.scrollTop = 0; } }, n)));
      bar.style.gridTemplateColumns = `repeat(${names.length}, 1fr)`;
      body.replaceChildren(...BODY[tab]().flat(3).filter(Boolean));
      body.scrollTop = top;
    }
    paint();
    screen('su--make', h('div', { class: 'su-head' }, back(() => { if (!state.room || confirm('回去的话，这次生成的房间就没有了。确定吗？')) start(); }), h('h2', {}, state.room ? '看看像不像' : '搭你的小屋')), bar, body, h('div', { class: 'su-foot' }, go));
  }

  /* ---------- 4. move in ---------- */
  async function save(btn, { house, room }) {
    btn.disabled = true; btn.textContent = '正在搬进去……';
    try {
      content.setOwner(true);
      const { size, items, added, openings, ...rest } = (await content.loadRoom()) || {}; // the garden and what I made clickable stay as they are
      await content.saveRoom({ ...rest, ...room });
      await content.saveHouse(house);
      sessionStorage.setItem('cm-new', '1');
      location.href = 'index.html';
    } catch (e) { console.warn(e); toast('没存上，网络可能不好。再点一次试试', 5000); btn.disabled = false; btn.textContent = '再试一次'; }
  }

  draw(true); start();
  window.__setup = { state, view, plan, make, layoutOf: () => shown }; // for checks
}

/* ---------------- the picture behind it ---------------- */
function createView() {
  const host = document.getElementById('scene'), renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  host.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1, 0.1, 140), controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, minDistance: 3, maxDistance: 26, minPolarAngle: 0.25, maxPolarAngle: 1.32, enablePan: false });
  scene.add(new THREE.HemisphereLight('#fff6e6', '#7d6a58', 1.9));
  const sun = new THREE.DirectionalLight('#fff0d8', 2.3);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 44 });
  scene.add(sun, sun.target);
  let world = null, base = null, making = false, seen = null;

  // The house is built once; what is chosen after that only moves, hides and recolours what is there.
  function show({ house, room }, fresh) {
    if (fresh || !world) {
      if (world) { scene.remove(world.root); world.root.traverse((o) => { if (o.userData.baked || o.userData.floor) o.geometry.dispose(); }); }
      world = buildWorld(scene, { house }); base = house;
      bakeStatic(world.root); world.room.bake(); world.garden.bake();
      for (const w of world.walls) { bakeStatic(w.full); bakeStatic(w.stub); }
      for (const c of world.cats) c.visible = false;
      world.setLayout(room);
    } else world.setLayout({ size: house.size, items: { ...posesIn(house), ...merge(house, room) }, openings: openingsIn(house) });
    world.setFront(house.front);
    aim();
  }
  const merge = (house, room) => { const p = posesIn(house); return Object.fromEntries(Object.entries(room.items || {}).map(([id, o]) => [id, { ...p[id], ...o }])); };
  function posesIn(house) {
    const out = {};
    for (const i of house.items) out[i.id] = { x: i.at[0], y: i.at[1], z: i.at[2], r: i.r || 0 };
    for (const [id, k] of Object.entries(house.keep || {})) out[id] = { x: k.at[0], y: k.at[1], z: k.at[2], r: k.r || 0 };
    return out;
  }
  const openingsIn = (house) => Object.entries(house.walls).flatMap(([wall, list]) => list.map((o) => ({ id: o.id, wall, kind: o.kind, u: (o.u0 + o.u1) / 2, w: o.u1 - o.u0, sill: o.sill, h: o.head - o.sill, style: o.style, curtain: !!o.curtain })));

  // The room fills the part of the screen the card leaves free.
  function aim(force = false) {
    const s = world.room.size, W = host.clientWidth, H = host.clientHeight, phone = W < 760;
    if (!W || !H) return;
    const freeW = phone ? W : W - (making ? 400 : W < 1000 ? 0 : 600), freeH = phone ? H * 0.46 : H; // as in setup.css
    camera.aspect = W / H; camera.setViewOffset(W, H, (W - freeW) / 2, (H - freeH) / 2, W, H); camera.updateProjectionMatrix();
    const key = JSON.stringify([s, making, phone, W, H]);
    if (key === seen && !force) return;
    seen = key;
    const target = new THREE.Vector3(s.w / 2, s.h * 0.32, (s.l + (s.d || 0)) / 2), half = Math.tan((camera.fov / 2) * (Math.PI / 180));
    const span = Math.hypot(s.w, s.l + (s.d || 0)), dist = Math.max((span * 0.56) / (half * (freeW / H)), (span * 0.36 + s.h * 0.42) / (half * (freeH / H))) + 0.6;
    const dir = making ? new THREE.Vector3(6.6, 8.2, 7.4).normalize() : new THREE.Vector3(5, 5.6, 6.4).normalize();
    controls.maxDistance = Math.max(26, dist * 1.5);
    controls.target.copy(target); camera.position.copy(target).addScaledVector(dir, dist);
    sun.position.set(target.x + 3, 11, target.z + 6); sun.target.position.copy(target);
  }
  const resize = () => { const W = host.clientWidth, H = host.clientHeight; if (!W || !H) return; renderer.setSize(W, H, false); if (world) aim(); };
  new ResizeObserver(resize).observe(host);
  resize();
  (function frame(now) {
    requestAnimationFrame(frame);
    if (!world || document.hidden) return;
    controls.autoRotate = !making && !matchMedia('(prefers-reduced-motion: reduce)').matches; controls.autoRotateSpeed = 0.5;
    controls.update(); cutWalls(world.walls, camera);
    for (const f of world.anim) f((now || 0) / 1000);
    renderer.render(scene, camera);
  })();
  return { show, look: (l) => world.setLook(l), fit: (on) => { making = on; aim(); }, get world() { return world; }, get base() { return base; }, camera };
}
