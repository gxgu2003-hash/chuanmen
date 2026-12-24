// Trial mode only: a pretend neighbour, so there is someone to visit.
import { PLACE_TYPES } from './catalog.js';

// The starting furniture of a kind of place, as items.
export function starterItems(type, world, place) {
  return PLACE_TYPES[type].start.map(([t, x, z, turns, wall]) => ({
    id: crypto.randomUUID(), world, place, kind: 'furn', type: t, x, y: undefined, z, rot: (turns * Math.PI) / 2, s: 1, ...(wall === undefined ? {} : { wall }),
  }));
}
export function newPlace(type, world, order = 0, extra = {}) {
  const { name, w, d, h, wall, floor, outdoor = false } = PLACE_TYPES[type];
  return { id: crypto.randomUUID(), world, type, name: type === 'empty' ? '新地方' : name, w, d, h, wall, floor, outdoor, order, ...extra };
}
export function demoWorld() {
  const member = { id: crypto.randomUUID(), name: '示例邻居', demo: true }, world = { id: crypto.randomUUID(), owner: member.id, name: '示例邻居的家', intro: '这是一个示例，用来试试串门。', roof: '#5f7f8c' };
  const a = newPlace('studio', world.id, 0), b = newPlace('garden', world.id, 1);
  const items = [...starterItems('studio', world.id, a.id), ...starterItems('garden', world.id, b.id)];
  const table = items.find((i) => i.type === 'longtable');
  Object.assign(table, { name: '工作台', text: '每天晚上都在这里做东西。点别人家里的东西，就能看到它的故事。' });
  items.push({ id: crypto.randomUUID(), world: world.id, place: a.id, kind: 'furn', type: 'sewing', x: -0.4, y: 0.75, z: 0, rot: 0.2, s: 1, on: table.id });
  items.push({ id: crypto.randomUUID(), world: world.id, place: a.id, kind: 'furn', type: 'cat', x: 1.3, y: 0, z: 1.3, rot: 0.6, s: 1, name: '团子', text: '爱睡在布堆上。' });
  return { member, world, places: [a, b], items };
}
