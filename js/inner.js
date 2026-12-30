// Walls of the owner's own inside a room (编辑房间 → 墙和楼层). Pure calculation: room.js builds them, room-editor.js moves them.
// inner = [{ id, a: [x, z], b: [x, z], half }], measured inside the room; they may stand at any angle and have doors and windows.
const r3 = (v) => Math.round(v * 1000) / 1000;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const MAX_INNER = 12, SHORTEST = 0.3;
const point = (p, b) => (Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? [r3(clamp(p[0], b.x0, b.x1)), r3(clamp(p[1], b.z0, b.z1))] : null);
export const lengthOf = (i) => Math.hypot(i.b[0] - i.a[0], i.b[1] - i.a[1]);

// What a layout says about them, checked: somebody else wrote it.
export function cleanInner(list, bounds) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).filter((i) => i && !i.gone && /^in-[a-z0-9-]{1,24}$/.test(i.id) && !seen.has(i.id) && seen.add(i.id)).slice(0, MAX_INNER)
    .map((i) => ({ id: i.id, a: point(i.a, bounds), b: point(i.b, bounds), half: !!i.half })).filter((i) => i.a && i.b && lengthOf(i) >= SHORTEST - 0.001);
}
// The room changes size: every end goes with the wall it stands at. shift(x, z) → [dx, dz]. A straight wall stays straight.
export function moveInner(i, shift) {
  const go = ([x, z]) => { const [dx, dz] = shift(x, z); return [r3(x + dx), r3(z + dz)]; }, a = go(i.a), b = go(i.b);
  for (const k of [0, 1]) if (Math.abs(i.a[k] - i.b[k]) < 0.002) b[k] = a[k];
  return { id: i.id, a, b };
}
// Does the way from p to q go through this wall (not through one of its doors)?
export function crosses(w, p, q, openings = []) {
  const [ax, az] = w.a, [dx, dz] = w.dir, side = ([x, z]) => (x - ax) * dz - (z - az) * dx, along = ([x, z]) => (x - ax) * dx + (z - az) * dz;
  const s = side(p), t = side(q);
  if (s * t >= 0) return false;
  const u = along(p) + ((along(q) - along(p)) * s) / (s - t);
  return u > 0 && u < w.len && !openings.some((o) => o.wall === w.id && !o.off && o.kind === 'door' && Math.abs(o.u - u) < o.w / 2);
}
// A first place: across the main room, as near to its middle as the furniture allows. taken: [[x0, x1, z0, z1]] of what stands there.
export function firstPlace([x0, x1, z0, z1], taken) {
  let best = null;
  for (const axis of [0, 1]) for (let k = 0.25; k <= 0.751; k += 0.025) {
    const at = axis ? x0 + (x1 - x0) * k : z0 + (z1 - z0) * k, long = axis ? z1 - z0 : x1 - x0, short = axis ? x1 - x0 : z1 - z0;
    const hit = taken.reduce((n, t) => { const [lo, hi, from, to] = axis ? t : [t[2], t[3], t[0], t[1]]; return n + (at > lo - 0.05 && at < hi + 0.05 ? to - from : 0); }, 0);
    const score = hit * 3 + Math.abs(k - 0.5) * 2 + (long > short + 0.2 ? 0.4 : 0);
    if (!best || score < best.score) best = { score, a: axis ? [r3(at), z0] : [x0, r3(at)], b: axis ? [r3(at), z1] : [x1, r3(at)] };
  }
  return best;
}
// An end that is being pulled: it catches on the walls of the room and on the other inner walls, and the wall likes to be straight.
export function pullEnd(p, fixed, walls, own, T) {
  let [x, z] = p;
  const dx = Math.abs(x - fixed[0]), dz = Math.abs(z - fixed[1]);
  if (dz < dx * 0.1) z = fixed[1]; else if (dx < dz * 0.1) x = fixed[0];
  for (const w of walls) {
    if (w.id === own || !w.group.visible) continue;
    const u = (x - w.a[0]) * w.dir[0] + (z - w.a[1]) * w.dir[1], n = [-w.dir[1], w.dir[0]], off = (x - w.a[0]) * n[0] + (z - w.a[1]) * n[1];
    if (u < -0.05 || u > w.len + 0.05 || Math.abs(off) > 0.18) continue;
    const to = (off < 0 ? -1 : 1) * T / 2, vx = x - fixed[0], vz = z - fixed[1], along = vx * n[0] + vz * n[1];
    if (Math.abs(along) < 0.05) continue;
    const k = (to - off) / along; // along the wall itself, so it stays straight
    if (Math.abs(k) < 0.4) { x += vx * k; z += vz * k; }
  }
  return [r3(x), r3(z)];
}
