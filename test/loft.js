// The numbers of a loft: shapes, edges, stairs. bun test/loft.js
import { loftOf, tidy, withPiece, without, parts, areaOf, edgesOf, onEdge, stairPlan, bestStairs, readyShape, inRoom, toPiece, boxOf } from '../js/loft.js';
let bad = 0, n = 0; const check = (what, ok, more = '') => { n++; if (!ok) { bad++; console.log('✗', what, more); } }, near = (a, b, d = 0.01) => Math.abs(a - b) < d;
{ const l = loftOf({ w: 3, d: 2, h: 1.8, way: 'stairs', side: 'end' }); check('the first lofts are read', near(areaOf(l.shape), 6) && l.stairs.dir === 1 && l.stairs.way === 'out' && l.h === 1.8, JSON.stringify(l)); }
let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), grid = (v) => Math.round(v * 20) / 20;
const room = [0, 6, 0, 5], inside = (s, x, z) => s.some((q) => x > q[0] && x < q[1] && z > q[2] && z < q[3]);
for (let i = 0; i < 400; i++) {
  let shape = []; const rects = [];
  for (let k = 0; k < 1 + i % 5; k++) { const x = grid(rnd() * 4), z = grid(rnd() * 3), r = [x, grid(x + 0.3 + rnd() * 2), z, grid(z + 0.3 + rnd() * 2)]; rects.push(r); shape = withPiece(shape, r); }
  const hole = [grid(rnd() * 4), 0, grid(rnd() * 3), 0]; hole[1] = grid(hole[0] + 0.6); hole[3] = grid(hole[2] + 0.6); const cut = without(shape, hole);
  let a = 0, b = 0, twice = 0; for (let q = 0; q < 300; q++) { const x = rnd() * 6 + 0.0007, z = rnd() * 5 + 0.0007, was = inside(rects, x, z), gone = inside([hole], x, z); if (inside(shape, x, z) !== was) a++; if (inside(cut, x, z) !== (was && !gone)) b++; if (shape.filter((r) => inside([r], x, z)).length > 1) twice++; }
  check('drawn is there', !a, i); check('erased is gone', !b, i); check('no piece on another', !twice, i);
  const round = edgesOf(shape).reduce((m, e) => m + (e.u1 - e.u0) * (e.dir === 0 || e.dir === 1 ? 1 : -1) * (e.at), 0); check('the edges go all around', near(round, 2 * areaOf(shape), 0.02), `${round} ${areaOf(shape)}`);
  check('the parts are all of it', near(parts(shape).reduce((m, p) => m + areaOf(p), 0), areaOf(shape)));
  const main = parts(shape)[0]; if (areaOf(main) < 0.9) continue;
  const stairs = bestStairs(main, 1.8, room); check('the stairs are at an edge', edgesOf(main).some((e) => e.dir === stairs.dir && near(e.at, e.dir % 2 ? stairs.x : stairs.z)), i);
  const at = { h: 1.8, shape: main, stairs }, kept = JSON.parse(JSON.stringify(toPiece(at))), back = inRoom(loftOf(kept), kept); check('kept and read again', near(back.stairs.x, stairs.x) && near(back.stairs.z, stairs.z) && back.stairs.dir === stairs.dir && boxOf(back.shape).every((v, k) => near(v, boxOf(main)[k])), JSON.stringify([at, back]));
  for (const r of [1, 2, 3]) { const t = inRoom(loftOf(kept), { ...kept, r: r * Math.PI / 2 }), p = stairPlan(t).box; check('turned, the stairs stay outside', near(areaOf(t.shape), areaOf(main), 0.02) && edgesOf(t.shape).some((e) => e.dir === t.stairs.dir && near(e.at, e.dir % 2 ? t.stairs.x : t.stairs.z)) && p[1] > p[0], i); }
}
for (const k of ['one', 'corner', 'ring']) for (const R of [[0, 4, 0, 4], [0, 6, 0, 3.5], [0, 2.4, 0, 2.4], [0, 8, 0, 9]]) for (const way of ['out', 'left', 'right', 'ladder']) { const s = readyShape(k, R), st = bestStairs(s, 1.7, R, [], [], way); check('ready shapes hang together', parts(s).length === 1, k + R); check('and have stairs', st.way === way, k + R + way); }
console.log(bad ? `${bad} of ${n} wrong` : `${n} checks pass`); process.exit(bad ? 1 : 0);
