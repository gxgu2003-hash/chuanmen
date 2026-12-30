// Where a little person can walk: a fine grid over the floor of a place, without walls, furniture and stairwells, and the way from here to there.
import * as THREE from 'three';

const STEP = 0.1, BODY = 0.12, ROUND = 0.05; // ROUND: how near one passes furniture

// rooms: [{ room, bounds: { x0, x1, z0, z1 }, y(x, z) }], the room itself and perhaps its garden · walls: all of them · blocked: holes in the floor
export function floorPlan({ rooms, walls, hole }) {
  const x0 = Math.min(...rooms.map((r) => r.bounds.x0)), x1 = Math.max(...rooms.map((r) => r.bounds.x1)), z0 = Math.min(...rooms.map((r) => r.bounds.z0)), z1 = Math.max(...rooms.map((r) => r.bounds.z1));
  const W = Math.max(1, Math.ceil((x1 - x0) / STEP)), H = Math.max(1, Math.ceil((z1 - z0) / STEP)), free = new Uint8Array(W * H);
  const X = (i) => x0 + (i + 0.5) * STEP, Z = (j) => z0 + (j + 0.5) * STEP;
  const inside = (b, x, z, m = BODY) => x > b.x0 + m && x < b.x1 - m && z > b.z0 + m && z < b.z1 - m;
  const whose = (x, z) => rooms.find((r) => inside(r.bounds, x, z, 0)) || null;
  const nearWall = (x, z) => walls.some((w) => {
    if (!w.a || !w.dir || w.group.visible === false || w.style === 'none') return false;
    const dx = x - w.a[0], dz = z - w.a[1], u = dx * w.dir[0] + dz * w.dir[1], s = Math.abs(dx * w.dir[1] - dz * w.dir[0]);
    if (s > BODY + 0.05 || u < -BODY || u > w.len + BODY) return false;
    return !(w.openings || []).some((o) => o.kind === 'door' && u > o.u0 + BODY * 0.6 && u < o.u1 - BODY * 0.6);
  });
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = X(i), z = Z(j); if (rooms.some((r) => inside(r.bounds, x, z, 0)) && !nearWall(x, z) && !hole(x, z)) free[j * W + i] = 1; }
  const p = new THREE.Vector3(), box = new THREE.Box3();
  for (const { room, y } of rooms) for (const it of room.items.values()) { // what stands on the floor, higher than a rug and lower than a head
    if (it.cat !== 'floor' || !room.shown(it)) continue;
    const own = room.boxOf(it); if (own.isEmpty()) continue;
    it.body.updateWorldMatrix(true, false); box.copy(own).applyMatrix4(it.body.matrixWorld);
    const base = y((box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2);
    if (box.max.y < base + 0.12 || box.min.y > base + 1.05) continue;
    if (box.max.y < base + 0.45 && Math.max(box.max.x - box.min.x, box.max.z - box.min.z) < 0.5) continue; // a basket, a bowl: one steps over it
    const i0 = Math.max(0, Math.floor((box.min.x - BODY - x0) / STEP)), i1 = Math.min(W - 1, Math.ceil((box.max.x + BODY - x0) / STEP)), j0 = Math.max(0, Math.floor((box.min.z - BODY - z0) / STEP)), j1 = Math.min(H - 1, Math.ceil((box.max.z + BODY - z0) / STEP));
    const s = it.body.getWorldScale(new THREE.Vector3()), mx = ROUND / (Math.abs(s.x) || 1), mz = ROUND / (Math.abs(s.z) || 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { it.body.worldToLocal(p.set(X(i), box.min.y, Z(j))); if (p.x > own.min.x - mx && p.x < own.max.x + mx && p.z > own.min.z - mz && p.z < own.max.z + mz) free[j * W + i] = 0; }
  }
  const cell = (x, z) => [Math.floor((x - x0) / STEP), Math.floor((z - z0) / STEP)], ok = (i, j) => i >= 0 && j >= 0 && i < W && j < H && free[j * W + i] === 1;
  const open = (x, z) => ok(...cell(x, z));
  function near(x, z) { // the free place next to this one
    let best = null, bd = Infinity;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (free[j * W + i]) { const d = (X(i) - x) ** 2 + (Z(j) - z) ** 2; if (d < bd) { bd = d; best = [i, j]; } }
    return best;
  }
  const clear = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (STEP * 0.4)); for (let k = 0; k <= n; k++) if (!open(a[0] + ((b[0] - a[0]) * k) / (n || 1), a[1] + ((b[1] - a[1]) * k) / (n || 1))) return false; return true; };
  // The way from a to b, both [x, z], or as near to b as one can get: [[x, z] …] without a.
  function way(a, b) {
    const s = open(...a) ? cell(...a) : near(...a); if (!s) return [];
    const from = new Int32Array(W * H).fill(-1), at0 = s[1] * W + s[0], list = [at0]; from[at0] = at0;
    let best = at0, bd = Infinity;
    for (let n = 0; n < list.length; n++) {
      const c = list[n], i = c % W, j = (c - i) / W, d = (X(i) - b[0]) ** 2 + (Z(j) - b[1]) ** 2;
      if (d < bd) { bd = d; best = c; }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        if (!ok(i + di, j + dj) || (di && dj && !(ok(i + di, j) && ok(i, j + dj)))) continue;
        const m = (j + dj) * W + i + di; if (from[m] < 0) { from[m] = c; list.push(m); }
      }
    }
    const steps = []; for (let c = best; c !== at0; c = from[c]) steps.push([X(c % W), Z(Math.floor(c / W))]);
    steps.reverse();
    const out = []; let here = open(...a) ? a : [X(s[0]), Z(s[1])];
    for (let k = 0; k < steps.length;) { let far = k; for (let m = steps.length - 1; m > k; m--) if (clear(here, steps[m])) { far = m; break; } out.push(here = steps[far]); k = far + 1; } // cut the corners
    return out;
  }
  // Somewhere free around a place, not always the same.
  function around(x, z, r = 0.9) {
    for (let n = 0; n < 40; n++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r, q = [x + Math.cos(a) * d, z + Math.sin(a) * d]; if (open(...q) && way([x, z], q).length) return q; }
    const c = near(x, z); return c && [X(c[0]), Z(c[1])];
  }
  return { open, way, around, height: (x, z) => { const r = whose(x, z); return r ? r.y(x, z) : 0; } };
}
