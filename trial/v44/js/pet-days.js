// What a pet likes to do and when (layout.pets[].habits = [{ when, do }], days-card.js), and where in the room that is.
// The usual strolling (main.js: planCat) fills the rest of its day.
import * as THREE from 'three';

// when: what the owner is doing, somebody visiting, or the time of day in the house
export const WHEN = [['desk', '你在书桌前'], ['kitchen', '你在厨房'], ['guitar', '你在弹吉他'], ['sleep', '你在睡觉'], ['garden', '你在菜园'], ['studio', '你在工作室'], ['away', '你不在家'], ['guest', '有客人来'],
  ['morning', '早上'], ['day', '白天'], ['night', '晚上'], ['any', '平时']];
export const DO = [['table', '跳上桌'], ['follow', '跟着你'], ['sleep', '睡觉'], ['window', '趴在窗边'], ['hide', '躲起来'], ['greet', '去门口迎客']];
const WHENS = new Set(WHEN.map((w) => w[0])), DOS = new Set(DO.map((d) => d[0]));
export const MAX_HABITS = 8, MAX_ABOUT = 300;
export function cleanHabits(list) {
  const met = new Set();
  return (Array.isArray(list) ? list : []).filter((x) => WHENS.has(x?.when) && DOS.has(x.do) && !met.has(x.when + x.do) && met.add(x.when + x.do)).slice(0, MAX_HABITS).map((x) => ({ when: x.when, do: x.do }));
}
// Which of them count now, the most particular ones only. now: { act, home, guests, hour }
export function habitsNow(habits, { act, home, guests, hour }) {
  const time = hour >= 5 && hour < 11 ? 'morning' : hour >= 11 && hour < 18 ? 'day' : 'night';
  for (const group of [guests ? ['guest'] : [], [home ? act : 'away'], [time], ['any']]) { const l = habits.filter((x) => group.includes(x.when)); if (l.length) return l; }
  return [];
}

const NOT_TABLE = /bed|sofa|chair|stool|bench|stairs|rug|bath|toilet|sink|stove|床|沙发|椅|凳|楼梯|地毯|浴|马桶|水池|灶/i;
// A free spot on a table, as near as can be to `by` (a Vector3) without sitting on it.
function onTable(room, by, n) {
  const ray = new THREE.Raycaster(), box = new THREE.Box3(), down = new THREE.Vector3(0, -1, 0), list = [];
  for (const it of room.items.values()) {
    if (it.cat !== 'floor' || !room.shown(it) || NOT_TABLE.test(`${it.kind || ''} ${it.id} ${it.name}`)) continue;
    box.copy(room.boxOf(it)).applyMatrix4(it.body.matrixWorld);
    const w = box.max.x - box.min.x, d = box.max.z - box.min.z;
    if (box.max.y < 0.35 || box.min.y > 0.4 || Math.max(w, d) < 0.55 || Math.min(w, d) < 0.32) continue;
    list.push({ it, far: box.distanceToPoint(by), box: box.clone() });
  }
  list.sort((a, b) => a.far - b.far);
  for (const { it, box: b } of list.slice(0, 3)) {
    const NX = 9, NZ = 9, ys = [], at = (i, j) => new THREE.Vector3(b.min.x + ((i + 0.5) / NX) * (b.max.x - b.min.x), 0, b.min.z + ((j + 0.5) / NZ) * (b.max.z - b.min.z));
    for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) { ray.set(at(i, j).setY(2.4), down); ys.push(ray.intersectObject(it.group, true).find((h) => h.object.visible)?.point.y ?? 0); }
    const good = [];
    for (let i = 1; i < NX - 1; i++) for (let j = 1; j < NZ - 1; j++) {
      const y = ys[i * NZ + j];
      if (y < 0.35 || y > 1.15 || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([p, q]) => Math.abs(ys[(i + p) * NZ + j + q] - y) > 0.03)) continue;
      const p = at(i, j).setY(y), d = Math.hypot(p.x - by.x, p.z - by.z); if (d > 0.3) good.push({ p, d });
    }
    good.sort((x, y) => x.d - y.d);
    const pick = good[Math.min(good.length - 1, n * 4)]; // two pets do not sit on each other
    if (pick) return pick.p;
  }
  return null;
}
// Where to go for it: { p: Vector3, face, lie, sit, near } or null when this house has no such place, or its owner is out.
// floor: walk.js · me: where the owner's little person is, or null · beds: places to lie on (world.catSpots) · door: [x, z]
export function placeFor(what, { room, floor, me, beds, door, from, n = 0 }) {
  const ground = ([x, z]) => new THREE.Vector3(x, floor.height(x, z), z), some = (x, z, r) => { const q = floor.around(x, z, r); return q && ground(q); };
  if (what === 'table') { const p = onTable(room, me || from, n); return p && { p, sit: true, face: me ? Math.atan2(me.x - p.x, me.z - p.z) : null }; }
  if (what === 'follow') { const p = me && some(me.x, me.z, 0.7); return p && { p, sit: true, near: true, face: Math.atan2(me.x - p.x, me.z - p.z) }; }
  if (what === 'sleep') { const soft = beds.filter((b) => b.on), any = soft.length ? soft : beds.filter((x) => x.sit), b = any[n % (any.length || 1)]; return { p: b ? new THREE.Vector3(...b.p) : from.clone(), sit: true, lie: true }; }
  if (what === 'greet') { const p = door && some(door[0], door[1], 0.5); return p && { p, sit: true, face: Math.atan2(door[0] - p.x, door[1] - p.z) }; }
  if (what === 'window') {
    const all = room.outer().flatMap((w) => (w.openings || []).filter((o) => o.kind === 'window').map((o) => { const u = (o.u0 + o.u1) / 2; return { x: w.a[0] + w.dir[0] * u, z: w.a[1] + w.dir[1] * u, n: w.n }; }));
    const w = all.sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z))[n % (all.length || 1)], p = w && some(w.x - w.n.x * 0.35, w.z - w.n.z * 0.35, 0.3);
    return p && { p, sit: true, lie: true, face: Math.atan2(w.x - p.x, w.z - p.z) };
  }
  if (what === 'hide') { // the far corner
    const b = me || from; let best = null, bd = -1;
    for (let k = 0; k < 14; k++) { const p = some(b.x, b.z, 5), d = p ? Math.hypot(p.x - b.x, p.z - b.z) : -1; if (d > bd) { bd = d; best = p; } }
    return best && { p: best, sit: true };
  }
  return null;
}
