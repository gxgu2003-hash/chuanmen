// More than one floor. A floor is a scene of its own that says which one it stands on (content.js: scenes.list[].on), so it has its own
// furniture, posts and privacy. One floor is on show at a time, as in most building games: from upstairs the floors below are seen as
// the house one stands on (joined.js: stack), from below the stairs lead up. Here: the numbers, the hole in the floor, the railing.
import { B, shadows } from './kit.js';

export const MAX_FLOORS = 3;
export const STEPS = 2.5;  // the height the stairs are drawn with (furniture.js); room.js stretches them to the next floor
const SLAB = 0.3;          // between a ceiling and the floor above it
export const riseOf = (plan, size) => plan.bounds(size).h + SLAB;
const r3 = (v) => Math.round(v * 1000) / 1000;

// What is left of a rectangle [x0, x1, z0, z1] around the holes in it.
export function around(rect, holes) {
  let out = [rect];
  for (const h of holes) out = out.flatMap(([x0, x1, z0, z1]) => {
    const a = Math.max(x0, h.x0), b = Math.min(x1, h.x1), c = Math.max(z0, h.z0), d = Math.min(z1, h.z1);
    if (b - a < 0.001 || d - c < 0.001) return [[x0, x1, z0, z1]];
    return [[x0, x1, z0, c], [x0, x1, d, z1], [x0, a, c, d], [b, x1, c, d]].filter((r) => r[1] - r[0] > 0.001 && r[3] - r[2] > 0.001);
  });
  return out;
}
// Where the stairs of a room come up: { x0, x1, z0, z1, out: the side one steps off at }. box: their footprint; turn: which way they stand.
export function holeOf(box, turn) {
  const x = -Math.sin(turn), z = -Math.cos(turn);
  return { x0: r3(box[0] - 0.04), x1: r3(box[1] + 0.04), z0: r3(box[2] - 0.04), z1: r3(box[3] + 0.04), out: Math.abs(x) > Math.abs(z) ? (x > 0 ? 'east' : 'west') : z > 0 ? 'south' : 'north' };
}
export function drawRails(g, holes, s) {
  g.traverse((o) => { if (o.userData.baked) o.geometry.dispose(); }); g.clear();
  const wood = '#8a5a3b';
  for (const h of holes) {
    const sides = { north: [h.x0, h.z0, h.x1, h.z0, h.z0], south: [h.x0, h.z1, h.x1, h.z1, s.l - h.z1], west: [h.x0, h.z0, h.x0, h.z1, h.x0], east: [h.x1, h.z0, h.x1, h.z1, s.w - h.x1] };
    for (const [id, [x0, z0, x1, z1, gap]] of Object.entries(sides)) {
      if (id === h.out || gap < 0.12) continue; // the way off the stairs, or the wall is there
      const along = x1 > x0, len = along ? x1 - x0 : z1 - z0, n = Math.max(2, Math.round(len / 0.14));
      B(g, along ? len + 0.05 : 0.05, 0.05, along ? 0.05 : len + 0.05, wood, (x0 + x1) / 2, 0.85, (z0 + z1) / 2, 0.008);
      for (let i = 0; i <= n; i++) B(g, i % n ? 0.022 : 0.05, 0.86, i % n ? 0.022 : 0.05, wood, x0 + ((x1 - x0) * i) / n, 0, z0 + ((z1 - z0) * i) / n, 0);
    }
  }
  shadows(g);
}
// The flat roof a floor stands on: covers the house below from its walls up to the next floor, with the hole for the stairs.
export function drawLid(g, plan, size, holes) {
  const low = plan.eaves ? plan.eaves(size) : plan.bounds(size).h, top = riseOf(plan, size) - 0.01;
  for (const { shape } of plan.flat(size).rooms) {
    const xs = shape.map((p) => p[0]), zs = shape.map((p) => p[1]);
    for (const [x0, x1, z0, z1] of around([Math.min(...xs) - 0.14, Math.max(...xs) + 0.14, Math.min(...zs) - 0.14, Math.max(...zs) + 0.14], holes)) B(g, x1 - x0, top - low, z1 - z0, plan.roof ? '#6e4c36' : '#cbbda5', (x0 + x1) / 2, low, (z0 + z1) / 2, 0);
  }
}
