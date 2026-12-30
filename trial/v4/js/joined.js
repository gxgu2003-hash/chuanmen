// Rooms that stand in one scene, like a room, its balcony and a studio: the others stand right behind the walls they are joined to, on every page.
// They are only looked at here; a tap leads to their own page. Which ones: content.js (togetherWith), chosen on a map (scene-map.js).
// Where the two meet there is one wall, with a way through; a fence or a railing opens where the other place begins.
import * as THREE from 'three';
import { group, bakeStatic } from './kit.js';
import { cutWalls } from './walls.js';
import { buildWorld } from './world.js';
import { drawLid, holeOf, riseOf } from './floors.js';

export const SIDES = ['north', 'west', 'east', 'south'];
const ACROSS = { north: 'south', south: 'north', west: 'east', east: 'west' };
const solid = (w) => w.style === 'wall', door = (o) => o.kind === 'door';

// load(id) → { house, room } or null. others: what else stands on the grass.
export function createJoined(scene, world, load, others = []) {
  const built = new Map(); // id → the other place
  let between = []; // the walls two places share: { wall, mine: the side of the nearer place, base: its holder, null: here }
  const nearer = (l) => built.get(l.base) || world;
  let links = [], patched = [], hidden = [], drawn = '', trees = null, turn = 0;

  async function build(id) {
    const got = await load(id);
    if (!got) return null;
    const holder = group(scene), n = buildWorld(holder, { house: got.house, yard: false, near: true });
    n.setLayout(got.room);
    bakeStatic(n.root); n.room.bake();
    for (const h of n.hotspots) bakeStatic(h.group);
    for (const w of n.walls) { bakeStatic(w.full); bakeStatic(w.stub); }
    n.root.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    holder.visible = false;
    return { id, holder, ...n };
  }
  // The side of the other place that comes here when nobody chose one: outdoors the one with the wall of the house.
  function sideOf(n, across) {
    const has = SIDES.filter((s) => n.room.wallById(s));
    return has.some((s) => !solid(n.room.wallById(s))) ? has.find((s) => solid(n.room.wallById(s))) || across : across;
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
  async function set(list) {
    const mine = ++turn;
    for (const l of list) if (!built.has(l.id)) built.set(l.id, await build(l.id).catch((e) => { console.warn('neighbour', e); return null; }));
    if (mine !== turn) return;
    links = []; const there = new Set([list[0]?.base]); // a place whose neighbour could not be read cannot stand anywhere
    for (const l of list) {
      if (!built.get(l.id) || !there.has(l.base)) continue;
      const here = l.here || sideOf(nearer(l), 'south'), side = l.there || sideOf(built.get(l.id), ACROSS[here]);
      if (nearer(l).room.wallById(here) && built.get(l.id).room.wallById(side)) { links.push({ ...l, here, there: side }); there.add(l.id); }
    }
    drawn = ''; place();
  }

  // Where the other place really is; what is put away or hidden in it does not count.
  function areaOf(id) {
    const n = built.get(id), [w, l] = n.room.plan.extent(n.room.size);
    n.holder.updateMatrixWorld(true);
    return new THREE.Box3().setFromPoints([[0, 0], [w, l]].map(([x, z]) => n.holder.localToWorld(new THREE.Vector3(x, 0, z))));
  }
  const setOpenings = (w, list) => { patched.push({ w, was: w.openings, now: list }); w.setOpenings(list); };
  const key = () => JSON.stringify([links.map((l) => [l.id, l.base, l.here, l.there, l.shift]), world.room.size, world.walls.map((w) => [w.style, w.len, w.openings.map((o) => [o.u0, o.u1, o.style])]), hung(world).map((h) => h.at)]);
  const hung = (n) => [...n.room.items.values()].filter((it) => it.cat === 'wall' && n.room.shown(it)).map((it) => ({ w: n.room.wallOf(it), at: [it.group.position.x, it.group.position.z], half: (() => { const s = n.room.boxOf(it).getSize(new THREE.Vector3()); return Math.max(s.x, s.z) / 2; })() }));
  // Puts everything where it belongs; asked after every change of the room.
  function place() {
    if (!links.length && !patched.length && !hidden.length && !trees) return;
    if (drawn && drawn === key()) return;
    for (const { w, was, now } of patched.reverse()) if (w.openings === now) w.setOpenings(was);
    for (const w of hidden) w.group.visible = true;
    patched = []; hidden = []; between = [];
    for (const n of built.values()) if (n) n.holder.visible = false;
    for (const l of links) join(l);
    plant();
    drawn = key();
  }
  function join(l) {
    const { id, here, there, shift = 0, from } = l;
    const n = built.get(id), m0 = nearer(l), base = built.get(l.base)?.holder || null, A = m0.room.wallById(here), B = n.room.wallById(there), h = n.holder; // all is measured in the nearer place
    const facing = (v) => Math.atan2(v.x, v.z), turned = (x, z, r) => [x * Math.cos(r) + z * Math.sin(r), z * Math.cos(r) - x * Math.sin(r)];
    const r = facing(A.n.clone().negate()) - facing(B.n), [mx, mz] = turned(B.mid.x, B.mid.z, r), [dx, dz] = turned(...B.dir, r);
    const along = from ? -shift * Math.sign(dx * A.dir[0] + dz * A.dir[1]) : shift; l.along = along; // shift is measured on the page it was chosen for first
    if (!l.again) {
      h.position.set(A.mid.x - mx + A.dir[0] * along, 0, A.mid.z - mz + A.dir[1] * along);
      if (base) base.localToWorld(h.position);
      h.position.y = -0.015; h.rotation.y = r + (base ? base.rotation.y : 0); h.visible = true; h.updateMatrixWorld(true);
    } else { // both stand already: is it still the same line?
      const p = h.localToWorld(B.mid.clone()); if (base) base.worldToLocal(p); if (Math.abs(p.sub(A.mid).setY(0).dot(A.n)) > 0.08) return;
    }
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

  // The usual few trees would stand in the middle of the other place: others, around both.
  function plant() {
    if (trees) { trees.traverse((o) => { if (o.userData.baked) o.geometry.dispose(); }); trees.removeFromParent(); trees = null; }
    if (!links.length) return world.setWild(null);
    trees = group(world.root, 0, -world.low); trees.userData.noBake = true;
    const [w, l] = world.room.plan.extent(world.room.size), boxes = [new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(w, 2, l))];
    for (const id of new Set(links.map((l) => l.id))) boxes.push(areaOf(id));
    for (const o of others) if (o.visible) boxes.push(new THREE.Box3().setFromObject(o));
    [[-2.6, -2.4], [-3.4, 1.4], [-3, 5.4], [-3.6, 9], [1, -3.4], [4.4, -3.2], [7.6, -2.6], [-6, -1.4], [-1.4, -6.2], [2.8, -7], [6.6, -6.4], [-4.8, -5], [-1, -10], [3.4, -10.6], [7.6, -9.4], [-5.4, 4], [-4.6, 12], [9.6, -4.6]].forEach(([x, z], i) => {
      if (!boxes.some((b) => x > b.min.x - 1.3 && x < b.max.x + 1.3 && z > b.min.z - 1.3 && z < b.max.z + 1.3)) world.tree(trees, x, z, 1.1 + ((i * 7) % 5) * 0.13, 20 + i);
    });
    trees.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    bakeStatic(trees);
    world.setWild(trees);
  }

  const cam = new THREE.Vector3();
  return {
    set, place, standOn,
    links: () => links,
    roots: () => [...new Set(links.map((l) => built.get(l.id).holder).filter((h) => h.visible)), ...stack.map((n) => n.holder)],
    at: (o) => { for (let p = o; p; p = p.parent) { const n = stack.find((x) => x.holder === p); if (n) return n.id; if (p.userData.down) return stack[0]?.id || null; for (const l of links) if (built.get(l.id).holder === p) return l.id; } return null; },
    stands: () => stack.length > 0,
    windows: () => [...built.values(), ...stack].flatMap((n) => n?.windows || []),
    // which way the others lie, for the view of this place
    lean: () => links.filter((l) => !built.has(l.base)).reduce((v, l) => v.add(world.room.wallById(l.here).n), new THREE.Vector3()),
    middle: (id) => { const n = stack.find((x) => x.id === id); if (!n) return areaOf(id).getCenter(new THREE.Vector3()).setY(0.3); const [w, l] = n.room.plan.extent(n.room.size); return new THREE.Vector3(w / 2, n.holder.position.y + 0.8, l / 2); },
    cut: (camera) => { for (const n of stack) for (const w of n.walls) { w.full.visible = true; w.stub.visible = false; } for (const n of new Set(links.map((l) => built.get(l.id)))) cutWalls(n.walls, { position: n.holder.worldToLocal(cam.copy(camera.position)).clone() });
      for (const b of between) { cam.copy(camera.position); if (b.base) b.base.worldToLocal(cam); const low = cam.sub(b.mine.mid).dot(b.mine.n) > 0; b.wall.full.visible = !low; b.wall.stub.visible = low; } }, // the wall between: never in front of the nearer room
  };
}
