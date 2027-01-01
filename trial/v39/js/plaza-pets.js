// 带宠物出来: members take their pets along to the plaza. There they play with each other on their own, or follow their owner. Each pet is led by its owner's
// browser, which tells the others only where it goes and what it does there (live.js: pets); every browser walks it there itself. Nothing of it is kept.
import * as THREE from 'three';
import * as content from './content.js';
import { h, toast } from './dom.js';
import { T } from './i18n.js';
import { PETS, buildPet, cleanPets } from './pets.js';
import { canvasTex } from './kit.js';
import { pictures } from './gift.js';

export const MAX_OUT = 3;
const ACT = ['stand', 'sit', 'lie', 'roll', 'sniff', 'play', 'run'], own = (s, tag = 'span') => { const e = document.createElement(tag); e.textContent = s; return e; };
const called = (p) => p.name || T(PETS[p.kind]?.name || '小家伙'), some = (l) => l[Math.floor(Math.random() * l.length)], num = (v) => Number.isFinite(v) && Math.abs(v) < 40;
// What is told to the others about a pet, and what is believed of theirs
const plain = (p) => ({ id: String(p.id || '').slice(0, 40), name: String(p.name || '').slice(0, 24), kind: p.kind, ...(p.kind === 'own' ? { animal: String(p.animal || '').slice(0, 20), model: { mats: (p.model?.mats || []).slice(0, 40), parts: (p.model?.parts || []).slice(0, 80) } } : { style: String(p.style || '') }), ...(Number.isFinite(p.scale) ? { scale: p.scale } : {}) });
// folk: people.js · cards: plaza-cards.js · name(u)
export function createPets({ scene, me, folk, cards, name }) {
  const KEEP = 'xw-pets:' + me, all = new Map(), row = h('div', { class: 'ph', hidden: true }), hearts = []; // all: 'who:i' → a pet that is out; who: '' mine, otherwise the key of its owner
  document.querySelector('.hr').insertBefore(row, document.querySelector('.hr-row'));
  let follow = true, list = [], read = null, dirty = false, sent = 0;
  const heart = canvasTex(64, 64, (g) => { g.clearRect(0, 0, 64, 64); g.fillStyle = '#ff6f8f'; g.font = '52px serif'; g.textAlign = 'center'; g.fillText('♥', 32, 50); });
  const love = (p, n = 3) => { for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: heart, transparent: true, depthWrite: false })); s.scale.setScalar(0.17); s.position.copy(p.g.position).add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.45 + i * 0.1, (Math.random() - 0.5) * 0.3)); scene.add(s); hearts.push({ s, t: 0 }); } };

  /* ---------- who is out ---------- */
  function clear(who) { for (const [k, p] of all) if (p.who === who) { p.g.removeFromParent(); p.g.traverse((o) => { o.geometry?.dispose(); }); all.delete(k); } }
  function out(who, pets) {
    clear(who); cleanPets((Array.isArray(pets) ? pets : []).slice(0, MAX_OUT).map((p) => p && plain(p))).forEach((pet, i) => {
      try { const g = buildPet(pet); g.scale.multiplyScalar(1.3); g.visible = false; scene.add(g); all.set(`${who}:${i}`, { k: `${who}:${i}`, who, i, pet, g, set: false, path: [], act: 'stand', by: null, speed: 1, face: null, wait: 1 + i, then: null, came: true }); } catch (e) { console.warn('pet', e); }
    });
  }
  const mine = () => [...all.values()].filter((p) => p.who === ''), at = (p) => p.g.position;
  let said = null; const heard = new Map(); // said: live.js repeats it to whoever comes later, with m, where they are by then · heard: what others said last
  const tellAll = () => { said = { t: 'out', list: list.map(plain), m: spots() }; folk.pets(said); dirty = true; };
  const spots = () => mine().map((p) => [Math.round((p.x ?? at(p).x) * 100) / 100, Math.round((p.z ?? at(p).z) * 100) / 100, p.act, p.by ? (p.by.startsWith(':') ? folk.key() + p.by : p.by) : '']);
  function bring(pets, quiet = false) {
    list = pets.slice(0, MAX_OUT); while (list.length && JSON.stringify(list.map(plain)).length > 85000) { list.pop(); toast('有一只太复杂了，没带出来', 4500); }
    out('', list); const m = folk.where(); mine().forEach((p, i) => { const q = (m && folk.floor().around(m.x - 0.7 + i * 0.7, m.z + 0.7, 0.5, 0)) || [0, 7]; put(p, q[0], q[1]); });
    keep(); tellAll(); paint(); if (list.length && !quiet) toast(follow ? '它们出来了，跟着你走。点「自己玩」，就去找别的宠物' : '它们出来了，自己去玩了', 4500);
  }
  const keep = () => { try { if (list.length) localStorage.setItem(KEEP, JSON.stringify({ ids: list.map((p) => p.id), follow })); else localStorage.removeItem(KEEP); } catch { /* full */ } };
  const load = () => (read ||= content.plazaThings().then((d) => {
    const met = new Set(), from = [...d.rooms.filter((r) => /^room(:[a-z0-9]{4,16})?$/.test(r.id)).flatMap((r) => r.data?.pets || []), ...d.library.filter((x) => x.cat === 'pet' && !x.gone).map((x) => ({ ...x.piece, id: x.id, name: x.piece?.name || x.name }))];
    return from.filter((p) => p && !p.gone && cleanPets([p]).length && !met.has(p.id) && met.add(p.id));
  }).catch((e) => { read = null; throw e; }));
  async function choose() {
    const body = cards.open('带宠物出来', h('p', { class: 'pz-note' }, '正在打开…')); let pets; try { pets = await load(); } catch (e) { console.warn('pets', e); cards.shut(); return toast('没读出来，再试一次', 4000); }
    if (!body.isConnected) return;
    if (!pets.length) return cards.open('带宠物出来', h('p', {}, '你家还没有宠物。回家点「编辑房间」→「宠物」养一只，选一只现成的，或者拍照照着做。'), h('div', { class: 'pz-do' }, h('a', { class: 'pn-btn pn-btn--main', href: 'index.html' }, '回我的家')));
    const pics = pictures(), on = new Set(list.map((p) => p.id)), grid = h('div', { class: 'gf-things' }), src = new Map(pets.map((p) => { let s = ''; try { s = pics.draw(buildPet(cleanPets([plain(p)])[0])); } catch (e) { console.warn(e); } return [p.id, s]; })); pics.stop();
    if (!on.size) pets.slice(0, pets.length === 1 ? 1 : 0).forEach((p) => on.add(p.id));
    const draw = () => grid.replaceChildren(...pets.map((p) => h('button', { type: 'button', class: 'gf-thing' + (on.has(p.id) ? ' on' : ''), 'aria-pressed': String(on.has(p.id)), 'data-tap': '选一只宠物', onclick: () => { if (on.has(p.id)) on.delete(p.id); else if (on.size >= MAX_OUT) return toast(T`一次最多带 ${MAX_OUT} 只`, 3000); else on.add(p.id); draw(); } }, h('img', { src: src.get(p.id), alt: '' }), own(called(p))))); draw();
    cards.open('带宠物出来', h('p', { class: 'pz-note' }, '选要带的，最多 3 只。家里的那只还在家。'), grid, h('div', { class: 'pz-do pz-go' }, h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: () => { cards.shut(); bring(pets.filter((p) => on.has(p.id))); } }, '就这样')));
  }
  function paint() {
    row.hidden = !list.length; if (row.hidden) return row.replaceChildren();
    const b = (label, fn, main) => h('button', { type: 'button', class: 'hr-btn' + (main ? ' on' : ''), onclick: fn }, label);
    row.replaceChildren(h('span', { class: 'ph-what' }, '🐾 ', own(list.map(called).join('、'), 'b')), follow ? b('自己玩', () => lead(false)) : b('跟着我', () => lead(true), true), b('回家', () => bring([])));
  }
  function lead(on) { follow = on; keep(); paint(); for (const p of mine()) { p.wait = p.i * 1.5; p.then = null; p.by = null; } toast(on ? '来了，跟着你' : '去玩吧。它们会自己去找别的宠物', 3000); }

  /* ---------- going somewhere, and what it does there ---------- */
  function put(p, x, z) { at(p).set(x, folk.floor().height(x, z, 0) || 0, z); p.set = p.g.visible = true; }
  function go(p, x, z, act, by = null) {
    p.act = act; p.by = by; p.x = x; p.z = z; p.came = false; p.t = 0; if (!p.set) { put(p, x, z); p.path = []; return; }
    const far = Math.hypot(at(p).x - x, at(p).z - z); if (far > 18) { put(p, x, z); p.path = []; return; }
    const f = folk.floor(); p.path = far < 0.05 ? [] : f.way([at(p).x, at(p).z, 0], [x, z, 0]).map(([a, b]) => [a, b]); if (far > 0.05 && !p.path.length && p.who) p.path = [[x, z]];
    p.speed = act === 'run' ? 2.9 : act === 'stand' && follow && !p.who ? Math.min(4, Math.max(2.3, far * 1.1)) : far > (act === 'sniff' ? 2 : 5) ? 2.3 : 1.05;
    if (p.who && act === 'stand') p.speed = Math.min(4, Math.max(1.05, far / 0.9));
  }
  const lead1 = (p, x, z, act, by) => { go(p, x, z, act, by); dirty = true; };
  const near = (p, x, z, r) => { for (let i = 0; i < 14; i++) { const a = Math.random() * 6.283, d = r * (0.35 + Math.random() * 0.65), q = [x + Math.sin(a) * d, z + Math.cos(a) * d]; if (Math.hypot(...q) < 15 && folk.floor().open(q[0], q[1], 0)) return q; } return [at(p).x, at(p).z]; };
  // Somebody else's pet, or another of mine, wants something from p, one of mine
  function react(p, from, act) {
    if (follow && p.path.length) return; const q = at(p);
    if (act === 'sniff') { lead1(p, q.x, q.z, 'sniff', from.k); p.wait = 3.8 + at(from).distanceTo(q) / 2.2; p.then = null; }
    if (act === 'play') { lead1(p, q.x, q.z, 'play', from.k); p.wait = 4; p.then = null; }
    if (act === 'lie') { lead1(p, q.x, q.z, 'lie', from.k); p.wait = 9; p.then = null; }
    if (act === 'run' && !follow) { const k = near(p, from.x, from.z, 0.9); lead1(p, k[0], k[1], 'run', null); p.wait = 5; p.then = null; }
  }
  const tell1 = (p, o, act) => { if (o && !o.who) setTimeout(() => all.get(o.k) === o && react(o, p, act), 350); };
  function plan(p) { // what next, when it is on its own
    const q = at(p), then = p.then; p.then = null;
    if (then) {
      const o = all.get(then.by); if (o && at(o).distanceTo(q) < 1.6) {
        if (then.act === 'run') { const t = near(p, q.x, q.z, 5); lead1(p, t[0], t[1], 'run', o.k); p.wait = 3 + Math.random() * 3; } else { lead1(p, q.x, q.z, then.act, o.k); p.wait = then.act === 'lie' ? 9 : 4; }
        return tell1(p, o, then.act);
      }
    }
    const others = [...all.values()].filter((o) => o !== p && o.set && !o.path.length && at(o).distanceTo(q) < 14);
    if (others.length && Math.random() < 0.8) {
      const o = some(others), a = Math.atan2(q.x - at(o).x, q.z - at(o).z), x = at(o).x + Math.sin(a) * 0.55, z = at(o).z + Math.cos(a) * 0.55;
      if (folk.floor().open(x, z, 0)) { lead1(p, x, z, 'sniff', o.k); p.wait = 3.2; p.then = { act: some(['play', 'run', 'run', 'lie']), by: o.k }; return tell1(p, o, 'sniff'); }
    }
    const m = folk.where(), t = m && Math.random() < 0.5 ? near(p, m.x, m.z, 3.5) : near(p, q.x, q.z, 4); lead1(p, t[0], t[1], some(['stand', 'sit', 'sit', 'lie', 'roll'])); p.wait = 2 + Math.random() * 5;
  }
  function think(dt) {
    const m = folk.where(); if (!m) return;
    for (const p of mine()) {
      if (follow) { // beside and a little behind me
        p.again = (p.again || 0) - dt; const far = Math.hypot(at(p).x - m.x, at(p).z - m.z), end = p.path.length ? Math.hypot(p.x - m.x, p.z - m.z) : far;
        if (end > 1.7 && p.again <= 0) { p.again = 0.7; const a = Math.atan2(at(p).x - m.x, at(p).z - m.z) + (p.i - (list.length - 1) / 2) * 0.7, q = folk.floor().around(m.x + Math.sin(a) * 0.95, m.z + Math.cos(a) * 0.95, 0.6, 0); if (q) lead1(p, q[0], q[1], 'stand'); p.wait = 3 + Math.random() * 3; }
        else if (!p.path.length && (p.wait -= dt) < 0) { lead1(p, at(p).x, at(p).z, p.act === 'stand' ? some(['sit', 'sit', 'lie']) : some(['stand', 'sit', 'roll'])); p.wait = 8 + Math.random() * 10; }
      } else if (!p.path.length && (p.wait -= dt) < 0) plan(p);
    }
    const now = performance.now(); if (dirty && now - sent > 600) { dirty = false; sent = now; const m2 = spots(); if (said) said.m = m2; folk.pets({ t: 'go', m: m2 }); }
  }
  // From the others: key is the one the channel vouches for
  function got(key, p) {
    if (p?.t === 'out') { const as = JSON.stringify(p.list); if (heard.get(key) !== as) { heard.set(key, as); out(key, p.list); } if (!Array.isArray(p.m)) return; p = { t: 'go', m: p.m }; }
    if (p?.t === 'pat') { const o = p.to === folk.key() && all.get(`:${p.i}`); if (o) { love(o); folk.pets({ t: 'loved', i: o.i }); } return; }
    if (p?.t === 'loved') { const o = all.get(`${key}:${p.i}`); if (o) love(o); return; }
    if (p?.t !== 'go' || !Array.isArray(p.m)) return;
    p.m.slice(0, MAX_OUT).forEach((x, i) => {
      const o = all.get(`${key}:${i}`); if (!o || !Array.isArray(x) || !num(x[0]) || !num(x[1]) || !ACT.includes(x[2])) return;
      const by = typeof x[3] === 'string' && x[3] ? (x[3].startsWith(folk.key() + ':') ? x[3].slice(folk.key().length) : x[3]) : null; if (o.set && o.x === x[0] && o.z === x[1] && o.act === x[2] && o.by === by) return;
      go(o, x[0], x[1], x[2], by); const t = by?.startsWith(':') && all.get(by); if (t && ['sniff', 'play', 'run', 'lie'].includes(x[2])) setTimeout(() => all.get(by) === t && react(t, o, x[2]), 300);
    });
  }
  /* ---------- every moment ---------- */
  function step(dt, t) {
    for (let i = hearts.length - 1; i >= 0; i--) { const x = hearts[i]; x.t += dt; x.s.position.y += dt * 0.45; x.s.material.opacity = Math.max(0, 1 - x.t / 1.3); if (x.t > 1.3) { x.s.removeFromParent(); x.s.material.dispose(); hearts.splice(i, 1); } }
    if (!all.size) return; think(dt);
    for (const p of all.values()) {
      if (!p.set) continue; const u = p.g.userData, b = u.body, q = p.g.position; let left = p.speed * dt; const moving = p.path.length > 0;
      const turn = (to, k) => { p.g.rotation.y += Math.atan2(Math.sin(to - p.g.rotation.y), Math.cos(to - p.g.rotation.y)) * Math.min(1, dt * k); };
      while (p.path.length && left > 0) { const [x, z] = p.path[0], dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz), k = d <= left ? 1 : left / d; if (d > 0.01) turn(Math.atan2(dx, dz), 9); q.x += dx * k; q.z += dz * k; left -= d; if (k === 1) p.path.shift(); }
      if (moving) { const fast = p.speed > 2; b.position.y = Math.abs(Math.sin(t * (fast ? 15 : 11) + p.i)) * (fast ? 0.045 : 0.015); b.scale.set(1, 1, 1); b.rotation.z *= 0.8; b.rotation.x = 0; u.head.position.z = u.headZ; }
      else {
        p.t = (p.t || 0) + dt; if (!p.came) { p.came = true; if (p.act === 'sniff') love(p, 1); }
        const o = p.by && all.get(p.by); if (o?.set && p.act !== 'run') turn(Math.atan2(at(o).x - q.x, at(o).z - q.z), 7);
        const tall = p.act === 'lie' ? 0.66 : p.act === 'sit' ? 0.86 : 1; b.scale.y += (tall - b.scale.y) * Math.min(1, dt * 7);
        b.position.y = p.act === 'play' && p.t < 4 ? Math.abs(Math.sin(t * 7 + p.i * 1.6)) * 0.11 : 0; b.rotation.x = p.act === 'play' && p.t < 4 ? Math.sin(t * 7) * 0.12 : 0;
        b.rotation.z += ((p.act === 'roll' && p.t < 2.8 ? 1.5 : 0) - b.rotation.z) * Math.min(1, dt * 6); u.head.position.z = u.headZ + (p.act === 'sniff' && p.t < 3.5 ? Math.max(0, Math.sin(t * 8)) * 0.03 : 0);
      }
      u.tail.rotation.y = Math.sin(t * (moving || p.act === 'play' || p.act === 'sniff' ? 9 : 1.8) + p.i) * 0.5; if (!moving || p.set) q.y = folk.floor().height(q.x, q.z, 0) || 0;
    }
  }
  function touched(ray) { let best = null; for (const p of all.values()) { const hit = p.set && ray.intersectObject(p.g, true)[0]; if (hit && (!best || hit.distance < best.distance)) best = { p, distance: hit.distance }; } return best; }
  function see(p) {
    const b = (label, fn, main) => h('button', { type: 'button', class: 'pn-btn' + (main ? ' pn-btn--main' : ''), onclick: () => { cards.shut(); fn(); } }, label), u = p.who ? folk.userOf(p.who) : me;
    cards.open(own(called(p.pet), 'h3'), p.who ? h('p', { class: 'pz-note' }, T`${name(u)}的宠物`) : null, h('div', { class: 'pz-do' }, b('摸摸它', () => { love(p); if (p.who) folk.pets({ t: 'pat', to: p.who, i: p.i }); else folk.pets({ t: 'loved', i: p.i }); }, true), p.who ? null : b(follow ? '自己玩' : '跟着我', () => lead(!follow)), p.who ? b('看看主人', () => cards.person(u)) : b('回家', () => bring(list.filter((_, i) => i !== p.i)))));
  }
  let was = null; try { was = JSON.parse(localStorage.getItem(KEEP)); } catch { /* as if none was out */ }
  if (Array.isArray(was?.ids) && was.ids.length) { follow = was.follow !== false; load().then((l) => setTimeout(() => { const back = l.filter((p) => was.ids.includes(p.id)); if (back.length && !list.length) bring(back, true); }, 1500)).catch((e) => console.warn('pets', e)); }
  return { choose, got, left: (key) => { heard.delete(key); clear(key); }, step, touched, see, lead, get state() { return { follow, mine: list.length, all: [...all.values()].map((p) => ({ k: p.k, name: called(p.pet), x: +at(p).x.toFixed(2), z: +at(p).z.toFixed(2), act: p.act, by: p.by, walking: p.path.length > 0 })) }; } };
}
