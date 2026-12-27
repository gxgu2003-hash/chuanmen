// The size of the house: seven numbers (metres) I can change in 编辑房间, and what follows from them.
// The plan stays the same: bedroom in front; kitchen (west) and bathroom (east) behind it; every corner square.
// Pure calculation, no 3D: world.js builds the walls and floors from it, the editor moves the furniture with it.
import { T } from './walls.js';

//   w, l  bedroom width and length · k, b  kitchen and bathroom width · d  length of both · h  wall height · p  roof peak
export const ORIGINAL = { w: 3.48, l: 4.41, k: 1.74, b: 2.32, d: 2.05, h: 2.04, p: 2.6 };
const RANGE = { w: [2.4, 5], l: [2.8, 6.5], k: [1.1, 3.2], b: [1.2, 3.5], d: [1.4, 4], h: [1.8, 3.2], p: [1.9, 4] };
const MAX_E = 5.3; // the studio stands further east
const DOORWAY = 0.9; // the bathroom door needs this much wall between bedroom and bathroom

const r3 = (v) => Math.round(v * 1000) / 1000;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// What one number may be, given the others.
export function limits(s, key) {
  let [a, b] = RANGE[key];
  if (key === 'w') a = Math.max(a, s.k + DOORWAY);
  if (key === 'k') b = Math.min(b, s.w - DOORWAY, MAX_E - s.b);
  if (key === 'b') b = Math.min(b, MAX_E - s.k);
  if (key === 'h') b = Math.min(b, s.p - 0.1);
  if (key === 'p') a = Math.max(a, s.h + 0.1);
  return [r3(a), r3(b)];
}
export function cleanSize(size) {
  const s = { ...ORIGINAL };
  if (size && typeof size === 'object') for (const k in RANGE) if (Number.isFinite(size[k])) s[k] = r3(clamp(size[k], ...RANGE[k]));
  for (const k of ['w', 'k', 'b', 'p']) s[k] = clamp(s[k], ...limits(s, k));
  return s;
}
export const sameSize = (a, b) => Object.keys(ORIGINAL).every((k) => Math.abs(a[k] - b[k]) < 0.0005);

export const eastOf = (s) => s.k + s.b;                 // inner east face of the bathroom
export const widest = (s) => Math.max(s.w, eastOf(s));
export const lengthOf = (s) => s.l + s.d;
export const ridgeX = (s) => s.w / 2;

// Every wall as a line from a to b, seen from the rooms it closes (center), with its height along the way.
// Openings are measured from a, so a wall keeps its start when the house changes.
export function wallSpecs(s) {
  const e = T / 2, E = eastOf(s), L = lengthOf(s), rx = ridgeX(s), wide = E >= s.w; // wide: the bathroom sticks out to the east
  const gable = (u) => {
    const x = u - e;
    if (x <= rx) return s.h + (s.p - s.h) * Math.max(0, (x + e) / (rx + e));
    return s.h + (s.p - s.h) * Math.max(0, (s.w + e - x) / (s.w + e - rx));
  };
  const flat = () => s.h, corner = wide ? s.l - e : s.l + e; // where the bedroom's east wall meets the bathroom's
  const bed = [s.w / 2, s.l / 2], bath = [s.k + s.b / 2, s.l + s.d / 2];
  return {
    north: { a: [-e, -e], b: [s.w + e, -e], center: bed, top: gable },
    west: { a: [-e, -e], b: [-e, L + e], center: bed, top: flat },
    south: { a: [-e, L + e], b: [E + e, L + e], center: bed, top: gable },
    east: { a: [s.w + e, -e], b: [s.w + e, corner], center: bed, top: flat },
    step: wide ? { a: [s.w + e, corner], b: [E + e, corner], center: bath, top: flat } : { a: [E + e, corner], b: [s.w + e, corner], center: bed, top: flat },
    bath: { a: [E + e, corner], b: [E + e, L + e], center: bath, top: flat },
    inner: { a: [s.k, s.l], b: [Math.min(s.w, E) + e, s.l], center: bath, top: flat },
    part: { a: [s.k + 0.03, s.l], b: [s.k + 0.03, L], center: bath, top: flat }, // between kitchen and bathroom
  };
}

/* ---------------- from one size to another ---------------- */
// Along the west wall the kitchen starts after the bedroom, along the south wall the bathroom after the kitchen:
// what hangs in the second room moves when the first one grows.
export function shiftU(wall, u, from, to) {
  if (wall === 'west' && u > from.l + T / 2) return u + to.l - from.l;
  if (wall === 'south' && u > from.k + T / 2) return u + to.k - from.k;
  return u;
}
const rooms = (s) => ({ bed: [0, s.w, 0, s.l], kitchen: [0, s.k, s.l, lengthOf(s)], bath: [s.k, eastOf(s), s.l, lengthOf(s)] });
const roomAt = (x, z, s) => (z < s.l ? 'bed' : x < s.k ? 'kitchen' : 'bath');

// How far something with the footprint [x0, x1, z0, z1] moves: along with the wall it stands against,
// otherwise it stays where it is in its room; and never out of the room.
const NEAR = 0.25;
export function shiftBox([x0, x1, z0, z1], from, to) {
  const name = roomAt((x0 + x1) / 2, (z0 + z1) / 2, from), a = rooms(from)[name], b = rooms(to)[name];
  const axis = (lo, hi, A0, A1, B0, B1) => {
    const gapLo = lo - A0, gapHi = A1 - hi;
    let by = gapHi < NEAR && gapHi < gapLo ? B1 - A1 : B0 - A0;
    const over = hi + by - (B1 + Math.max(0, -gapHi)); // what already stuck out a little may keep doing so
    if (over > 0) by -= over;
    const under = B0 - Math.max(0, -gapLo) - (lo + by);
    if (under > 0) by += under;
    return by;
  };
  return [r3(axis(x0, x1, a[0], a[1], b[0], b[1])), r3(axis(z0, z1, a[2], a[3], b[2], b[3]))];
}
