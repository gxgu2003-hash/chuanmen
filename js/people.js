// The little people in a place: mine when I visit, everybody else who is here now (live.js), and the owner once they start to walk.
// Tap the floor to walk there, stairs and lofts included (walk.js); tap a chair, a sofa or a bed to sit or lie down (seats.js). 第一视角: look out of my own eyes, W A S D or the arrow keys to walk, drag to look around.
// Below on the left: who is here, and the talk in the room.
import * as THREE from 'three';
import * as content from './content.js';
import { createAvatar } from './avatar.js';
import { floorPlan } from './walk.js';
import { goLive } from './live.js';
import { createHere } from './here.js';
import { createVoice } from './voice.js';
import { seatOf, restOn, besideOf } from './seats.js';
import { isUse, onGround } from './use.js';
import { crosses } from './inner.js';
import { h, toast } from './dom.js';
import { isAct, buildAct, buildHeld, buildEat, dropHands } from './hands.js';
import { cleanGift } from './gift.js';
import { buildStall, dropStall, cleanStall } from './stalls.js';

const EYE = 1.12;

// avatar: the owner's own little person, who follows the clock until they walk (main.js: placeMe) · flat(): is this page free for walking now?
// at: where one is (main.js: peopleHere): { world, room, garden: may one walk there, place, shut, cap: the channel (live.js), secret: a private room, nobody is told where I am in it ·
// and when several rooms share a channel: out, in, turn: a place here ↔ as the channel tells it, knows(room), sees(room) } · nameOf(room) · flyTo, controls: the usual camera · settle(): put the owner's little person back where the clock says · named(u): somebody's name was tapped
export function createPeople({ scene, camera, canvas, controls, at, nameOf, avatar, look, flyTo, settle, paused, shoot = null, stars = null, gifted = () => {}, ordered = () => {}, passed = () => {}, tapped = () => {}, named = null, pets = () => {}, left = () => {}, hush = () => false }) { // hush(key's user): not heard here (plaza.js)
  const layer = h('div', { class: 'pp-layer', 'aria-hidden': 'true' }), folk = new Map(); // key → person
  document.body.append(layer);
  const PACE = at.pace || 1.15; // the plaza is big, there one walks faster
  let { world } = at, carried = null, plan = null, eyes = null, sentAt = 0, sentAs = '', keys = new Set();
  const floor = () => (plan ||= floorPlan({
    rooms: [{ room: world.room, bounds: world.room.plan.bounds(world.room.size), y: () => 0 }, ...(at.garden ? [{ room: world.garden, bounds: world.garden.plan.bounds(world.garden.size), y: world.garden.plan.ground }] : [])],
    walls: world.walls, hole: (x, z) => world.blocked([x, z], [x, z]),
  }));

  function add(p) {
    const own = p.owner, a = own ? avatar : createAvatar(p.look, { bake: true });
    const who = { key: p.key, u: p.u || '', me: p.me, owner: own, inside: p.inside, look: JSON.stringify(p.look || null), avatar: a, pos: null, r: 0, path: [], leg: null, end: null, rest: null, down: false, pace: PACE, // rest: where they sit or lie when they get there; down: they do
      label: h('span', { class: 'pp-name' + (named ? ' can' : ''), onclick: named && (() => named(who.u)) }), bubble: h('div', { class: 'pp-say', hidden: true }), until: 0 };
    who.label.textContent = p.name;
    layer.append(who.label, who.bubble);
    if (!own) { a.group.visible = false; scene.add(a.group); }
    folk.set(p.key, who);
    return who;
  }
  function drop(who) {
    who.label.remove(); who.bubble.remove(); folk.delete(who.key); left(who.key); who.avatar.setHands?.(null); dropHands(who.hands); setStall(who, null);
    if (!who.owner) { who.avatar.group.removeFromParent(); } else if (who.pos && ![...folk.values()].some((p) => p.owner && p.pos)) settle();
  }
  const door = (from = null) => { // where one comes in; from: the door nearest to that place
    const all = []; for (const w of world.room.outer()) for (const o of w.openings || []) if (o.kind === 'door') { const u = (o.u0 + o.u1) / 2; all.push([w.a[0] + w.dir[0] * u - w.n.x * 0.55, w.a[1] + w.dir[1] * u - w.n.z * 0.55]); }
    if (from) all.sort((a, b) => Math.hypot(a[0] - from[0], a[1] - from[1]) - Math.hypot(b[0] - from[0], b[1] - from[1]));
    if (all.length) return all[0]; const p = world.room.plan.put; return [p[0], p[2]];
  };
  function begin(who) { // my first step: from where my little person sits, or from the door
    if (who.pos) return who.pos;
    const g = avatar.group.position, at = who.owner && avatar.group.visible ? [g.x, g.z, g.y] : door(), q = floor().around(at[0], at[1], who.owner ? 0.4 : world.room.plan.wide || 0.9, at[2]) || at;
    who.pos = new THREE.Vector3(q[0], floor().height(...q), q[1]);
    who.r = who.owner && avatar.group.visible ? avatar.group.rotation.y : Math.atan2(world.room.plan.put[0] - q[0], world.room.plan.put[2] - q[1]);
    return who.pos;
  }
  const mine = () => folk.get(line.me.key);
  // Places and turns as the channel tells them, and back
  const told = (m, f, turn) => (f ? { ...m, at: m.at && f(m.at), r: m.r == null ? m.r : m.r + turn, ...(m.path ? { path: m.path.map(f) } : {}), ...(m.rest ? { rest: { ...m.rest, at: f(m.rest.at), r: m.rest.r + turn } } : {}) } : m);
  const tell = (more = {}) => {
    const m = mine(); if (!m?.inside || !m.pos) return;
    if (at.secret) return line.move({ room: '-' });
    line.move({ ...told({ at: [m.pos.x, m.pos.z, m.pos.y], r: m.r, ...(m.rest ? { rest: m.rest } : {}), ...more }, at.out, at.turn), ...(at.out ? { room: at.room } : {}) });
  };
  const roomFor = (who) => (who.me ? at.room : who.room || at.place), nearby = (who) => !at.out || roomFor(who) === at.room, away = (who) => !!at.out && (roomFor(who) === '-' || !at.knows(roomFor(who)) || !at.sees(roomFor(who)));
  let list0 = [];
  const paintList = () => here.people(list0.map((p) => { const who = folk.get(p.key), r = who && at.out && !p.me && who.pos && roomFor(who); return r && r !== '-' && r !== at.room && at.knows(r) ? { ...p, where: nameOf(r) } : p; }), list0.find((p) => p.me));

  const here = createHere({ cap: at.cap, shut: at.shut, say: (text, photo) => line.say(text, photo), eyes: () => (eyes ? leave() : enter()), shoot, stars, mic: at.common ? () => voice.speak() : null, hear: () => voice.hear() });
  const voice = at.common ? createVoice({ send: (p) => line.voice(p), people: () => list0.filter((p) => p.inside).map((p) => ({ key: p.key, name: p.name, me: p.me, pos: folk.get(p.key)?.pos })), hush: (k) => hush(folk.get(k)?.u), draw: (s) => here.voice(s) }) : null; // only in the plaza
  const connect = () => goLive({ place: at.place, shut: at.shut, cap: at.cap, look, common: at.common, hide: at.hide, on: {
    people(list) {
      const before = new Set(folk.keys());
      for (const p of list) {
        let who = folk.get(p.key);
        if (who && !who.owner && who.look !== JSON.stringify(p.look || null)) { who.look = JSON.stringify(p.look || null); who.avatar.setLook(p.look); }
        if (!who) { who = add(p); if (!p.me && p.t > list.find((x) => x.me).t) here.news(p); /* came after me */ }
        const came = p.inside && !who.inside; who.inside = p.inside; before.delete(p.key);
        if (p.me && came && who.pos) setTimeout(tell, 50); // somebody left, now there is room for me
      }
      for (const k of before) { const who = folk.get(k); if (!who.owner) here.gone(who.label.textContent); drop(who); }
      list0 = list; paintList();
    },
    moved(key, m) {
      const who = folk.get(key); if (!who) return;
      const was = who.room; who.room = m.room || null;
      if (!m.at) { who.pos = null; who.path = []; who.rest = null; if (who.owner) settle(); else who.avatar.group.visible = false; return paintList(); }
      const { at: p, r, path, rest } = told(m, at.in, -(at.turn || 0)); go(who, p, r, path, rest); if (was !== who.room) paintList();
    },
    voice: (key, p) => voice?.got(key, p, line.me.key),
    wave: (key) => folk.get(key)?.avatar.wave(),
    hold(key, p) { const who = folk.get(key); if (who && !who.me) hold(who, p); },
    stall(key, s) { const who = folk.get(key); if (who && !who.me) setStall(who, s); },
    order(key, u, text) { const who = folk.get(key); if (who?.inside && !hush(who.u)) { note(who, text); ordered(who.u, u, text); } },
    pets(key, p) { const who = folk.get(key); if (who?.inside && !who.me) pets(key, p); },
    pass(key, u, thing) { const who = folk.get(key); if (who?.inside && !hush(who.u)) { who.avatar.wave(); passed(who, u, thing); } },
    gift(key, u) { const who = folk.get(key); if (who?.inside && !hush(who.u)) { who.avatar.wave(); gifted(who, u); } },
    said(m) {
      if (!m.mine && hush(folk.get(m.key)?.u)) return;
      here.said(m);
      const who = folk.get(m.key); if (!who?.inside) return;
      who.bubble.textContent = m.text; if (m.photo) who.bubble.prepend(h('img', { class: 'pp-photo', src: m.photo, alt: '' })); who.bubble.hidden = false; who.until = performance.now() + (m.photo ? 14000 : 4500) + m.text.length * 90;
      if (!who.me) who.avatar.look(3000);
    },
  } });
  // What they hold, and what their hands are doing: only what can be drawn
  function hold(who, { thing, act }) {
    const eats = act === 'eat', doing = !eats && isAct(act) ? act : '', it = doing ? null : cleanGift({ data: thing })?.thing, as = doing || (eats && it ? 'eat' + JSON.stringify(it) : '') || (it ? JSON.stringify(it) : ''); if ((who.holds || '') === as || !who.avatar.setHands) return;
    const old = who.hands; who.holds = as; who.hands = null; try { who.hands = doing ? buildAct(doing) : it ? (eats ? buildEat : buildHeld)(it) : null; } catch (e) { console.warn('hands', e); } who.avatar.setHands(who.hands); dropHands(old);
  }
  // Their stall goes along with them. as: nothing is built anew for the same one
  function setStall(who, s) {
    const it = s && cleanStall(s), as = it ? it.ny || JSON.stringify(it.model) : ''; if ((who.stallAs || '') !== as) { dropStall(who.stand); who.stand = null; who.stallAs = as; if (it) try { who.stand = buildStall(it); if (who.stand) who.avatar.group.add(who.stand.group); } catch (e) { console.warn('stall', e); } }
    who.stall = who.stand ? it : null; if (who.stall && !who.sign) layer.append(who.sign = h('button', { type: 'button', class: 'pp-sign', 'data-tap': '点一个摊子', onclick: () => tapped(who) })); if (!who.stall) { who.sign?.remove(); who.sign = null; } else who.sign.textContent = it.name || who.label.textContent;
  }
  const note = (who, text) => { who.bubble.textContent = text; who.bubble.hidden = false; who.until = performance.now() + 5000; };
  const level = (who, x, z, y) => (nearby(who) ? floor().height(x, z, y) : y ?? 0); // of another room only what they say themselves is known
  function go(who, at, r, path, rest) {
      if (!who.pos || Math.hypot(who.pos.x - at[0], who.pos.z - at[1]) > 1.6) who.pos = new THREE.Vector3(at[0], level(who, ...at), at[1]);
      if (rest && !path.length && Math.hypot(who.pos.x - rest.at[0], who.pos.z - rest.at[1]) > 1.2) who.pos.set(rest.at[0], rest.at[2] ?? 0, rest.at[1]);
      who.path = path.length ? path : [rest ? rest.at : at]; who.leg = null; who.end = r; who.rest = rest || null; who.down = false;
      who.pace = path.length ? PACE : Math.min(3, Math.max(PACE, Math.hypot(who.pos.x - at[0], who.pos.z - at[1]) / 0.22));
  }
  let line; line = connect();

  /* ---------- walking ---------- */
  function goTo(x, z, y, rest = null) { // rest: to sit or lie down there
    const m = mine(), was = m.pos; begin(m);
    for (const p of folk.values()) { // not into somebody else
      const q = p.me || rest || !p.avatar.group.visible ? null : p.path.length ? p.path.at(-1) : [p.avatar.group.position.x, p.avatar.group.position.z, p.avatar.group.position.y];
      if (q && Math.abs((q[2] ?? 0) - (y ?? 0)) < 0.6 && Math.hypot(q[0] - x, q[1] - z) < 0.5) { const a = Math.atan2(m.pos.x - q[0], m.pos.z - q[1]); x = q[0] + Math.sin(a) * 0.55; z = q[1] + Math.cos(a) * 0.55; }
    }
    const path = floor().way([m.pos.x, m.pos.z, m.pos.y], [x, z, y]), last = path.at(-1) || [m.pos.x, m.pos.z, m.pos.y];
    if (rest && Math.hypot(last[0] - x, last[1] - z, ((last[2] ?? 0) - (y ?? 0)) * 0.8) > 1.5) return void toast('走不过去，那边被挡住了'); // not through a wall, not up to another floor
    if (!path.length && !rest) { if (!was) tell(); return; }
    Object.assign(m, { path, leg: null, end: null, pace: PACE, rest, down: false });
    if (!path.length) return tell({ r: rest.r });
    const n = path.length, a = n > 1 ? path[n - 2] : [m.pos.x, m.pos.z];
    tell({ path, r: Math.atan2(path[n - 1][0] - a[0], path[n - 1][1] - a[1]) });
  }
  function stepOne(who, dt, t) {
    if (!who.pos) return;
    let left = who.pace * dt, moving = false;
    if (who.path.length && who.down) who.down = false;
    while (who.path.length && left > 0) {
      const [x, z, y] = who.path[0]; if (!who.leg) who.leg = [who.pos.x, who.pos.z, who.pos.y, Math.hypot(x - who.pos.x, z - who.pos.z)];
      const dx = x - who.pos.x, dz = z - who.pos.z, d = Math.hypot(dx, dz);
      if (d > 0.01 && !(who.me && eyes)) { const want = Math.atan2(dx, dz); who.r += Math.atan2(Math.sin(want - who.r), Math.cos(want - who.r)) * Math.min(1, dt * 10); }
      const k = d <= left ? 1 : left / d; who.pos.x += dx * k; who.pos.z += dz * k; left -= d; moving = true;
      if (y != null) { const [, , y0, len] = who.leg, u = len > 0.01 ? Math.min(1, Math.hypot(x - who.pos.x, z - who.pos.z) / len) : 0; who.high = y + (y0 - y) * u; } else who.high = null; // about how high one is by now: which of the levels here is meant
      if (k === 1) { who.path.shift(); who.leg = null; }
    }
    if (who.rest && !who.path.length) return settleDown(who, dt, t);
    if (!who.path.length && who.end != null) { who.r += Math.atan2(Math.sin(who.end - who.r), Math.cos(who.end - who.r)) * Math.min(1, dt * 8); }
    { const guess = who.high ?? who.pos.y, h = level(who, who.pos.x, who.pos.z, guess); who.pos.y += ((Math.abs(h - guess) < 0.5 ? h : guess) - who.pos.y) * Math.min(1, dt * 12); if (!moving) who.high = null; }
    show(who, moving || (who.me && eyes?.walking) ? 'walk' : who.stand ? 'rest' : 'stand', t);
  }
  function settleDown(who, dt, t) { // the last bit, onto the chair or the bed
    const [x, z, y = 0] = who.rest.at, k = Math.min(1, dt * 7);
    if (!who.down) { who.down = true; if (who.me) tell(); }
    who.pos.x += (x - who.pos.x) * k; who.pos.z += (z - who.pos.z) * k; who.pos.y += (y - who.pos.y) * k;
    if (!(who.me && eyes)) who.r += Math.atan2(Math.sin(who.rest.r - who.r), Math.cos(who.rest.r - who.r)) * k;
    show(who, who.rest.pose === 'sit' ? 'rest' : who.rest.pose, t);
  }
  function show(who, pose, t) {
    const g = who.avatar.group;
    g.position.copy(who.pos); g.rotation.y = who.r; g.visible = who.inside && !away(who) && !(who.me && eyes) && !(eyes && g.position.distanceTo(mine().pos) < 0.42);
    if (who.stand) who.stand.group.visible = !who.rest; // on a bench one has left it aside
    if (who.avatar.pose !== pose) who.avatar.setPose(pose);
    if (g.visible && !who.owner) who.avatar.update(t, camera);
  }
  const spot = new THREE.Vector3();
  function tag(who, now) {
    const seen = who.avatar.group.visible && who.inside && !paused();
    let ok = seen;
    if (seen) { who.avatar.headPos(spot); if (spot.distanceTo(camera.position) < 0.5) ok = false; spot.project(camera); ok &&= spot.z < 1 && Math.abs(spot.x) < 1.05 && Math.abs(spot.y) < 1.05; }
    const at = ok ? `translate(${((spot.x + 1) / 2) * innerWidth}px, ${((1 - spot.y) / 2) * innerHeight}px)` : '';
    if (now > who.until) who.bubble.hidden = true;
    who.label.style.display = ok && !who.me && who.bubble.hidden ? '' : 'none'; who.bubble.style.display = ok ? '' : 'none';
    who.label.style.transform = who.bubble.style.transform = at + ' translate(-50%, -100%)';
  }

  function signAt(who) { // the name of a stall, over its roof
    if (!who.sign) return; const g = who.avatar.group; let ok = g.visible && who.stand.group.visible && !paused();
    if (ok) { spot.set(0, who.stand.top, who.stand.front); g.localToWorld(spot); spot.project(camera); ok = spot.z < 1 && Math.abs(spot.x) < 1.05 && Math.abs(spot.y) < 1.05; }
    who.sign.style.display = ok ? '' : 'none'; if (ok) who.sign.style.transform = `translate(${((spot.x + 1) / 2) * innerWidth}px, ${((1 - spot.y) / 2) * innerHeight}px) translate(-50%, -100%)`;
  }

  /* ---------- out of my own eyes ---------- */
  function enter() {
    if (eyes || paused()) return;
    const m = mine(); begin(m); m.path = []; m.leg = null;
    const back = { target: controls.target.clone(), pos: camera.position.clone(), fov: camera.fov };
    eyes = { yaw: m.r, pitch: -0.08, back, drag: null, walking: false };
    keys.clear(); document.body.classList.add('own-eyes'); here.eyes(true); tell();
    toast(matchMedia('(hover: none)').matches ? '点地面走过去，拖动画面四处看' : '按 W A S D 或方向键走，拖动画面四处看，点地面也能走过去', 5000);
  }
  function leave(fly = true) {
    if (!eyes) return;
    const { back } = eyes; eyes = null; keys.clear(); document.body.classList.remove('own-eyes'); here.eyes(false);
    camera.fov = back.fov; camera.updateProjectionMatrix(); camera.rotation.order = 'XYZ';
    camera.position.copy(back.pos); controls.target.copy(back.target); controls.enabled = true;
    if (fly) { const m = mine().pos, dir = back.pos.clone().sub(back.target); camera.position.copy(m).addScaledVector(dir.clone().normalize(), 2).setY(m.y + 1.8); controls.target.copy(m); flyTo(back.target, back.pos, 700); }
    tell();
  }
  const MOVES = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
  const typing = (e) => e.target.closest?.('input, textarea, select, [contenteditable]');
  addEventListener('keydown', (e) => {
    if (!eyes || typing(e) || paused() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') return leave();
    if (MOVES[e.code]) { keys.add(e.code); e.preventDefault(); }
  });
  addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointerdown', (e) => { if (eyes && e.isPrimary) { eyes.drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); } });
  canvas.addEventListener('pointermove', (e) => {
    if (!eyes?.drag || !e.isPrimary) return;
    const k = 0.0042; eyes.yaw += (e.clientX - eyes.drag[0]) * k; eyes.pitch = Math.max(-1.2, Math.min(1.1, eyes.pitch + (e.clientY - eyes.drag[1]) * k)); eyes.drag = [e.clientX, e.clientY];
  });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { if (eyes) eyes.drag = null; });
  function lookAround(dt) {
    const m = mine(); let [a, b] = [...keys].reduce((s, c) => [s[0] + MOVES[c][0], s[1] + MOVES[c][1]], [0, 0]);
    controls.enabled = false;
    eyes.walking = !!(a || b);
    if (eyes.walking) {
      if (m.rest) { const q = floor().around(m.pos.x, m.pos.z, 0.6, m.pos.y); if (q) m.pos.set(q[0], q[2], q[1]); m.rest = null; m.down = false; } // stand up
      m.path = []; m.leg = null; m.end = null;
      const n = Math.hypot(a, b), s = Math.sin(eyes.yaw), c = Math.cos(eyes.yaw), v = Math.max(1.7, PACE) * dt, dx = ((s * b - c * a) / n) * v, dz = ((c * b + s * a) / n) * v, f = floor();
      const go = (ax, az) => { const h = f.step(m.pos.x + ax, m.pos.z + az, m.pos.y); if (h === null) return false; m.pos.x += ax; m.pos.z += az; m.high = h; return true; };
      const far = 0.3 / Math.hypot(dx, dz); if (!go(dx, dz) && !(m.pos.y > 0.6 && go(dx * far, dz * far)) && !go(dx, 0)) go(0, dz); // over the gap between stairs and loft; along the wall
    }
    m.r = eyes.yaw;
    const now = performance.now(), as = `${m.pos.x.toFixed(1)} ${m.pos.z.toFixed(1)} ${m.r.toFixed(1)}`;
    if (!m.path.length && as !== sentAs && now - sentAt > 220) { sentAt = now; sentAs = as; tell(); }
    const fov = innerWidth < innerHeight ? 76 : 62; if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.position.set(m.pos.x, m.pos.y + (m.down ? (m.rest.pose === 'sleep' ? 0.4 : isUse(m.rest.pose) && !onGround(m.rest.pose) ? EYE : 0.9) : EYE), m.pos.z); camera.rotation.set(eyes.pitch, eyes.yaw + Math.PI, 0, 'YXZ');
  }

  setTimeout(() => { const m = mine(); if (m && !m.owner && content.isMember()) { begin(m); tell(); m.avatar.wave(); } }, 900); // a visitor comes in by the door
  // Another room is on show (main.js: enter), or the rooms stand differently. left: toAll() of before. Everybody stays where they are in the scene; I come in by the door nearest to where I was.
  const toAll = () => (at.out ? new Map([...folk].filter(([, p]) => p.pos).map(([k, p]) => [k, told({ at: [p.pos.x, p.pos.z, p.pos.y], r: p.r, path: p.path, end: p.end, rest: p.rest }, at.out, at.turn)])) : null);
  function moveOver(next, left = toAll()) {
    const same = next.place === at.place && next.shut === at.shut && next.cap === at.cap, moved = next.room !== at.room, m0 = mine(), walked = !!m0?.pos, stay = !moved && m0?.pos && { pos: m0.pos, r: m0.r }, old = left?.get(line.me.key);
    if (eyes) leave(false);
    if (!same) { line.stop(); for (const who of [...folk.values()]) drop(who); }
    at = next; ({ world } = at); plan = null; keys.clear();
    if (!same) { here.set(at); line = connect(); if (carried) { const m = mine(); if (m) hold(m, { thing: carried }); line.hold({ thing: carried }); } } else for (const who of folk.values()) {
      const s = left?.get(who.key); if (who.me || !s || !who.pos) continue;
      const t = told(s, at.in, -(at.turn || 0)); who.pos.set(t.at[0], t.at[2], t.at[1]); who.r = t.r; who.path = t.path; who.leg = null; who.end = null; if (t.rest) who.rest = t.rest;
    }
    const m = mine(); if (!m) return;
    if (stay && !same) Object.assign(m, stay);
    if (moved && (walked || (content.isMember() && !m.owner))) {
      const p = old && at.in ? at.in(old.at) : null, d = door(p), q = floor().around(d[0], d[1], 0.45) || d;
      Object.assign(m, { path: [], leg: null, end: null, rest: null, down: false, on: null, high: null, pos: new THREE.Vector3(q[0], floor().height(...q), q[1]), r: Math.atan2(world.room.plan.put[0] - q[0], world.room.plan.put[2] - q[1]) });
    }
    if (m.pos) setTimeout(tell, 60); paintList();
  }
  return {
    enter: moveOver, toAll,
    // hit: what the tap met. The floor: walk there.
    tap(hit) {
      if (!hit?.face || hit.face.normal.clone().transformDirection(hit.object.matrixWorld).y < 0.7) return false;
      const { x, y, z } = hit.point; if (Math.abs(y - floor().height(x, z, y)) > 0.16) return false;
      goTo(x, z, y); return true;
    },
    // What one can do on this piece: null, or { lie: also lie down, here: I am on it already }
    seat(it) {
      const m = mine(), s = m && (m.inside || m.owner) && seatOf(it); if (!s) return null;
      return { lie: s.lie, here: m.down && m.on === it.id };
    },
    // 使用: what the owner said one does with it (use.js). → { use, here: I am at it already } | null
    use(it) { const m = mine(); return m && (m.inside || m.owner) && it.use ? { use: it.use, here: m.down && m.on === it.id && isUse(m.rest?.pose) } : null; },
    useIt(it, point) {
      const m = mine(); begin(m); const f = floor(), from = [m.pos.x, m.pos.z, m.pos.y];
      const to = besideOf(it, it.use, point, m.pos, (x, z, y, heart) => {
        const h = f.step(x, z, y); if (h === null || world.walls.some((w) => w.a && w.dir && crosses(w, [x, z], heart))) return null;
        if ([...folk.values()].some((p) => !p.me && p.rest && p.inside && Math.hypot(p.rest.at[0] - x, p.rest.at[1] - z) < 0.36)) return null;
        const end = f.way(from, [x, z, h]).at(-1) || from; return Math.hypot(end[0] - x, end[1] - z) < 0.2 && Math.abs((end[2] ?? 0) - h) < 0.5 ? h : null;
      });
      if (!to) return toast('走不过去，那边被挡住了');
      m.on = it.id; goTo(...to.at, { ...to, pose: it.use });
    },
    rest(it, pose, point) {
      const m = mine(); begin(m); const to = restOn(it, pose, point, m.pos, (x, z) => floor().open(x, z, m.pos.y));
      if ([...folk.values()].some((p) => !p.me && p.rest && p.inside && Math.hypot(p.rest.at[0] - to.at[0], p.rest.at[1] - to.at[1]) < 0.36)) return toast('这里已经有人了，换个位置点');
      m.on = it.id; goTo(to.at[0], to.at[1], to.at[2], { ...to, pose });
    },
    up() { const m = mine(), q = m?.pos && floor().around(m.pos.x, m.pos.z, 0.8, m.pos.y); if (q) goTo(...q); },
    step(dt, t, now) { if (eyes && mine()) lookAround(dt); for (const who of folk.values()) stepOne(who, dt, t); for (const who of folk.values()) { tag(who, now); signAt(who); } },
    holds: () => [...folk.values()].some((p) => p.owner && p.pos), // the owner walks: the clock does not move their little person
    seeing: () => !!eyes, leave, moving: () => !!eyes?.walking || [...folk.values()].some((p) => p.path.length && p.avatar.group.visible), // somebody one sees walks
    changed() { plan = null; }, // the room was arranged anew
    where: () => mine()?.pos || null, voice, again: () => line.again?.(),
    here: () => list0.map((p) => ({ u: p.me ? content.account().me?.id : p.u, name: p.name, me: p.me, inside: p.inside, pos: folk.get(p.key)?.pos || null })),
    touched(ray) { // the little person a tap met: { u, name, me, distance }
      let best = null;
      for (const p of folk.values()) { const hit = p.avatar.group.visible && p.pos && ray.intersectObject(p.avatar.group, true)[0]; if (hit && (!best || hit.distance < best.distance)) best = { u: p.me ? content.account().me?.id : p.u, name: p.label.textContent, me: p.me, distance: hit.distance }; }
      return best;
    },
    stall(s) { const m = mine(); if (!m) return; begin(m); setStall(m, s); if (!line.stall(s)) toast('这个摊子太复杂了，别人看不到。换一个', 5000); tell(); },
    stallOf: (u) => [...folk.values()].find((p) => p.stall && (p.me ? content.account().me?.id : p.u) === u)?.stall || null,
    pets: (p) => line.pets(p), key: () => line.me.key, userOf: (k) => folk.get(k)?.u || '', resting: () => { const m = mine(); return m?.rest ? { on: m.on, pose: m.rest.pose } : null; },
    taken: (ny) => [...folk.values()].some((p) => p.stall?.ny === ny), // somebody looks after this stall of the street
    sit(x, z, r) { const m = mine(); begin(m); Object.assign(m, { path: [], leg: null, rest: null, down: false, high: null, end: r, r }); m.pos.set(x, floor().height(x, z, 0), z); tell({ r }); },
    face() { const m = mine(); if (m?.pos && !m.path.length) { m.end = m.r = Math.atan2(camera.position.x - m.pos.x, camera.position.z - m.pos.z); tell(); } },
    turn() { const m = mine(); if (m?.pos && !m.path.length) { m.end = (m.end ?? m.r) + Math.PI / 4; tell({ r: m.end }); } },
    order(u, text) { const m = mine(); if (m) note(m, text); line.order(u, text); },
    pass(u, thing) { const m = mine(); if (!line.pass(u, thing)) return false; if (m) { m.avatar.wave(); passed(m, u, null); } return true; },
    hold(thing, act) { carried = thing || null; const m = mine(); if (m) hold(m, { thing, act }); line.hold({ thing, act }); },
    gave(u) { const m = mine(); if (m) { m.avatar.wave(); gifted(m, u); } line.gift(u); }, note,
    look: (l) => line.look(l), wave: () => line.wave(),
    get state() { return { me: line.me.key, folk: [...folk.values()].map((p) => ({ key: p.key, me: p.me, owner: p.owner, inside: p.inside, name: p.label.textContent, pos: p.pos?.toArray().map((v) => +v.toFixed(2)) || null, r: +p.r.toFixed(2), shown: p.avatar.group.visible, room: at.out ? roomFor(p) : null, walking: p.path.length > 0, pose: p.avatar.pose })), eyes: !!eyes }; },
    goTo, floor, door, guests: () => [...folk.values()].filter((p) => !p.owner && p.inside).length,
  };
}
