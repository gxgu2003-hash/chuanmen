// Rooms put together on the map: the numbers. bun test/together.js
import { arrange, stand, settle, linksAt, placeOf, floorOf, touching } from '../js/together.js';
import { housePlan } from '../js/house.js';
import { planOf } from '../js/own-room.js';
let bad = 0, n = 0; const check = (what, ok, more = '') => { n++; if (!ok) { bad++; console.log('✗', what, more); } };
const own = (id, w, l, sides) => { const p = planOf({ w, l, h: 2.4 }); return placeOf(id, p, p.original, sides); };
const same = (a, b) => ['x', 'z'].every((k) => Math.abs(a[k] - b[k]) < 0.01) && Math.abs(Math.cos(a.r - b.r) - 1) < 1e-6;
const P = new Map([['home', own('home', 5, 4)], ['aaaa', own('aaaa', 3, 3)], ['bbbb', own('bbbb', 4, 2, { south: 'rail', east: 'rail', west: 'rail' })], ['cccc', own('cccc', 2.5, 6)]]);
let spot = arrange(P, []); check('nothing linked: nothing touches', !linksAt(P, spot).length);
for (const as of ['north', 'west', 'east', 'south']) for (const bs of ['north', 'west', 'east', 'south']) for (const shift of [0, 0.8, -1.1]) for (const [a, b] of [['home', 'aaaa'], ['cccc', 'home'], ['bbbb', 'cccc']]) {
  const links = [{ a, as, b, bs, shift }], s1 = arrange(P, links), t = linksAt(P, s1).find((l) => [l.a, l.b].sort().join() === [a, b].sort().join());
  check('linked rooms touch', t, JSON.stringify(links)); if (!t) continue;
  const s2 = arrange(P, [t]), rel = (s) => { const A = s.get(a), B = s.get(b); return [Math.hypot(A.x - B.x, A.z - B.z), Math.cos(A.r - B.r), Math.sin(A.r - B.r)]; };
  check('and stand the same when read again', rel(s1).every((v, i) => Math.abs(v - rel(s2)[i]) < 0.01), JSON.stringify([links, t, rel(s1), rel(s2)]));
}
spot = arrange(P, [{ a: 'home', as: 'east', b: 'aaaa', bs: 'west', shift: 0 }, { a: 'aaaa', as: 'east', b: 'cccc', bs: 'west', shift: 0 }]);
check('a chain', linksAt(P, spot).length === 2);
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), over = (a, b) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 0.13 && Math.min(a[3], b[3]) - Math.max(a[2], b[2]) > 0.13;
let joined = 0; for (let i = 0; i < 600; i++) { // let go anywhere: never on top of another room, and what is saved is what one sees
  const id = ['aaaa', 'bbbb', 'cccc'][i % 3], h = spot.get('home'), to = settle(P, spot, id, { x: h.x - 6 + rnd() * 14, z: h.z - 6 + rnd() * 14, r: Math.floor(rnd() * 4) * Math.PI / 2 }); if (!to) continue; spot = to;
  const ids = [...P.keys()]; for (const a of ids) for (const b of ids) if (a < b) check('no two rooms in one spot', !over(floorOf(P.get(a), spot.get(a)), floorOf(P.get(b), spot.get(b))), `${a} ${b} ${i}`);
  const links = linksAt(P, spot), again = arrange(P, links); joined += links.length;
  for (const l of links) check('the same again', !!touching(P.get(l.a), again.get(l.a), P.get(l.b), again.get(l.b)), JSON.stringify(l));
}
check('rooms do get joined', joined > 300, joined);
{ // a scene: everything has its place, and moving one room leaves the others where they are
  const L = [{ a: 'home', as: 'east', b: 'aaaa', bs: 'west', shift: 0 }], one = stand(P, L), boxes = (s, a) => floorOf(P.get(a), s.get(a)), ids = [...P.keys()];
  for (const a of ids) for (const b of ids) if (a < b) check('a scene without saved places: nothing on top of another', !over(boxes(one, a), boxes(one, b)), `${a} ${b}`);
  check('the same every time', JSON.stringify([...one]) === JSON.stringify([...stand(P, L)]));
  let now = one; for (let i = 0; i < 300; i++) {
    const id = ids[i % 4], h = now.get('home'), to = settle(P, now, id, { x: h.x - 9 + rnd() * 18, z: h.z - 9 + rnd() * 18, r: Math.floor(rnd() * 4) * Math.PI / 2 }); if (!to) continue;
    for (const o of ids) if (o !== id) check('the others stay', same(now.get(o), to.get(o)), `${o} ${i}`);
    now = to; const again = stand(P, linksAt(P, now), Object.fromEntries(now)); for (const o of ids) check('read again it stands the same', Math.hypot(now.get(o).x - again.get(o).x, now.get(o).z - again.get(o).z) < 0.05 && Math.abs(Math.cos(now.get(o).r - again.get(o).r) - 1) < 1e-6, `${o} ${i} ${JSON.stringify([now.get(o), again.get(o)])}`);
  }
}
const c = placeOf('home', housePlan, housePlan.original); check('the cottage', Object.keys(c.walls).length === 3);
console.log(bad ? `${bad} of ${n} wrong` : `${n} checks pass`); process.exit(bad ? 1 : 0);
