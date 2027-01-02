// Sitting down and lying down: which pieces are for that, and where exactly. Nothing is said about it in the layout: the seat, its height and
// its back are found in the shapes of the piece, so it works for every chair, whoever made it.
import * as THREE from 'three';
import { surfaces, climbable } from './walk.js';
import { onGround } from './use.js';

const CELL = 0.05, HIPS = 0.43, LONG = 1.28; // how high the little person's seat is when they stand on the ground · how long they are
const SIT = /沙发(?!边|旁|后|桌|几|柜|毯|巾|灯)|椅(?!子?[旁背垫])|凳|榻|坐垫|蒲团|懒人|秋千|床(?!头|边|品|单|幔|帘|尾|上桌)|\b(sofa|couch|chair|armchair|stool|bench|bed|pouf|daybed)\b/i;
const LIE = /沙发(?!边|旁|后|桌|几|柜|毯|巾|灯|椅|凳)|躺椅|榻|吊床|床(?!头|边|品|单|幔|帘|尾|上桌|凳)|\b(sofa|couch|bed|daybed)\b/i;
const known = new WeakMap(); // piece → what was found, as long as it looks the same

// → null, or { sit: true, lie, … } for a piece one can sit on.
export function seatOf(it) {
  if (!['floor', 'top'].includes(it.cat) || it.photo) return null;
  const kind = it.kind, sits = kind ? ['chair', 'sofa', 'bed'].includes(kind) : SIT.test(it.name); if (!sits) return null;
  const s = it.body.getWorldScale(new THREE.Vector3()), key = [it.style, it.redone, s.x, s.y, s.z, it.name, it.body.rotation.x, it.body.rotation.z].join();
  const was = known.get(it); if (was?.key === key) return was.seat;
  const seat = look(it, kind ? kind !== 'chair' : LIE.test(it.name)); known.set(it, { key, seat }); return seat;
}
const frameOf = (it) => { it.group.updateWorldMatrix(true, false); const p = new THREE.Vector3().setFromMatrixPosition(it.group.matrixWorld); return new THREE.Matrix4().makeRotationY(it.room.turn(it)).setPosition(p); };
function look(it, long) {
  const to = frameOf(it).invert(), b = it.room.boxOf(it); if (b.isEmpty()) return null;
  const o = b.clone().applyMatrix4(it.body.matrixWorld).applyMatrix4(to), W = Math.ceil((o.max.x - o.min.x) / CELL), H = Math.ceil((o.max.z - o.min.z) / CELL);
  if (W < 3 || H < 3 || W * H > 20000) return null;
  const X = (i) => o.min.x + (i + 0.5) * CELL, Z = (j) => o.min.z + (j + 0.5) * CELL, top = new Float32Array(W * H).fill(-1);
  // the cells between two edges, each with a point inside; something thinner than a cell, such as the back of a chair, still counts for one
  const span = (a, b, min, n) => { const out = []; for (let i = Math.max(0, Math.ceil((a - min) / CELL - 0.5)); i <= Math.min(n - 1, Math.floor((b - min) / CELL - 0.5)); i++) out.push([i, min + (i + 0.5) * CELL]); return out.length ? out : [[Math.max(0, Math.min(n - 1, Math.floor(((a + b) / 2 - min) / CELL))), (a + b) / 2]]; };
  surfaces(it, (ax, bx, az, bz, fn) => {
    const is = span(ax, bx, o.min.x, W); for (const [j, z] of span(az, bz, o.min.z, H)) for (const [i, x] of is) fn(i, j, x, z);
  }, (i, j, y, up) => { const c = j * W + i; if (up >= 0 && y - o.min.y > top[c]) top[c] = y - o.min.y; }, to);
  // the seat: the level with the most room between one's shins and one's hips
  const bins = new Map(); for (const y of top) if (y > 0.2 && y < 0.85) bins.set(Math.round(y / 0.04), (bins.get(Math.round(y / 0.04)) || 0) + 1);
  let level = 0, most = 0; for (const k of bins.keys()) { const n = [-1, 0, 1].reduce((m, d) => m + (bins.get(k + d) || 0), 0); if (n > most || (n === most && bins.get(k) > bins.get(Math.round(level / 0.04)))) { most = n; level = k * 0.04; } }
  if (most * CELL * CELL < 0.05) return null;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, sum = 0, n = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const y = top[j * W + i]; if (Math.abs(y - level) > 0.07) continue; x0 = Math.min(x0, X(i)); x1 = Math.max(x1, X(i)); z0 = Math.min(z0, Z(j)); z1 = Math.max(z1, Z(j)); sum += y; n++; }
  // what rises around it: how much on each side
  const rise = { west: 0, east: 0, north: 0, south: 0 }, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const y = top[j * W + i] - level; if (y < 0.12) continue;
    const dx = (X(i) - mx) / Math.max(0.1, x1 - x0), dz = (Z(j) - mz) / Math.max(0.1, z1 - z0);
    rise[Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'east' : 'west') : dz > 0 ? 'south' : 'north'] += Math.min(y, 0.6);
  }
  const l = Math.max(x1 - x0, z1 - z0) + CELL, w = Math.min(x1 - x0, z1 - z0) + CELL;
  return { sit: true, lie: long && l > 1.05 && w > 0.4, bed: long && w > 0.75, x0: x0 - CELL / 2, x1: x1 + CELL / 2, z0: z0 - CELL / 2, z1: z1 + CELL / 2, y: o.min.y + sum / n, rise };
}

const DIR = { west: [-1, 0], east: [1, 0], north: [0, -1], south: [0, 1] }, FAR = { west: 'east', east: 'west', north: 'south', south: 'north' };
const mid = (a, b, v, m) => (b - a <= m * 2 ? (a + b) / 2 : Math.max(a + m, Math.min(b - m, v)));
// Where one is on it: { at: [x, z, y], r }. how: 'sit' | 'sleep'; tap: the point that was tapped; from: where one comes from (both in the world);
// free(x, z): can one stand there?
export function restOn(it, how, tap, from, free = () => true) {
  const s = seatOf(it), frame = frameOf(it), back = frame.clone().invert(), t = tap.clone().applyMatrix4(back), f = from.clone().applyMatrix4(back), turn = it.room.turn(it);
  const world = (x, y, z, dir) => { const p = new THREE.Vector3(x, y, z).applyMatrix4(frame), r = turn + dir; return { at: [p.x, p.z, p.y], r: Math.atan2(Math.sin(r), Math.cos(r)) }; };
  const alongX = s.x1 - s.x0 > s.z1 - s.z0, sides = Object.keys(DIR), high = (list) => list.reduce((a, b) => (s.rise[b] > s.rise[a] ? b : a));
  if (how === 'sleep') { // along the longer side, the head where the headboard or the pillows are
    const head = high(alongX ? ['west', 'east'] : ['north', 'south']), [dx, dz] = DIR[head], end = head === 'west' ? s.x0 : head === 'east' ? s.x1 : head === 'north' ? s.z0 : s.z1, len = Math.min(LONG, (alongX ? s.x1 - s.x0 : s.z1 - s.z0));
    const x = alongX ? end - dx * len : mid(s.x0, s.x1, t.x, 0.32), z = alongX ? mid(s.z0, s.z1, t.z, 0.32) : end - dz * len;
    return world(x, s.y + 0.02, z, Math.atan2(-dx, -dz));
  }
  let face;
  if (s.bed) { // on the edge, on the side one tapped, not where the headboard is
    const head = s.rise[high(sides)] > 0.5 ? high(sides) : '', far = { west: t.x - s.x0, east: s.x1 - t.x, north: t.z - s.z0, south: s.z1 - t.z };
    const beside = (d) => { const [x, z] = DIR[d], p = new THREE.Vector3(x > 0 ? s.x1 + 0.3 : x < 0 ? s.x0 - 0.3 : mid(s.x0, s.x1, t.x, 0.3), 0, z > 0 ? s.z1 + 0.3 : z < 0 ? s.z0 - 0.3 : mid(s.z0, s.z1, t.z, 0.3)).applyMatrix4(frame); return free(p.x, p.z); };
    const some = sides.filter((d) => d !== head), open = some.filter(beside);
    face = (open.length ? open : some).reduce((a, b) => (far[b] < far[a] ? b : a));
  } else if (s.rise[high(sides)] > 0.35) face = FAR[high(sides)]; // away from the back
  else { const dx = f.x - (s.x0 + s.x1) / 2, dz = f.z - (s.z0 + s.z1) / 2; face = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'east' : 'west') : dz > 0 ? 'south' : 'north'; } // a stool: towards where one came from
  const [dx, dz] = DIR[face], deep = dx ? s.x1 - s.x0 : s.z1 - s.z0, edge = { west: s.x0, east: s.x1, north: s.z0, south: s.z1 }[face], inset = Math.min(0.26, deep / 2 + 0.03);
  return world(dx ? edge - dx * inset : mid(s.x0, s.x1, t.x, 0.22), s.y - HIPS, dz ? edge - dz * inset : mid(s.z0, s.z1, t.z, 0.22), Math.atan2(dx, dz));
}
// Where one uses a piece that is not sat on (use.js): in front of it, on the floor, turned towards it. What stands on something is used from beside that.
// free(x, z, y) → how high one stands there, or null. → { at, r } | null
export function besideOf(it, use, tap, from, free) {
  let base = it; while (base.parent && !climbable(base.parent)) base = base.parent;
  const frame = frameOf(base), back = frame.clone().invert(), turn = base.room.turn(base), boxIn = (p) => p.room.boxOf(p).clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(back, p.body.matrixWorld));
  const b = boxIn(base), mine = boxIn(it); if (b.isEmpty() || mine.isEmpty()) return null;
  const t = tap.clone().applyMatrix4(back), f = from.clone().applyMatrix4(back), c = mine.getCenter(new THREE.Vector3()), y = base.cat === 'wall' ? from.y : frameOf(base).elements[13];
  const far = use === 'look' ? [0.9, 0.7, 0.5, 0.35, 0.25, 1.2] : [0.2, 0.25, 0.3, 0.35, 0.4, 0.5, 0.6, 0.75], front = base === it && !onGround(use), seen = [];
  for (const [side, [dx, dz]] of Object.entries(DIR)) {
    if (base.cat === 'wall' && side !== 'south') continue;
    const lo = dx ? b.min.z : b.min.x, hi = dx ? b.max.z : b.max.x, want = base === it ? (dx ? t.z : t.x) : dx ? c.z : c.x, edge = { west: b.min.x, east: b.max.x, north: b.min.z, south: b.max.z }[side];
    for (const off of [0, 0.4, -0.4, 0.8, -0.8]) {
      const u = mid(lo, hi, want, 0.15) + off; if (off && (u < lo - 0.1 || u > hi + 0.1)) continue;
      const x = dx ? edge : u, z = dx ? u : edge, p = [x + dx * 0.3, z + dz * 0.3], near = base === it ? Math.hypot(p[0] - f.x, p[1] - f.z) : Math.hypot(p[0] - c.x, p[1] - c.z) * 3;
      seen.push({ x, z, dx, dz, u, score: near * 0.1 + Math.abs(off) + (front && side !== 'south' ? 5 : 0) + (front && side === 'north' ? 5 : 0) });
    }
  }
  const heart = new THREE.Vector3(c.x, 0, c.z).applyMatrix4(frame);
  for (const s of seen.sort((p, q) => p.score - q.score)) for (const d of far) {
    const p = new THREE.Vector3(s.x + s.dx * d, 0, s.z + s.dz * d).applyMatrix4(frame), h = free(p.x, p.z, y, [heart.x, heart.z]); if (h == null) continue;
    const face = base === it && front ? turn + Math.atan2(-s.dx, -s.dz) : Math.atan2(heart.x - p.x, heart.z - p.z);
    return { at: [p.x, p.z, h - (onGround(use) ? HIPS - 0.05 : 0)], r: Math.atan2(Math.sin(face), Math.cos(face)) };
  }
  return null;
}
