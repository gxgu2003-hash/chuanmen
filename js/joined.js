// The rooms of a scene. Every room has its place in the scene, and all of them stand there, whichever one the page belongs to: this one can be changed and used,
// the others are looked at, and a tap leads over to them (main.js: goNext). Where they stand: together.js (stand), chosen on a map (scene-map.js).
// Where two rooms meet there is one wall, with a way through; a fence or a railing opens where the other place begins.
import * as THREE from 'three';
import { group, bakeStatic } from './kit.js';
import { cutWalls } from './walls.js';
import { buildWorld } from './world.js';
import { buildStudio, STUDIO_ORIGIN } from './studio.js';
import { buildOffice, OFFICE_ORIGIN } from './office.js';
import { housePlan, studioPlan } from './house.js';
import { drawLid, holeOf, riseOf } from './floors.js';
import { SIDES, placeOf, stand, linksAt, touching, boxesOf, turned } from './together.js';

const solid = (w) => w.style === 'wall', door = (o) => o.kind === 'door';
// What always stands at the house: [[x0, x1, z0, z1, name of the place]]. parts: which of garden, studio and office there are.
export function besides(parts, size, room) {
  const l = housePlan.extent(housePlan.clean(size))[1], [w, d] = studioPlan.extent ? studioPlan.extent(room?.studio?.size) : (({ w, d }) => [w, d])(studioPlan.clean(room?.studio?.size));
  return [parts.includes('garden') && [-2.2, 6.2, l + 0.12, l + 7.6, 'garden'], parts.includes('studio') && [STUDIO_ORIGIN.x - 0.15, STUDIO_ORIGIN.x + w + 0.15, STUDIO_ORIGIN.z - 0.15, STUDIO_ORIGIN.z + d + 0.15, 'studio'],
    parts.includes('office') && [OFFICE_ORIGIN.x - 0.25, OFFICE_ORIGIN.x + 3.25, OFFICE_ORIGIN.z - 0.25, OFFICE_ORIGIN.z + 2.7, 'office']].filter(Boolean);
}
const sidesOf = (room) => Object.fromEntries(SIDES.map((s) => [s, room.wallById(s)?.style || 'wall']));

// load(id) → { house, room, parts } or null. here: the place on show (upstairs: what stands on the grass below it).
// built: id → how another place looks from here. One page may show one room after the other (main.js: enter): then they share these, and sleep() puts back what this one changed on them.
export function createJoined(scene, world, load, here, built = new Map()) {
  const others = () => [...built].filter(([id, n]) => n && id !== here).map(([, n]) => n);
  let between = []; // the walls two places share: { wall, mine: the side of the nearer place, base: its holder, null: here }
  let plan = { ids: [here], links: [], spots: {}, parts: [] }, spot = new Map([[here, { x: 0, z: 0, r: 0 }]]), places = new Map();
  let links = [], patched = [], hidden = [], drawn = '', trees = null, turn = 0;
  const ground = () => stack.at(-1) || null, self = () => ground() || world, holderOf = (id) => (id === here ? ground()?.holder || null : built.get(id).holder), at = (id) => (id === here ? self() : built.get(id));

  async function build(id, got = load(id)) {
    got = await got; if (!got) return null; const json = JSON.stringify(got.room ?? null);
    const holder = group(scene), parts = got.parts || [], n = buildWorld(holder, { house: got.house, yard: parts.includes('garden'), near: true }), more = [];
    if (parts.includes('studio')) more.push(['studio', buildStudio(holder)]); if (parts.includes('office')) more.push(['office', buildOffice(holder)]);
    for (const x of [n, ...more.map((m) => m[1])]) {
      x.setLayout(got.room); bakeStatic(x.root); x.room.bake();
      for (const h of x.hotspots) bakeStatic(h.group); for (const w of x.walls) { bakeStatic(w.full); bakeStatic(w.stub); }
    }
    if (parts.includes('garden')) n.garden.bake();
    holder.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    holder.visible = false;
    return { id, holder, ...n, more, got, json, walls: [...n.walls, ...more.flatMap((m) => m[1].walls)], windows: [...n.windows, ...more.flatMap((m) => m[1].windows)] };
  }
  function again(n, got) { // it was changed while it was the room on show
    if (!got || n.got.house !== got.house && JSON.stringify(n.got.house) !== JSON.stringify(got.house)) return;
    const json = JSON.stringify(got.room ?? null); n.got = got; if (n.json === json) return; n.json = json;
    for (const x of [n, ...n.more.map((m) => m[1])]) x.setLayout(got.room);
    n.holder.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  }
  /* the floors below, when this one is upstairs: the house one stands on, closed by a flat roof with the hole for the stairs */
  let stack = [];
  function holes(n) {
    n.holder.updateMatrixWorld(true);
    return [...n.room.items.values()].filter((it) => it.kind === 'stairs' && n.room.shown(it)).map((it) => {
      const b = n.room.boxOf(it).applyMatrix4(it.body.matrixWorld).translate(n.holder.position.clone().negate());
      return holeOf([b.min.x, b.max.x, b.min.z, b.max.z], n.room.turn(it));
    });
  }
  async function standOn(ids) {
    let y = 0;
    for (const id of ids) {
      const n = await build(id).catch((e) => { console.warn('floor below', e); return null; });
      if (!n) break;
      const { plan, size } = n.room, cut = holes(n), lid = group(n.root);
      y += riseOf(plan, size);
      drawLid(lid, plan, size, cut); bakeStatic(lid); lid.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
      n.beam.visible = false;
      n.holder.position.y = -y; n.holder.visible = true;
      if (!stack.length) world.setHoles(cut);
      stack.push(n);
    }
    if (stack.length) world.sink(y);
  }
  // next: { ids: the rooms of the scene, links, spots, parts: what stands at the house, when that is here }
  async function set(next) {
    const mine = ++turn, new1 = next.ids.filter((id) => id !== here && !built.has(id)).map((id) => { const got = Promise.resolve(load(id)); got.catch(() => {}); return [id, got]; }); // all at once from the net, then one after the other
    for (const [id, got] of new1) built.set(id, await build(id, got).catch((e) => { console.warn('room', id, e); return null; }));
    if (mine !== turn) return;
    for (const n of others()) if (next.ids.includes(n.id)) { again(n, await load(n.id).catch(() => null)); if (n.holder.parent !== scene) scene.add(n.holder); }
    if (mine !== turn) return;
    plan = next; drawn = ''; place();
  }
  function measure() {
    places = new Map();
    for (const id of plan.ids) {
      const n = id === here ? self() : built.get(id); if (!n) continue;
      places.set(id, placeOf(id, n.room.plan, n.room.size, sidesOf(n.room), id === 'home' ? besides(id === here ? plan.parts || [] : n.got.parts || [], n.room.size, id === here ? plan.room?.() : n.got.room) : []));
    }
    if (!places.has(here)) places.set(here, placeOf(here, self().room.plan, self().room.size, sidesOf(self().room)));
    spot = stand(places, plan.links.filter((l) => places.has(l.a) && places.has(l.b)), plan.spots || {});
  }
  // Between the scene and this room: [x, z] of the scene ↔ here
  const mine = () => spot.get(here), inside = ([x, z]) => { const m = mine(); return turned([x - m.x, z - m.z], -m.r); }, outside = ([x, z]) => { const m = mine(), p = turned([x, z], m.r); return [p[0] + m.x, p[1] + m.z]; };
  const setOpenings = (w, list) => { patched.push({ w, was: w.openings, now: list }); w.setOpenings(list); };
  const key = () => JSON.stringify([plan.ids, plan.links, plan.spots, self().room.size, world.low, self().walls.map((w) => [w.style, w.len, w.openings.map((o) => [o.u0, o.u1, o.style])]), hung(self()).map((h) => h.at)]);
  const hung = (n) => [...n.room.items.values()].filter((it) => it.cat === 'wall' && n.room.shown(it)).map((it) => ({ w: n.room.wallOf(it), at: [it.group.position.x, it.group.position.z], half: (() => { const s = n.room.boxOf(it).getSize(new THREE.Vector3()); return Math.max(s.x, s.z) / 2; })() }));
  const many = () => places.size > 1;
  function undo() { for (const { w, was, now } of patched.reverse()) if (w.openings === now) w.setOpenings(was); for (const w of hidden) w.group.visible = true; patched = []; hidden = []; between = []; links = []; }
  // Puts everything where it belongs; asked after every change of the room.
  function place() {
    if (plan.ids.length < 2 && !others().length) return;
    if (drawn && drawn === key()) return;
    undo();
    measure();
    for (const n of others()) {
      const t = places.has(n.id) && spot.get(n.id), h = n.holder; h.visible = !!t; if (!t) continue;
      const [x, z] = inside([t.x, t.z]); h.position.set(x, -0.015 - world.low, z); h.rotation.y = t.r - mine().r; h.updateMatrixWorld(true);
    }
    // what touches, from here outwards: base is the nearer one
    const pairs = linksAt(places, spot), seen = [here];
    for (const id of seen) for (const l of pairs) { if (l.done || (l.a !== id && l.b !== id)) continue; l.done = true; const o = l.a === id ? { id: l.b, base: id, here: l.as, there: l.bs } : { id: l.a, base: id, here: l.bs, there: l.as }; links.push(o); if (!seen.includes(o.id)) seen.push(o.id); }
    for (const l of pairs) if (!l.done) links.push({ id: l.b, base: l.a, here: l.as, there: l.bs });
    for (const l of links) { l.shift = touching(places.get(l.base), spot.get(l.base), places.get(l.id), spot.get(l.id))?.shift || 0; join(l); }
    surround();
    drawn = key();
  }
  function join(l) {
    const { id, here: side, there } = l, n = at(id), m0 = at(l.base), base = holderOf(l.base), A = m0.room.wallById(side), B = n.room.wallById(there), h = holderOf(id) || world.root; // all is measured in the nearer place
    if (!A || !B) return;
    { const p = h.localToWorld(B.mid.clone()); if (base) base.worldToLocal(p); if (Math.abs(p.sub(A.mid).setY(0).dot(A.n)) > 0.08) return; } // not the same line
    // both walls measured along the first one
    const uA = (w, u) => { if (w === A) return u; const p = h.localToWorld(new THREE.Vector3(B.a[0] + B.dir[0] * u, 0, B.a[1] + B.dir[1] * u)); if (base) base.worldToLocal(p); return (p.x - A.a[0]) * A.dir[0] + (p.z - A.a[1]) * A.dir[1]; };
    const range = (w, a, b) => { const p = [uA(w, a), uA(w, b)]; return [Math.min(...p), Math.max(...p)]; };
    const back = (w, [a, b]) => { if (w === A) return [a, b]; const o = uA(B, 0), s = Math.sign(uA(B, 1) - o); return [(a - o) * s, (b - o) * s].sort((x, y) => x - y); };
    const other = range(B, 0, B.len), meet = [Math.max(0, other[0]), Math.min(A.len, other[1])];
    if (meet[1] - meet[0] < 0.6) return; // they only touch at a corner
    const keep = solid(A) && solid(B) ? (B.len > A.len + 0.01 ? B : A) : solid(A) ? A : solid(B) ? B : null;
    for (const w of [A, B]) {
      if (w === keep || w.style === 'none') continue;
      if (solid(w)) { w.group.visible = false; hidden.push(w); continue; }
      const [u0, u1] = back(w, meet), clear = w.openings.filter((o) => o.u1 < u0 || o.u0 > u1);
      setOpenings(w, [...clear, { id: 'way', kind: 'door', style: 'open', u0: Math.max(0, u0 - 0.06), u1: Math.min(w.len, u1 + 0.06), sill: 0, head: 1 }]);
    }
    if (keep && solid(keep)) between.push({ wall: keep, mine: A, base });
    if (!keep) return;
    const doors = (w) => w.openings.filter(door).map((o) => range(w, o.u0, o.u1)).filter(([a, b]) => a > meet[0] - 0.05 && b < meet[1] + 0.05);
    if (doors(keep).length) return;
    const full = [...keep.openings.map((o) => range(keep, o.u0, o.u1)), ...[[m0, A], [n, B]].flatMap(([m, w]) => hung(m).filter((x) => x.w === w).map((x) => { const u = (x.at[0] - w.a[0]) * w.dir[0] + (x.at[1] - w.a[1]) * w.dir[1]; return range(w, u - x.half, u + x.half); }))];
    const free = ([a, b]) => a > meet[0] + 0.08 && b < meet[1] - 0.08 && !full.some(([c, d]) => a < d + 0.06 && b > c - 0.06), mid = (meet[0] + meet[1]) / 2;
    let way = keep === A ? doors(B)[0] : doors(A)[0];
    if (way && keep.openings.map((o) => range(keep, o.u0, o.u1)).some(([c, d]) => way[0] < d && way[1] > c)) way = null;
    for (const half of way ? [] : [0.5, 0.36]) for (let i = 0; i < 60 && !way; i++) { const c = mid + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.1; if (free([c - half, c + half])) way = [c - half, c + half]; }
    if (way) { const [u0, u1] = back(keep, way); setOpenings(keep, [...keep.openings, { id: 'way', kind: 'door', style: 'open', u0, u1, sill: 0, head: Math.min(1.98, keep.top((u0 + u1) / 2) - 0.12) }]); }
  }

  // The land lies around the whole scene, and stays where it is whichever room is on show.
  let land = null;
  function surround() {
    if (trees) { trees.traverse((o) => { if (o.userData.baked) o.geometry.dispose(); }); trees.removeFromParent(); trees = null; }
    if (!many()) { land = null; world.setScene(null); return world.setWild(null); }
    const boxes = [...places].flatMap(([id, p]) => boxesOf(p, spot.get(id))), x0 = Math.min(...boxes.map((b) => b[0])), x1 = Math.max(...boxes.map((b) => b[1])), z0 = Math.min(...boxes.map((b) => b[2])), z1 = Math.max(...boxes.map((b) => b[3]));
    const mid = [(x0 + x1) / 2, (z0 + z1) / 2], half = Math.hypot(x1 - x0, z1 - z0) / 2, [cx, cz] = inside(mid);
    land = { mid, half }; world.setScene({ x: cx, z: cz, r: -mine().r, half, kind: plan.around || at(plan.ids.find((id) => places.has(id)))?.saidAround?.() });
    trees = group(world.root, 0, -world.low); trees.userData.noBake = true;
    for (let i = 0; i < 26; i++) { // a few trees close by, none where one looks from
      const a = i * 2.399, u = Math.cos(a), v = Math.sin(a); if (u + v > 0.2) continue;
      const k = Math.min(Math.abs(u) > 0.01 ? (x1 - x0) / 2 / Math.abs(u) : 1e9, Math.abs(v) > 0.01 ? (z1 - z0) / 2 / Math.abs(v) : 1e9) + 2 + ((i * 7) % 5) * 0.9, [x, z] = inside([mid[0] + u * k, mid[1] + v * k]);
      world.tree(trees, x, z, 1.1 + ((i * 7) % 5) * 0.13, 20 + i);
    }
    trees.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    bakeStatic(trees);
    world.setWild(trees);
  }

  const cam = new THREE.Vector3();
  const middle = (id) => { // of a room, seen from here
    const n = stack.find((x) => x.id === id); if (n && id !== here) { const [w, l] = n.room.plan.extent(n.room.size); return new THREE.Vector3(w / 2, n.holder.position.y + 0.6, l / 2); }
    const part = ['studio', 'office', 'garden'].includes(id) && places.get('home')?.extra.find((e) => e[4] === id), p = places.get(part ? 'home' : id), t = spot.get(part ? 'home' : id); if (!p) return null;
    const q = part ? [(part[0] + part[1]) / 2, (part[2] + part[3]) / 2] : [p.w / 2, p.l / 2], [a, b] = turned(q, t.r), [x, z] = inside([t.x + a, t.z + b]); return new THREE.Vector3(x, (id === here && !stack.length ? 0 : -world.low) + 0.6, z);
  };
  return {
    set, place, standOn, sleep() { turn++; undo(); drawn = ''; }, many, middle, ground: here,
    has: (id) => (id === here ? stack.length > 0 : places.has(id) && !!built.get(id)) || !!(['studio', 'office', 'garden'].includes(id) && built.get('home')?.got.parts?.includes(id) && places.has('home')),
    links: () => links, land: () => land,
    big: (id) => { const p = places.get(id); return p ? Math.max(p.w, p.l) : 6; },
    lamps: () => Math.max(0, ...others().map((n) => n.lamps?.length || 0)), turn: () => (many() ? mine().r : 0), // how this room is turned in the scene
    spots: () => Object.fromEntries(spot), where: () => ({ places, spot }),
    // a point here ↔ in the scene
    toScene: (v) => { const [x, z] = outside([v.x, v.z]); return [x, v.y + world.low, z]; }, fromScene: ([x, y, z]) => { const p = inside([x, z]); return new THREE.Vector3(p[0], y - world.low, p[1]); },
    roots: () => [...others().filter((n) => n.holder.visible).map((n) => n.holder), ...stack.map((n) => n.holder)],
    at: (o) => { for (let p = o; p; p = p.parent) { const n = stack.find((x) => x.holder === p); if (n) return n.id; if (p.userData.down) return stack[0]?.id || null; for (const b of others()) { const m = b.more.find((q) => q[1].root === p); if (m) return m[0]; if (p === b.garden?.root && b.got.parts?.includes('garden')) return 'garden'; if (b.holder === p) return b.id; } } return null; },
    stands: () => stack.length > 0,
    windows: () => [...others(), ...stack].flatMap((n) => n.windows || []),
    cut: (camera) => { for (const n of stack) for (const w of n.walls) { w.full.visible = true; w.stub.visible = false; } for (const n of others()) if (n.holder.visible) cutWalls(n.walls, { position: n.holder.worldToLocal(cam.copy(camera.position)).clone() });
      if (!stack.length) for (const b of between) { cam.copy(camera.position); if (b.base) b.base.worldToLocal(cam); const low = cam.sub(b.mine.mid).dot(b.mine.n) > 0; b.wall.full.visible = !low; b.wall.stub.visible = low; } }, // the wall between: never in front of the nearer room
  };
}
