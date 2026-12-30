// Rooms in one scene, seen from above: where each one stands, which walls touch, and the links (content.js: linksOf) that say so.
// Only numbers here; the drawing is scene-map.js, the real rooms are joined.js. A place: { id, w, l, walls: { north: { mid, dir, n, len, solid } … }, extra: [[x0, x1, z0, z1, name]] }.
// Where it stands: { x, z, r }, r a quarter turn or several.
import { housePlan } from './house.js';

export const SIDES = ['north', 'west', 'east', 'south'], ACROSS = { north: 'south', south: 'north', west: 'east', east: 'west' };
export const MEET = 0.6; // two rooms belong together when they share at least this much of a wall
const Q = Math.PI / 2, EPS = 0.06;
const facing = ([x, z]) => Math.atan2(x, z), quarter = (r) => (((Math.round(r / Q) % 4) + 4) % 4) * Q;
export const turned = ([x, z], r) => { const c = Math.round(Math.cos(r) * 1e6) / 1e6, s = Math.round(Math.sin(r) * 1e6) / 1e6; return [x * c + z * s, z * c - x * s]; };
const at = (t, p) => { const [x, z] = turned(p, t.r); return [t.x + x, t.z + z]; };

// plan, size: house.js / own-room.js; sides: what stands there instead of a wall
export function placeOf(id, plan, size, sides = {}, extra = []) {
  const specs = plan.specs(size), [w, l] = plan.extent(size), walls = {};
  for (const s of SIDES) {
    const q = specs[s]; if (!q || (plan === housePlan && s === 'north')) continue; // behind the cottage there is no room for a door
    const dx = q.b[0] - q.a[0], dz = q.b[1] - q.a[1], len = Math.hypot(dx, dz), mid = [(q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2]; let n = [-dz / len, dx / len];
    if (n[0] * (mid[0] - q.center[0]) + n[1] * (mid[1] - q.center[1]) < 0) n = [-n[0], -n[1]];
    walls[s] = { mid, dir: [dx / len, dz / len], n, len, solid: (sides[s] || 'wall') === 'wall' };
  }
  return { id, w, l, walls, extra };
}
// The side that comes to the other room when nobody chose one: outdoors the one with the wall of the house.
export function sideOf(p, across) {
  const has = Object.keys(p.walls);
  return has.some((s) => !p.walls[s].solid) ? has.find((s) => p.walls[s].solid) || across : has.includes(across) ? across : has[0];
}
// B with its side b at side a of A, moved along that side
export function beside(A, ta, a, B, b, along) {
  const p = A.walls[a], q = B.walls[b], r = facing([-p.n[0], -p.n[1]]) - facing(q.n), [mx, mz] = turned(q.mid, r), [x, z] = at(ta, [p.mid[0] - mx + p.dir[0] * along, p.mid[1] - mz + p.dir[1] * along]);
  return { x, z, r: quarter(ta.r + r) };
}
const boxOf = (t, [x0, x1, z0, z1]) => { const p = at(t, [x0, z0]), q = at(t, [x1, z1]); return [Math.min(p[0], q[0]), Math.max(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[1], q[1])]; };
export const floorOf = (p, t) => boxOf(t, [0, p.w, 0, p.l]);
export const boxesOf = (p, t) => [floorOf(p, t), ...p.extra.map((e) => boxOf(t, e))];
const hits = (a, b) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 0.12 && Math.min(a[3], b[3]) - Math.max(a[2], b[2]) > 0.12;

// The two sides that touch: { a, b, shift, meet } or null
export function touching(A, ta, B, tb) {
  for (const a in A.walls) for (const b in B.walls) {
    const p = A.walls[a], q = B.walls[b], n = turned(p.n, ta.r), m = turned(q.n, tb.r); if (n[0] * m[0] + n[1] * m[1] > -0.99) continue;
    const c = at(ta, p.mid), d = at(tb, q.mid), v = [d[0] - c[0], d[1] - c[1]], dir = turned(p.dir, ta.r); if (Math.abs(v[0] * n[0] + v[1] * n[1]) > EPS) continue;
    const shift = v[0] * dir[0] + v[1] * dir[1], meet = Math.min(p.len / 2, shift + q.len / 2) - Math.max(-p.len / 2, shift - q.len / 2);
    if (meet >= MEET) return { a, b, shift: Math.round(shift * 1000) / 1000, meet };
  }
  return null;
}

// places: Map id → place. Everything that is linked stands together, the groups next to each other: Map id → { x, z, r }
export function arrange(places, links, first = 'home') {
  const spot = new Map(), ids = [...places.keys()].sort((a, b) => (b === first) - (a === first)); let right = 0;
  for (const root of ids) {
    if (spot.has(root)) continue;
    const mine = [root]; spot.set(root, { x: 0, z: 0, r: 0 });
    for (const id of mine) for (const l of links) {
      const o = l.a === id ? l.b : l.b === id ? l.a : null; if (!o || spot.has(o) || !places.has(o)) continue;
      const A = places.get(id), B = places.get(o), here = (l.a === id ? l.as : l.bs) || sideOf(A, 'south'), there = (l.a === id ? l.bs : l.as) || sideOf(B, ACROSS[here]);
      if (!A.walls[here] || !B.walls[there]) continue;
      let shift = l.shift || 0;
      if (l.b === id) { const r = facing([-A.walls[here].n[0], -A.walls[here].n[1]]) - facing(B.walls[there].n), d = turned(B.walls[there].dir, r); shift = -shift * Math.sign(d[0] * A.walls[here].dir[0] + d[1] * A.walls[here].dir[1]); } // it was measured on the other one's side
      spot.set(o, beside(A, spot.get(id), here, B, there, shift)); mine.push(o);
    }
    const all = mine.flatMap((id) => boxesOf(places.get(id), spot.get(id))), x0 = Math.min(...all.map((b) => b[0])), z0 = Math.min(...all.map((b) => b[2])), wide = Math.max(...all.map((b) => b[1])) - x0;
    for (const id of mine) { const t = spot.get(id); t.x += right - x0; t.z -= z0; }
    right += wide + 2;
  }
  return spot;
}

// Who stands with whom, by what touches: [Set of ids]
export function groupsAt(places, spot, ids) {
  const sets = ids.map((id) => new Set([id]));
  for (const l of linksAt(places, spot, ids)) { const a = sets.find((x) => x.has(l.a)), b = sets.find((x) => x.has(l.b)); if (a !== b) { for (const id of b) a.add(id); sets.splice(sets.indexOf(b), 1); } }
  return sets;
}
// A room was let go at t. → the new Map of where everything stands. Close to a wall (or on top of a room) it goes against that wall;
// only the rooms of that scene are in its way, the other scenes make room.
export function settle(places, spot, id, t, near = 0.7) {
  const P = places.get(id), others = [...places.keys()].filter((o) => o !== id && spot.has(o)), boxes = (o) => boxesOf(places.get(o), spot.get(o)), next = new Map(spot);
  const grown = boxesOf(P, t).map(([a, b, c, d]) => [a - near, b + near, c - near, d + near]), done = (to) => next.set(id, to);
  if (!others.some((o) => boxes(o).some((x) => grown.some((b) => hits(b, x))))) return done(t);
  let best = null;
  for (const group of groupsAt(places, spot, others)) {
    const taken = [...group].flatMap(boxes), free = (s) => !boxesOf(P, s).some((b) => taken.some((o) => hits(b, o)));
    for (const o of group) { const A = places.get(o), ta = spot.get(o); for (const a in A.walls) for (const b in P.walls) {
      const p = A.walls[a], q = P.walls[b], base = beside(A, ta, a, P, b, 0); if (quarter(base.r - t.r) !== 0) continue;
      const dir = turned(p.dir, ta.r), want = (t.x - base.x) * dir[0] + (t.z - base.z) * dir[1], most = (p.len + q.len) / 2 - Math.min(MEET + 0.1, p.len, q.len), edge = (p.len - q.len) / 2;
      const even = [0, edge, -edge].sort((x, y) => Math.abs(x - want) - Math.abs(y - want))[0], tries = [Math.abs(even - want) < 0.35 ? even : want];
      for (let k = 0.2; k <= most * 2; k += 0.2) tries.push(want + k, want - k);
      for (const s of tries) { const along = Math.max(-most, Math.min(most, s)), to = beside(A, ta, a, P, b, along); if (!free(to)) continue; const d = Math.hypot(to.x - t.x, to.z - t.z); if (!best || d < best.d) best = { d, to, group }; break; }
    } }
  }
  const clear = (to, list) => { const mine = boxesOf(P, to); return !list.some((o) => boxes(o).some((x) => mine.some((b) => hits(b, x)))); };
  if (!best || (best.d > near * 1.6 && clear(t, others))) return clear(t, others) ? done(t) : null;
  done(best.to);
  if (clear(best.to, others.filter((o) => !best.group.has(o)))) return next;
  const own = [...best.group, id], rest = others.filter((o) => !best.group.has(o)); // the others step aside
  return arrange(places, [...linksAt(places, next, own), ...linksAt(places, next, rest)]);
}

// Every pair that touches, as links
export function linksAt(places, spot, ids = [...places.keys()].filter((id) => spot.has(id))) {
  const out = [];
  ids.forEach((a, i) => { for (const b of ids.slice(i + 1)) { const t = touching(places.get(a), spot.get(a), places.get(b), spot.get(b)); if (t) out.push({ a, as: t.a, b, bs: t.b, shift: t.shift }); } });
  return out;
}
