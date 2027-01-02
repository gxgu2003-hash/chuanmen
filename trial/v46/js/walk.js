// Where a little person can walk: a fine grid over the floor of a place, without walls, furniture and stairwells, and the way from here to there.
// One place on the grid can have several heights: the floor, a step of the stairs, a loft above it. Two neighbours belong together when one can
// step from the one to the other, so stairs of any making lead up, and a loft needs nothing but something with steps that reaches it.
import * as THREE from 'three';

const STEP = 0.1, BODY = 0.12, ROUND = 0.05; // ROUND: how near one passes furniture
const RISE = 0.42, HEAD = 1.05, GAP = 3;     // the highest step · room for the body above one's feet · cells one strides over between stairs and loft
const CLIMB = /楼梯|梯子|爬梯|台阶|阶梯|夹层|阁楼|复式|平台|stair|ladder|loft|mezzanine|platform|\bsteps?\b/i;

export const climbable = (it) => it.kind === 'loft' || it.kind === 'stairs' || (!it.kind && CLIMB.test(it.name));
// The surfaces of a piece, seen straight from above: put(i, j, y, flat) for every place of the grid they cover; flat: 1 one can stand on it, 0 too steep, -1 its underside.
// from: measured from there (a matrix) instead of in the world.
export function surfaces(it, cellsOf, put, from = null) {
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], e = new THREE.Vector3(), f = new THREE.Vector3();
  it.body.traverseVisible((o) => {
    const pos = o.isMesh && !o.userData.thing && o.geometry.attributes.position; if (!pos) return;
    const at = o.geometry.index, n = at ? at.count : pos.count;
    o.updateWorldMatrix(true, false); const m = from ? from.clone().multiply(o.matrixWorld) : o.matrixWorld;
    for (let t = 0; t + 2 < n; t += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, at ? at.getX(t + k) : t + k).applyMatrix4(m);
      const [a, b, c] = v, up = e.subVectors(b, a).cross(f.subVectors(c, a)), len = up.length(); if (!len) continue;
      const ny = up.y / len; if (Math.abs(ny) < 0.05) continue;
      const D = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z); if (Math.abs(D) < 1e-9) continue;
      cellsOf(Math.min(a.x, b.x, c.x), Math.max(a.x, b.x, c.x), Math.min(a.z, b.z, c.z), Math.max(a.z, b.z, c.z), (i, j, x, z) => {
        const s = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / D, u = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / D;
        if (s >= -1e-6 && u >= -1e-6 && s + u <= 1 + 1e-6) put(i, j, a.y + s * (b.y - a.y) + u * (c.y - a.y), ny > 0.7 ? 1 : ny > 0 ? 0 : -1);
      });
    }
  });
}

// How high the platform of a loft lies in the world, whoever made it; null: the piece has none. (room-editor.js: furniture goes up there)
export function deckOf(it) {
  if (it.cat !== 'floor' || it.kind === 'stairs' || (it.kind && it.kind !== 'loft')) return null;
  if (it.kind === 'loft' && it.params) return it.group.getWorldPosition(new THREE.Vector3()).y + it.params.h;
  const own = it.room.boxOf(it); if (own.isEmpty()) return null;
  it.body.updateWorldMatrix(true, false); const b = own.clone().applyMatrix4(it.body.matrixWorld), n = 0.1, at = new Map();
  if (b.max.y - b.min.y < 0.9 || (b.max.x - b.min.x) * (b.max.z - b.min.z) < 1.2) return null;
  surfaces(it, (ax, bx, az, bz, fn) => { for (let i = Math.ceil(ax / n - 0.5); i <= Math.floor(bx / n - 0.5); i++) for (let j = Math.ceil(az / n - 0.5); j <= Math.floor(bz / n - 0.5); j++) fn(i, j, (i + 0.5) * n, (j + 0.5) * n); },
    (i, j, y, up) => { if (up === 1 && y - b.min.y > 0.9) at.set(Math.round(y / 0.05), (at.get(Math.round(y / 0.05)) || []).concat(y)); });
  const [best] = [...at.values()].sort((p, q) => q.length - p.length);
  return best && best.length > 85 ? Math.max(...best) : null;
}

// rooms: [{ room, bounds: { x0, x1, z0, z1 }, y(x, z) }], the room itself and perhaps its garden · walls: all of them · blocked: holes in the floor
// Everywhere below y is optional: how high one is, or wants to get. Without it the floor is meant.
export function floorPlan({ rooms, walls, hole }) {
  const x0 = Math.min(...rooms.map((r) => r.bounds.x0)), x1 = Math.max(...rooms.map((r) => r.bounds.x1)), z0 = Math.min(...rooms.map((r) => r.bounds.z0)), z1 = Math.max(...rooms.map((r) => r.bounds.z1));
  const W = Math.max(1, Math.ceil((x1 - x0) / STEP)), H = Math.max(1, Math.ceil((z1 - z0) / STEP)), nodes = new Array(W * H).fill(null); // nodes[cell]: the heights one can stand at, or null
  const stone = new Uint8Array(W * H); // a wall is there, not only furniture
  const X = (i) => x0 + (i + 0.5) * STEP, Z = (j) => z0 + (j + 0.5) * STEP;
  const inside = (b, x, z, m = BODY) => x > b.x0 + m && x < b.x1 - m && z > b.z0 + m && z < b.z1 - m;
  const base = (x, z) => { const r = rooms.find((q) => inside(q.bounds, x, z, 0)); return r ? r.y(x, z) : 0; };
  const nearWall = (x, z) => walls.some((w) => {
    if (!w.a || !w.dir || w.group.visible === false || w.style === 'none') return false;
    const dx = x - w.a[0], dz = z - w.a[1], u = dx * w.dir[0] + dz * w.dir[1], s = Math.abs(dx * w.dir[1] - dz * w.dir[0]);
    if (s > BODY + 0.05 || u < -BODY || u > w.len + BODY) return false;
    return !(w.openings || []).some((o) => o.kind === 'door' && u > o.u0 + BODY * 0.6 && u < o.u1 - BODY * 0.6);
  });
  const cellsOf = (ax, bx, az, bz, fn) => {
    const i0 = Math.max(0, Math.ceil((ax - x0) / STEP - 0.5)), i1 = Math.min(W - 1, Math.floor((bx - x0) / STEP - 0.5)), j0 = Math.max(0, Math.ceil((az - z0) / STEP - 0.5)), j1 = Math.min(H - 1, Math.floor((bz - z0) / STEP - 0.5));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(i, j, X(i), Z(j));
  };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = X(i), z = Z(j); if (rooms.some((r) => inside(r.bounds, x, z, 0)) && !hole(x, z)) { if (nearWall(x, z)) stone[j * W + i] = 1; else nodes[j * W + i] = [base(x, z)]; } }

  /* what one can climb: stairs, a loft, or anything as big and as high as one */
  const box = new THREE.Box3(), climbs = new Set(), columns = new Map();
  const boxAt = (it) => { const own = it.room.boxOf(it); if (own.isEmpty()) return null; it.body.updateWorldMatrix(true, false); return box.copy(own).applyMatrix4(it.body.matrixWorld); };
  for (const { room } of rooms) for (const it of room.items.values()) {
    if (it.cat !== 'floor' || !room.shown(it)) continue;
    const b = boxAt(it); if (!b) continue;
    const high = b.max.y - base((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2), named = climbable(it);
    if (high < (named ? 0.2 : 0.9) || (!named && (b.max.x - b.min.x) * (b.max.z - b.min.z) < 1.2)) continue;
    const mine = []; let flat = 0;
    surfaces(it, cellsOf, (i, j, y, up) => { mine.push([j * W + i, y, up]); if (up === 1 && y - base(X(i), Z(j)) > 0.9) flat++; });
    if (!named && flat < 110) continue; // smaller than a loft: simply in the way
    climbs.add(it);
    for (const [c, y, up] of mine) if (nodes[c]) { if (!columns.has(c)) columns.set(c, []); columns.get(c).push([y, up]); }
  }
  for (const [c, list] of columns) {
    list.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const solid = []; let from = null;
    for (const [y, up] of list) if (up < 0) from ??= y; else { solid.push([from ?? y - 0.03, y]); from = null; }
    if (from !== null) solid.push([from, from + 0.03]);
    const stand = [nodes[c][0], ...list.filter((q) => q[1] === 1 && q[0] > nodes[c][0] + 0.02).map((q) => q[0])].filter((h) => !solid.some(([a, b]) => b > h + 0.1 && a < h + HEAD));
    const out = stand.filter((h, k) => !(stand[k + 1] - h < 0.1)); // of a board and the rug on it the upper one
    nodes[c] = out.length ? out : null;
  }

  /* what stands in the way, on the floor or up there: higher than a rug and lower than a head */
  const p = new THREE.Vector3();
  for (const { room } of rooms) for (const it of room.items.values()) {
    if (climbs.has(it) || !(it.cat === 'floor' || climbs.has(it.parent)) || it.cat === 'wall' || !room.shown(it)) continue;
    const own = room.boxOf(it), b = boxAt(it); if (!b) continue;
    const small = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) < 0.5, { min, max } = b.clone();
    const s = it.body.getWorldScale(new THREE.Vector3()), mx = ROUND / (Math.abs(s.x) || 1), mz = ROUND / (Math.abs(s.z) || 1);
    cellsOf(min.x - BODY, max.x + BODY, min.z - BODY, max.z + BODY, (i, j, x, z) => {
      const c = j * W + i; if (!nodes[c]) return;
      it.body.worldToLocal(p.set(x, min.y, z)); if (!(p.x > own.min.x - mx && p.x < own.max.x + mx && p.z > own.min.z - mz && p.z < own.max.z + mz)) return;
      const left = nodes[c].filter((h) => max.y < h + 0.12 || min.y > h + HEAD || (small && max.y < h + 0.45)); // a basket, a bowl: one steps over it
      nodes[c] = left.length ? left : null;
    });
  }

  /* ---------- asking ---------- */
  const at = (i, j) => (i >= 0 && j >= 0 && i < W && j < H ? nodes[j * W + i] : null), cell = (x, z) => [Math.floor((x - x0) / STEP), Math.floor((z - z0) / STEP)];
  const next = (list, h) => { let best = null; if (list) for (const v of list) if (Math.abs(v - h) <= RISE && (best === null || Math.abs(v - h) < Math.abs(best - h))) best = v; return best; }; // where one steps to
  const step = (x, z, y) => next(at(...cell(x, z)), y ?? base(x, z)); // how high one stands there, coming from height y; null: one cannot
  const open = (x, z, y) => step(x, z, y) !== null;
  function near(x, z, y = base(x, z)) { // the free place next to this one: [i, j, height]
    let best = null, bd = Infinity;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) for (const h of nodes[j * W + i] || []) { const d = (X(i) - x) ** 2 + (Z(j) - z) ** 2 + ((h - y) * 2.5) ** 2; if (d < bd) { bd = d; best = [i, j, h]; } }
    return best;
  }
  const start = (x, z, y) => { const h = step(x, z, y); return h === null ? near(x, z, y) : [...cell(x, z), h]; };
  function clear(a, b) { // straight on, step by step
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (STEP * 0.4)); let h = a[2];
    for (let k = 1; k <= n; k++) if ((h = step(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, h)) === null) return false;
    return Math.abs(h - b[2]) < 0.15;
  }
  const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]], CORNERS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const past = (i, j, h) => next(at(i, j), h) !== null || (i >= 0 && j >= 0 && i < W && j < H && !stone[j * W + i]); // round a corner: one squeezes past furniture, not past a wall
  // The way from a to b, both [x, z] or [x, z, y], or as near to b as one can get: [[x, z, y] …] without a.
  function way(a, b) {
    const s = start(...a); if (!s) return [];
    const id = (i, j, h) => (j * W + i) * 8 + Math.max(0, nodes[j * W + i].indexOf(h)), from = new Map(), list = [s]; from.set(id(...s), null);
    let best = s, bd = Infinity;
    for (let n = 0; n < list.length; n++) {
      const c = list[n], [i, j, h] = c, d = (X(i) - b[0]) ** 2 + (Z(j) - b[1]) ** 2 + (b[2] == null ? 0 : ((h - b[2]) * 2.5) ** 2);
      if (d < bd - 1e-9) { bd = d; best = c; }
      const go = (q, w, to) => { const m = id(q, w, to); if (!from.has(m)) { from.set(m, c); list.push([q, w, to]); } };
      for (const [di, dj] of SIDES) {
        let to = next(at(i + di, j + dj), h);
        if (to !== null) { go(i + di, j + dj, to); continue; }
        for (let k = 2; k <= GAP; k++) { to = next(at(i + di * k, j + dj * k), h); if (to !== null) { if (Math.max(h, to) > base(X(i), Z(j)) + 0.6) go(i + di * k, j + dj * k, to); break; } } // a small gap high up
      }
      for (const [di, dj] of CORNERS) { const to = next(at(i + di, j + dj), h); if (to !== null && past(i + di, j, h) && past(i, j + dj, h)) go(i + di, j + dj, to); }
    }
    const steps = []; for (let c = best; c && c !== s; c = from.get(id(...c))) steps.push([X(c[0]), Z(c[1]), c[2]]);
    steps.reverse(); if (!open(...a)) steps.unshift([X(s[0]), Z(s[1]), s[2]]); // from a chair: first beside it
    const out = []; let here = open(...a) ? [a[0], a[1], s[2]] : [X(s[0]), Z(s[1]), s[2]];
    for (let k = 0; k < steps.length;) { let far = k; for (let m = steps.length - 1; m > k; m--) if (clear(here, steps[m])) { far = m; break; } out.push(here = steps[far]); k = far + 1; } // cut the corners
    return out;
  }
  // Somewhere free around a place, not always the same: [x, z, y].
  function around(x, z, r = 0.9, y) {
    for (let n = 0; n < 40; n++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r, q = [x + Math.cos(a) * d, z + Math.sin(a) * d], h = step(...q, y); if (h !== null && way([x, z, y], [...q, h]).length) return [...q, h]; }
    const c = near(x, z, y); return c && [X(c[0]), Z(c[1]), c[2]];
  }
  const height = (x, z, y) => { const list = at(...cell(x, z)), b = base(x, z); if (!list) return y != null && y > b + 0.3 ? y : b; return y == null ? list[0] - b < 0.3 ? list[0] : b : list.reduce((m, h) => (Math.abs(h - y) < Math.abs(m - y) ? h : m)); };
  return { open, step, way, around, height, climbs };
}
