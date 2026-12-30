// The size of the house: seven numbers (metres) I can change in 编辑房间, and what follows from them.
// The plan stays the same: bedroom in front; kitchen (west) and bathroom (east) behind it; every corner square.
// Pure calculation, no 3D: world.js builds the walls and floors from it, the editor moves the furniture with it.
// At the end: the plans. room.js and the editor know a scene (home, garden, studio, office) only through its plan.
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
export function shiftBox(box, from, to) {
  const name = roomAt((box[0] + box[1]) / 2, (box[2] + box[3]) / 2, from);
  return shiftIn(box, rooms(from)[name], rooms(to)[name]);
}
export function shiftIn([x0, x1, z0, z1], a, b) { // a, b: the room before and after, [x0, x1, z0, z1]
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

/* ---------------- plans ---------------- */
// { original, clean, same, limits, specs, shiftU, shiftBox }  its size (see above)
// extent(size) → [west to east, north to south]
// bounds(size) → { x0, x1, z0, z1, h }  how far things can be moved · ground(x, z)  the floor there · put  where a new piece lands
// flat(size), side(size)  the drawings of the 2D view (room-plan.js): { box: [x0, x1, y0, y1], rooms, edges, dims }.
//   An edge goes from a to b; move says which way it is dragged and what that adds to which numbers (anchor: it lies at the
//   origin, so the rest moves instead); key: the number that is its own length; out: on which side its length is written.
//   dims: where each number is measured. From the side, y goes down on paper: heights are negative.
// wallNames  what the editor calls the walls (no doors and windows where `fixed`)
const flat0 = () => 0;
export const rect = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
export const mid = (x0, x1, z0, z1) => [(x0 + x1) / 2, (z0 + z1) / 2];
function houseFlat(s) {
  const E = eastOf(s), L = lengthOf(s), r = rooms(s), inner = Math.min(s.w, E);
  const edges = [
    { id: 'north', name: '前门那面墙', a: [0, 0], b: [s.w, 0], key: 'w', out: [0, -1], move: { axis: 'z', keys: { l: -1 }, anchor: true } },
    { id: 'west1', name: '卧室西墙', a: [0, 0], b: [0, s.l], key: 'l', out: [-1, 0], move: { axis: 'x', keys: { w: -1, k: -1 }, anchor: true } },
    { id: 'west2', name: '厨房西墙', a: [0, s.l], b: [0, L], key: 'd', out: [-1, 0], move: { axis: 'x', keys: { w: -1, k: -1 }, anchor: true } },
    { id: 'east', name: '卧室东墙', a: [s.w, 0], b: [s.w, s.l], key: 'l', out: [1, 0], move: { axis: 'x', keys: { w: 1 } } },
    { id: 'open', name: '卧室和厨房之间', open: true, a: [0, s.l], b: [s.k, s.l], key: 'k', out: [0, -1], move: { axis: 'z', keys: { l: 1, d: -1 } } },
    { id: 'inner', name: '卧室和卫生间之间', a: [s.k, s.l], b: [inner, s.l], out: [0, -1], move: { axis: 'z', keys: { l: 1, d: -1 } } },
    { id: 'part', name: '厨房和卫生间之间', a: [s.k, s.l], b: [s.k, L], key: 'd', out: [1, 0], move: { axis: 'x', keys: { k: 1, b: -1 } } },
    { id: 'bath', name: '卫生间东墙', a: [E, s.l], b: [E, L], key: 'd', out: [1, 0], move: { axis: 'x', keys: { b: 1 } } },
    { id: 'south1', name: '厨房后墙', a: [0, L], b: [s.k, L], key: 'k', out: [0, 1], move: { axis: 'z', keys: { d: 1 } } },
    { id: 'south2', name: '卫生间后墙', a: [s.k, L], b: [E, L], key: 'b', out: [0, 1], move: { axis: 'z', keys: { d: 1 } } },
  ];
  if (Math.abs(E - s.w) > 0.12) edges.push({ id: 'step', name: '拐角那段墙', a: [inner, s.l], b: [Math.max(s.w, E), s.l], out: [0, E > s.w ? -1 : 1], move: { axis: 'z', keys: { l: 1, d: -1 } } });
  const midZ = s.l + s.d / 2;
  return {
    box: [0, widest(s), 0, L], edges,
    rooms: [['bed', '卧室'], ['kitchen', '厨房'], ['bath', '卫生间']].map(([id, name]) => ({ name, shape: rect(...r[id]), at: mid(...r[id]) })),
    dims: { w: [[0, s.l * 0.45], [s.w, s.l * 0.45]], l: [[s.w * 0.4, 0], [s.w * 0.4, s.l]], k: [[0, midZ], [s.k, midZ]], b: [[s.k, midZ], [E, midZ]], d: [[s.k * 0.5, s.l], [s.k * 0.5, L]] },
  };
}
function houseSide(s) { // seen from the front door
  const x = ridgeX(s);
  const up = { axis: 'y', keys: { h: -1, p: -1 } }, peak = { axis: 'y', keys: { p: -1 } };
  return {
    box: [0, s.w, -s.p, 0], rooms: [{ name: '卧室', shape: [[0, 0], [0, -s.h], [x, -s.p], [s.w, -s.h], [s.w, 0]], at: [x, -s.h / 2] }],
    edges: [
      { id: 'left', name: '西墙', a: [0, 0], b: [0, -s.h], key: 'h', keyName: '墙高', out: [-1, 0], move: up },
      { id: 'right', name: '东墙', a: [s.w, 0], b: [s.w, -s.h], key: 'h', keyName: '墙高', out: [1, 0], move: up },
      { id: 'roof1', name: '屋顶', a: [0, -s.h], b: [x, -s.p], quiet: true, key: 'p', keyName: '屋顶最高处', out: [0, -1], move: peak },
      { id: 'roof2', name: '屋顶', a: [x, -s.p], b: [s.w, -s.h], quiet: true, key: 'p', keyName: '屋顶最高处', out: [0, -1], move: peak },
    ],
    dims: { p: [[x, 0], [x, -s.p]] },
  };
}
export const housePlan = {
  flat: houseFlat, side: houseSide, original: ORIGINAL, clean: cleanSize, same: sameSize, limits, specs: wallSpecs, shiftU, shiftBox,
  extent: (s) => [widest(s), lengthOf(s)], roof: (s, x) => (x > s.w ? s.h : s.p - (s.p - s.h) * Math.min(1, Math.abs(x - ridgeX(s)) / ridgeX(s))), eaves: (s) => s.h,
  bounds: (s) => ({ x0: 0, x1: widest(s), z0: 0, z1: lengthOf(s), h: s.p }), ground: flat0, put: [1.45, 0, 2.4],
  wallNames: { north: '前门那面墙', west: '西墙', east: '东墙', south: '后门那面墙', step: '卫生间北墙', bath: '卫生间东墙', inner: '卫生间隔墙' },
};

const STUDIO = { w: 4.6, d: 4, h: 2.9 }, STUDIO_RANGE = { w: [3, 7], d: [2.6, 6], h: [2.2, 3.6] };
export const studioPlan = {
  flat: (s) => ({
    box: [0, s.w, 0, s.d], rooms: [{ name: '工作室', shape: rect(0, s.w, 0, s.d), at: [s.w / 2, s.d / 2] }],
    edges: [
      { id: 'north', name: '高窗那面墙', a: [0, 0], b: [s.w, 0], key: 'w', out: [0, -1], move: { axis: 'z', keys: { d: -1 }, anchor: true } },
      { id: 'west', name: '西墙', a: [0, 0], b: [0, s.d], key: 'd', out: [-1, 0], move: { axis: 'x', keys: { w: -1 }, anchor: true } },
      { id: 'south', name: '南墙', a: [0, s.d], b: [s.w, s.d], key: 'w', out: [0, 1], move: { axis: 'z', keys: { d: 1 } } },
      { id: 'east', name: '门洞那面墙', a: [s.w, 0], b: [s.w, s.d], key: 'd', out: [1, 0], move: { axis: 'x', keys: { w: 1 } } },
    ],
    dims: { w: [[0, s.d * 0.4], [s.w, s.d * 0.4]], d: [[s.w * 0.4, 0], [s.w * 0.4, s.d]] },
  }),
  side: (s) => ({
    box: [0, s.w, -s.h, 0], rooms: [{ name: '工作室', shape: rect(0, s.w, -s.h, 0), at: [s.w / 2, -s.h / 2] }],
    edges: [
      { id: 'left', name: '西墙', a: [0, 0], b: [0, -s.h], key: 'h', keyName: '墙高', out: [-1, 0], move: { axis: 'y', keys: { h: -1 } } },
      { id: 'right', name: '门洞那面墙', a: [s.w, 0], b: [s.w, -s.h], key: 'h', keyName: '墙高', out: [1, 0], move: { axis: 'y', keys: { h: -1 } } },
      { id: 'top', name: '墙顶', a: [0, -s.h], b: [s.w, -s.h], quiet: true, key: 'h', keyName: '墙高', out: [0, -1], move: { axis: 'y', keys: { h: -1 } } },
    ],
    dims: { h: [[s.w / 2, 0], [s.w / 2, -s.h]] },
  }),
  original: STUDIO,
  clean(size) {
    const s = { ...STUDIO };
    if (size && typeof size === 'object') for (const k in STUDIO) if (Number.isFinite(size[k])) s[k] = r3(clamp(size[k], ...STUDIO_RANGE[k]));
    return s;
  },
  same: (a, b) => Object.keys(STUDIO).every((k) => Math.abs(a[k] - b[k]) < 0.0005),
  limits: (s, key) => STUDIO_RANGE[key],
  specs(s) {
    const e = T / 2, center = [s.w / 2, s.d / 2], top = () => s.h;
    return {
      north: { a: [-e, -e], b: [s.w + e, -e], center, top }, west: { a: [-e, -e], b: [-e, s.d + e], center, top },
      south: { a: [-e, s.d + e], b: [s.w + e, s.d + e], center, top }, east: { a: [s.w + e, -e], b: [s.w + e, s.d + e], center, top },
    };
  },
  shiftU: (wall, u) => u,
  shiftBox: (box, from, to) => shiftIn(box, [0, from.w, 0, from.d], [0, to.w, 0, to.d]),
  bounds: (s) => ({ x0: 0, x1: s.w, z0: 0, z1: s.d, h: s.h }), ground: flat0, put: [2.3, 0, 2.8],
  wallNames: { north: '高窗那面墙', west: '西墙', south: '南墙', east: '门洞那面墙' },
};

// A place whose own size stays as it is.
export const fixedPlan = (bounds, more) => ({
  fixed: true, original: {}, clean: () => ({}), same: () => true, limits: () => [0, 0], specs: () => ({}), shiftU: (w, u) => u, shiftBox: () => [0, 0],
  bounds: () => bounds, ground: flat0, wallNames: {}, ...more,
});
