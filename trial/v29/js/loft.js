// A loft: a floor of its own inside the room, in whatever shape somebody drew (编辑房间 → 房间 → 阁楼), with stairs at one of its edges. Only the numbers:
// furniture.js builds it, room-editor.js lets one draw it. bun test/loft.js
// { h: how high one stands on it, shape: [[x0, x1, z0, z1] …] seen from its middle, stairs: { x, z, dir, way } }. dir: where the stairs leave the edge:
// 0 +z, 1 +x, 2 -z, 3 -x · way: 'out' straight ahead, 'left' | 'right' along the edge after a small landing, 'ladder'.
// The first lofts were { w, d, h, way: 'stairs' | 'ladder', side: 'right' | 'left' | 'end' }; loftOf still reads them.
import { around } from './floors.js';

export const WIDE = 0.64, LADDER = 0.5, LOW = 1.35, HIGH = 2.6, WAYS = ['out', 'left', 'right', 'ladder'];
const r3 = (v) => Math.round(v * 1000) / 1000, num = (v, d, a, b) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d);
export const OUT = [[0, 1], [1, 0], [0, -1], [-1, 0]], ALONG = [[1, 0], [0, -1], [-1, 0], [0, 1]]; // outwards, and what is 'right' of it when dir turns the drawing (rotation.y = dir * 90°)

export function loftOf(a = {}) {
  const h = r3(num(a?.h, 1.9, LOW, HIGH)), list = (Array.isArray(a?.shape) ? a.shape : []).slice(0, 40).filter((q) => Array.isArray(q) && q.length === 4 && q.every((v) => Number.isFinite(v) && Math.abs(v) < 20) && q[1] - q[0] > 0.02 && q[3] - q[2] > 0.02);
  if (list.length) {
    const s = a.stairs || {}, shape = tidy(list), way = WAYS.includes(s.way) ? s.way : 'out';
    return { h, shape, stairs: onEdge(shape, { x: num(s.x, 0, -20, 20), z: num(s.z, 0, -20, 20), dir: [0, 1, 2, 3].includes(s.dir) ? s.dir : null, way }) };
  }
  const w = num(a?.w, 2.4, 1.2, 6) / 2, d = num(a?.d, 1.6, 0.9, 5) / 2, way = a?.way === 'ladder' ? 'ladder' : 'out', side = a?.side, k = WIDE / 2 + 0.02;
  return { h, shape: [[r3(-w), r3(w), r3(-d), r3(d)]], stairs: side === 'end' ? { x: r3(w), z: r3(d - k), dir: 1, way } : { x: r3(side === 'left' ? k - w : w - k), z: r3(d), dir: 0, way } };
}

/* ---------------- shapes: pieces that do not lie over each other ---------------- */
const lines = (shape, k) => [...new Set(shape.flatMap((q) => [r3(q[k]), r3(q[k + 1])]))].sort((a, b) => a - b).filter((v, i, all) => !i || v - all[i - 1] > 0.004);
const isIn = (shape, x, z) => shape.some((q) => x > q[0] && x < q[1] && z > q[2] && z < q[3]);
export function tidy(shape) { // the same shape in as few pieces as is easy
  const X = lines(shape, 0), Z = lines(shape, 2), on = Z.slice(1).map((z1, j) => X.slice(1).map((x1, i) => isIn(shape, (X[i] + x1) / 2, (Z[j] + z1) / 2))), out = [];
  on.forEach((row, j) => row.forEach((_, i) => {
    if (!on[j][i]) return; let a = i, b = j; while (on[j][a + 1]) a++;
    while (on[b + 1]?.slice(i, a + 1).every(Boolean)) b++;
    for (let q = j; q <= b; q++) for (let p = i; p <= a; p++) on[q][p] = false;
    out.push([X[i], X[a + 1], Z[j], Z[b + 1]]);
  }));
  return out;
}
export const withPiece = (shape, r) => tidy([...shape, ...around(r, shape.map(([x0, x1, z0, z1]) => ({ x0, x1, z0, z1 })))]);
export const without = (shape, [x0, x1, z0, z1]) => tidy(shape.flatMap((q) => around(q, [{ x0, x1, z0, z1 }])));
export const areaOf = (shape) => shape.reduce((n, q) => n + (q[1] - q[0]) * (q[3] - q[2]), 0);
export const boxOf = (shape) => [Math.min(...shape.map((q) => q[0])), Math.max(...shape.map((q) => q[1])), Math.min(...shape.map((q) => q[2])), Math.max(...shape.map((q) => q[3]))];
export const touches = (p, q) => { const x = Math.min(p[1], q[1]) - Math.max(p[0], q[0]), z = Math.min(p[3], q[3]) - Math.max(p[2], q[2]); return (x > 0.15 && z > -0.02) || (z > 0.15 && x > -0.02); }; // one can walk from the one to the other
export function parts(shape) { // what hangs together, the biggest first
  const left = [...shape], out = [];
  while (left.length) { const own = [left.shift()]; for (const q of own) for (let i = left.length; i--;) if (touches(q, left[i])) own.push(...left.splice(i, 1)); out.push(own); }
  return out.sort((a, b) => areaOf(b) - areaOf(a));
}
// Its edges, each as long as it goes: { dir, at: where the line lies, u0, u1: from and to along it }
export function edgesOf(shape) {
  const X = lines(shape, 0), Z = lines(shape, 2), out = [], on = (i, j) => i >= 0 && j >= 0 && i < X.length - 1 && j < Z.length - 1 && isIn(shape, (X[i] + X[i + 1]) / 2, (Z[j] + Z[j + 1]) / 2);
  const run = (dir, at, U, is) => { let e = null; for (let k = 0; k < U.length - 1; k++) if (is(k)) { if (e) e.u1 = U[k + 1]; else out.push(e = { dir, at, u0: U[k], u1: U[k + 1] }); } else e = null; };
  Z.forEach((z, j) => { run(0, z, X, (i) => on(i, j - 1) && !on(i, j)); run(2, z, X, (i) => on(i, j) && !on(i, j - 1)); });
  X.forEach((x, i) => { run(1, x, Z, (j) => on(i - 1, j) && !on(i, j)); run(3, x, Z, (j) => on(i, j) && !on(i - 1, j)); });
  return out;
}

/* ---------------- stairs ---------------- */
const need = (way) => (way === 'ladder' ? LADDER : WIDE) + 0.04;
const place = (e, u, way) => { const k = need(way) / 2, v = r3(e.u1 - e.u0 < k * 2 ? (e.u0 + e.u1) / 2 : Math.max(e.u0 + k, Math.min(e.u1 - k, u))); return { ...(e.dir % 2 ? { x: r3(e.at), z: v } : { x: v, z: r3(e.at) }), dir: e.dir, way }; };
// The place at an edge nearest to where they are wanted; an edge looking the same way wins.
export function onEdge(shape, s) {
  const all = edgesOf(shape), fits = all.filter((e) => e.u1 - e.u0 >= need(s.way) - 0.001); let best = null;
  for (const e of fits.length ? fits : all) { const p = place(e, e.dir % 2 ? s.z : s.x, s.way), d = Math.hypot(p.x - s.x, p.z - s.z) + (s.dir == null || s.dir === e.dir ? 0 : 0.3); if (!best || d < best.d - 1e-6) best = { d, p }; }
  return best.p;
}
export function stepsOf(h, way) { const steep = way === 'ladder', n = Math.max(5, Math.round(h / (steep ? 0.24 : 0.21))); return { steep, n, rise: h / n, run: steep ? 0.09 : 0.19, wide: steep ? LADDER : WIDE }; }
// From above: the floor they take, [x0, x1, z0, z1], where one steps on, and the edges of the steps, seen from the middle of the loft.
export function stairPlan({ h, stairs: s }) {
  const { n, run, wide } = stepsOf(h, s.way), k = wide / 2, side = s.way === 'right' ? 1 : s.way === 'left' ? -1 : 0, long = side ? k + run * (n - 2) : run * (n - 1), o = OUT[s.dir], a = ALONG[s.dir];
  const P = (u, v) => [r3(s.x + a[0] * u + o[0] * v), r3(s.z + a[1] * u + o[1] * v)], box = (u0, u1, v0, v1) => { const p = P(u0, v0), q = P(u1, v1); return [Math.min(p[0], q[0]), Math.max(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[1], q[1])]; }, steps = [];
  if (side) for (let i = 0; i <= n - 2; i++) steps.push([P(side * (k + run * i), 0), P(side * (k + run * i), wide)]); else for (let i = 0; i < n; i++) steps.push([P(-k, run * i), P(k, run * i)]);
  return { box: side ? box(-k * side, long * side, 0, wide) : box(-k, k, 0, long), foot: side ? box(long * side, (long + 0.4) * side, 0, wide) : box(-k, k, long, long + 0.4), steps, arrow: side ? [P(0, k), P(side * long, k)] : [P(0, 0), P(0, long)] };
}
const over = (a, b) => Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[2], b[2]));
// Where the stairs cover the least. room: [x0, x1, z0, z1] · things, doors: rectangles, all seen as the shape is · way: only this one
export function bestStairs(shape, h, room, things = [], doors = [], way = null) {
  let best = null; const edges = edgesOf(shape);
  for (const w of way ? [way] : WAYS) for (const e of edges) {
    const k = need(w) / 2; if (e.u1 - e.u0 < k * 2 - 0.001) continue;
    for (let i = 0; i <= 4; i++) {
      const stairs = place(e, e.u0 + k + ((e.u1 - e.u0 - k * 2) * i) / 4, w), { box, foot } = stairPlan({ h, stairs }), all = [Math.min(box[0], foot[0]), Math.max(box[1], foot[1]), Math.min(box[2], foot[2]), Math.max(box[3], foot[3])];
      const out = Math.max(0, room[0] - all[0]) + Math.max(0, all[1] - room[1]) + Math.max(0, room[2] - all[2]) + Math.max(0, all[3] - room[3]);
      const score = out * 8 + shape.reduce((n, q) => n + over(all, q) * 9, 0) + things.reduce((n, t) => n + over(all, t) * 5, 0) + doors.reduce((n, d) => n + over(all, d) * 6, 0) + { out: 0, left: 0.12, right: 0.12, ladder: 0.8 }[w] + (i % 4 ? 0.05 : 0);
      if (!best || score < best.score - 1e-9) best = { score, stairs };
    }
  }
  return best?.stairs || onEdge(shape, { ...place(edges[0], edges[0].u0, way || 'ladder') });
}
// Shapes to begin with, along the walls of a room: 'one' | 'corner' | 'ring'
export function readyShape(kind, [x0, x1, z0, z1]) {
  const w = x1 - x0, l = z1 - z0, d = r3(Math.min(1.5, l * 0.42)), e = r3(Math.min(1.3, w * 0.3)), top = [x0, x1, z0, z0 + d];
  if (kind === 'one') return [w >= l ? [x0, r3(x0 + Math.min(w, Math.max(2.4, w * 0.6))), z0, z0 + d] : [x0, x1, z0, z0 + d]];
  const left = [x0, x0 + e, z0 + d, r3(z0 + l * 0.8)];
  return kind === 'corner' ? [top, left] : [top, left, [x1 - e, x1, z0 + d, r3(z0 + l * 0.8)]];
}
// Seen from the middle of the loft ↔ seen from the room. at: { x, z, r }, r in quarters of a turn.
const quarters = (r) => ((Math.round((r || 0) / (Math.PI / 2)) % 4) + 4) % 4;
export function inRoom(loft, at) {
  const t = quarters(at.r), s = [0, 1, 0, -1][t], c = [1, 0, -1, 0][t], P = (x, z) => [r3(at.x + x * c + z * s), r3(at.z - x * s + z * c)];
  const box = ([x0, x1, z0, z1]) => { const p = P(x0, z0), q = P(x1, z1); return [Math.min(p[0], q[0]), Math.max(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[1], q[1])]; }, [x, z] = P(loft.stairs.x, loft.stairs.z);
  return { h: loft.h, shape: loft.shape.map(box), stairs: { x, z, dir: (loft.stairs.dir + t) % 4, way: loft.stairs.way } };
}
export function toPiece({ h, shape, stairs }) { // what is kept: its middle, and the rest seen from there
  const b = boxOf(shape), x = r3((b[0] + b[1]) / 2), z = r3((b[2] + b[3]) / 2);
  return { x, z, y: 0, r: 0, h, shape: shape.map((q) => [r3(q[0] - x), r3(q[1] - x), r3(q[2] - z), r3(q[3] - z)]), stairs: { ...stairs, x: r3(stairs.x - x), z: r3(stairs.z - z) } };
}
