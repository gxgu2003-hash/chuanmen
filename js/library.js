// 我的库: everything somebody owns for their rooms that stands nowhere at the moment: furniture, small things, pets, and walls, doors, windows, floors and
// lofts they made. One thing is in one place: it leaves its room when it comes in here, and leaves here when it is put into a room (room-editor.js: library-view.js).
// What was written in a piece goes with it. Kept in the site row 'room:my-library', which the database gives to its owner only (schema.sql: site_open).
//
// library = {
//   items: [{ id, name, cat, group, piece, opens, level, from, gone }]   cat: floor | top | wall | pet, or hard: inner | door | window | area | loft
//            piece: what an entry of layout.added (room.js) says, without its place · opens: its entry of layout.content · level: who may read what is in it
//            from: { place, x, y, z, r } where it stood · group: a category of the owner's own · gone: deleted at that time, for a week
//   cats:  [{ id, name }]   the owner's own categories · names: { <cat>: name }   other names for the usual ones
//   moves: [[from, to]]     posts and things that still have to change their place (content.js: finishMoves)
// }
import { OBJECTS, SINGLE } from './objects.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
export const LIB = 'mylib', MAX_LIB = 600, MAX_CATS = 20; // LIB: a scene that is on no list, so nobody else sees what is filed there
export const SOFT = [['floor', '家具'], ['top', '桌上的'], ['wall', '墙上的'], ['pet', '宠物']], HARD = [['inner', '墙'], ['door', '门'], ['window', '窗户'], ['area', '地板'], ['loft', '阁楼']];
const KNOWN = [...SOFT, ...HARD].map((x) => x[0]);
export const isHard = (x) => HARD.some(([k]) => k === x.cat);
export const objectIn = (place, id) => (['home', 'garden', 'studio', 'office', ''].includes(place) ? '' : place + ':') + id; // the name content.js saves it under
export const libObject = (id) => `${LIB}:item-${id}`;
// The card somebody wrote to a present becomes its description, which its owner may change or empty like any other (an entry of layout.content).
export const wordsOf = (name, gift) => (gift?.text ? { open: true, name: String(name || '').slice(0, 24), hint: `${gift.from ? gift.from + '：' : ''}${gift.text}`.slice(0, 200) } : null);
const withWords = (x) => { const opens = x.opens ? null : wordsOf(x.name, x.piece.gift); return opens ? { ...x, opens } : x; };
export function cleanLibrary(d) {
  const cats = (Array.isArray(d?.cats) ? d.cats : []).filter((c) => /^[\w-]{1,24}$/.test(c?.id)).slice(0, MAX_CATS).map((c) => ({ id: c.id, name: String(c.name || '分类').slice(0, 12) })), met = new Set();
  return { items: (Array.isArray(d?.items) ? d.items : []).filter((x) => /^[\w-]{1,40}$/.test(x?.id) && KNOWN.includes(x?.cat) && x.piece && !met.has(x.id) && met.add(x.id)).slice(0, MAX_LIB).map(withWords), cats,
    names: Object.fromEntries(Object.entries(d?.names || {}).filter(([k, v]) => KNOWN.includes(k) && typeof v === 'string' && v).map(([k, v]) => [k, v.slice(0, 12)])),
    moves: (Array.isArray(d?.moves) ? d.moves : []).filter((m) => Array.isArray(m) && typeof m[0] === 'string' && typeof m[1] === 'string') };
}
export const groupOf = (lib, x) => (lib.cats.some((c) => c.id === x.group) ? x.group : x.cat);
// Where something filed under `object` belongs once all the moves are done, one after the other.
export const moved = (moves, object) => moves.reduce((o, [from, to]) => (o === from || o.startsWith(from + '/') ? to + o.slice(from.length) : o), String(object || ''));

// What happens to the library when a room is saved. ops, in the order they were done: { in: item, was: object or null, mark: { place, id } or null } comes in
// (mark: out of a room that is not the one being saved), { out: id, to: object } goes into a room. → { lib, only, marks }
export function settleLibrary(lib0, ops, only0 = {}) {
  const lib = cleanLibrary(lib0), only = { ...only0 }, marks = [];
  for (const op of ops) {
    if (op.in) {
      if (lib.items.some((x) => x.id === op.in.id)) continue;
      if (lib.items.length >= MAX_LIB) throw new Error('library full');
      const { level: _, ...x } = op.in; if (op.was && only[op.was]) { x.level = only[op.was]; delete only[op.was]; }
      lib.items.push(x); if (op.was) lib.moves.push([op.was, libObject(x.id)]); if (op.mark) marks.push(op.mark);
    } else if (op.out) {
      const x = lib.items.find((y) => y.id === op.out); if (!x) throw new Error('not in the library any more');
      lib.items = lib.items.filter((y) => y !== x); if (x.opens && op.to) { lib.moves.push([libObject(x.id), op.to]); if (x.level) only[op.to] = x.level; }
    }
  }
  return { lib, only, marks };
}
// A piece leaves a layout: an added one is taken out, one the room came with is marked and never offered there again.
export function takeOut(layout, area, id) {
  const part = area === 'home' ? layout : (layout[area] = layout[area] || {});
  if (part.added?.some((a) => a.id === id)) part.added = part.added.filter((a) => a.id !== id);
  else part.items = { ...part.items, [id]: { off: true, away: true } };
  if (layout.content?.[id]) { layout.content = { ...layout.content }; delete layout.content[id]; }
}

/* ---------------- a piece of a room, as the library keeps it ---------------- */
// at: { place, area, room (createRoom), layout, house }: any room that stands somewhere, drawn or not
const entryOf = (at, it) => { const p = at.area === 'home' ? at.layout : at.layout[at.area] || {}; return (it.added ? p.added?.find((a) => a.id === it.id) : p.items?.[it.id]) || {}; };
const FORM = ['sx', 'sy', 'sz', 'rx', 'rz', 'redo', 'moves', 'fx', 'deco', 'use'], copy = (o) => JSON.parse(JSON.stringify(o));
function formOf(at, it) { // what it is, without where it stands
  const e = entryOf(at, it), more = Object.fromEntries(FORM.filter((k) => e[k] !== undefined).map((k) => [k, e[k]])), base = { name: it.name, cat: it.cat, ...(it.cat === 'wall' ? { inset: r3(it.inset) } : {}) };
  if (it.added && e.kind === 'copy' && !e.src) { const of = at.room.items.get(e.of); return of ? { ...formOf(at, of), ...Object.fromEntries(FORM.map((k) => [k, undefined])), ...base, ...more } : null; }
  if (it.added) { const { id, x, y, z, r, on, off, gone, away, ...rest } = e; return it.kind === 'loft' ? rest : { ...rest, ...base }; }
  if (it.kind) return { kind: it.kind, style: at.room.pose(it, at.area === 'home' ? at.layout : { ...at.layout[at.area] }).style, ...(it.params ? { params: it.params } : {}), ...base, ...more };
  const own = at.area === 'home' && at.house?.items?.find?.((x) => x.id === it.id);
  if (!own) return { kind: 'copy', src: at.area, of: it.id, ...base, ...more }; // it is drawn by our own code (room.js: setSources)
  if (!Array.isArray(own.parts) || !own.parts.length) return null;
  const mats = [], tex = {}, met = new Map(), use = (i) => { if (!met.has(i)) { const m = { ...at.house.mats?.[i] }; if (m.t && at.house.tex?.[m.t]) tex[m.t] = at.house.tex[m.t]; met.set(i, mats.push(m) - 1); } return met.get(i); };
  const parts = own.parts.slice(0, 200).map((p) => ({ ...p, m: Array.isArray(p.m) ? p.m.map(use) : use(p.m) })), b = at.room.boxOf(it), d = { x: b.max.x - b.min.x, y: b.max.y - b.min.y, z: b.max.z - b.min.z };
  return { kind: 'own', model: { dim: [d.x, d.y, d.z].map(r3), mats, parts, ...(Object.keys(tex).length ? { tex } : {}) }, ...base, ...more };
}
const isAway = (at, it) => !!entryOf(at, it).away, offAt = (at, it) => at.room.pose(it, at.area === 'home' ? at.layout : at.layout[at.area] || {}).off;
export const canStore = (it) => !!it && it.kind !== 'stairs' && !it.plays && !it.group.userData.play;
// The piece and whatever stands on it, each for itself. taken: ids that have left the room already.
export function withRiders(at, it) { return [it, ...[...at.room.items.values()].filter((i) => i.parent === it && !isAway(at, i) && !offAt(at, i)).flatMap((i) => withRiders(at, i))].filter((i, n, l) => l.indexOf(i) === n); }
// → ops for settleLibrary. A record player, its speakers and its records open the same thing: what is written there goes with the last of them.
export function storing(at, list, { newId, mark = false }) {
  const going = new Set(list.map((i) => i.id)), content = at.layout.content || {}, spoken = new Set(), ops = [];
  list = [...list].sort((a, b) => !!b.group.userData.primary - !!a.group.userData.primary);
  for (const it of list) {
    const piece = formOf(at, it); if (!piece) continue;
    for (const k in piece) if (piece[k] === undefined) delete piece[k];
    const hs = it.hs || null, c = content[it.id] ?? (hs ? content['@' + hs] : null) ?? null, open = !!at.room.objectOf(it), p = at.room.pose(it, at.area === 'home' ? at.layout : at.layout[at.area] || {});
    const alone = !hs || (!spoken.has(hs) && ![...at.room.items.values()].some((i) => i.hs === hs && !going.has(i.id) && !isAway(at, i))), single = SINGLE.includes(hs || c?.like);
    if (hs && alone) spoken.add(hs);
    const opens = hs ? (alone || single ? { open, name: content['@' + hs]?.title || it.name, hint: OBJECTS[hs]?.hint || '', like: hs } : null) : c?.name ? copy(c) : null, id = newId('lib');
    ops.push({ in: { id, name: it.name, cat: it.kind === 'loft' ? 'loft' : it.cat, piece: copy(piece), ...(opens ? { opens } : {}), ...(it.parent ? {} : { from: { place: at.place, x: r3(p.x), y: r3(p.y), z: r3(p.z), r: r3(p.r) } }) },
      was: opens && !single ? objectIn(at.place, hs || 'item-' + it.id) : null, ...(mark ? { mark: { place: at.place, id: it.id } } : {}), took: it.id });
  }
  return ops;
}
// Everything in a room that is about to go. used(object): is anything written there?
export function allOf(at, used = () => false) {
  return [...at.room.items.values()].filter((it) => canStore(it) && !isAway(at, it) && !entryOf(at, it).gone && (!offAt(at, it) || it.added || !at.house || used(objectIn(at.place, it.hs || 'item-' + it.id))));
}
/* ---- 硬装: only its make is kept; where it goes is chosen anew ---- */
const len = (i) => Math.hypot(i.b[0] - i.a[0], i.b[1] - i.a[1]);
export const wallItem = (id, i, openings = []) => ({ id, name: i.half ? '矮墙' : '隔墙', cat: 'inner', piece: { len: r3(len(i)), half: !!i.half, openings: openings.filter((o) => !o.off).map(({ id: _, wall, off, gone, ...o }) => o) } });
export const openingItem = (id, o, name) => { const { id: _, wall, u, off, gone, away, ...piece } = o; return { id, name, cat: o.kind, piece }; };
export const areaItem = (id, a, name) => ({ id, name, cat: 'area', piece: { kind: a.kind, color: a.color, w: r3(a.x1 - a.x0), l: r3(a.z1 - a.z0) } });
