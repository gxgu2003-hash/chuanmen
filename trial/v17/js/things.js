// Things: real objects from my life that I photograph and put somewhere in my world.
// Pure functions over the list of things (no DOM, no storage). Storage: content.js. Panel: panels/things.js.
//
// Thing { id, world, in, name, text, photos[], audio?, link?{url,label}, order?, hidden?, createdAt }
//   world  whose world it belongs to (today always mine; later every person has one)
//   in     where it is. One of:
//            an object in the house        'map', 'computer' …            (objects.js)
//            a part of a container object  'books/2' (2nd shelf), 'dresser/5' (a drawer)
//            another thing                 't-…' (a box in a drawer can hold things too, as deep as I like)
//
// So the world is a tree: house objects → their parts → things → things inside things …
import { OBJECTS, objName, partsOf } from './objects.js';
import { L } from './i18n.js';

export const isThingId = (id) => /^t-/.test(String(id || ''));
const byOrder = (a, b) => (a.order ?? 1e9) - (b.order ?? 1e9) || String(a.createdAt || '').localeCompare(String(b.createdAt || ''));

// What is this place? { type: 'object' | 'part' | 'thing', id, name, root, parent, thing? }
export function placeInfo(id, things = [], depth = 0) {
  if (OBJECTS[id]) return { type: 'object', id, name: objName(id), root: id, parent: null };
  const slash = String(id || '').indexOf('/');
  if (slash > 0) {
    const obj = id.slice(0, slash);
    const part = partsOf(obj).find((p) => p.id === id);
    if (part) return { type: 'part', id, name: part.name, root: obj, parent: obj };
  }
  const t = depth < 30 && things.find((x) => x.id === id); // (the depth limit stops a loop of boxes inside each other)
  if (!t) return null;
  const up = placeInfo(t.in, things, depth + 1);
  return { type: 'thing', id, name: t.name || L('一件东西', 'A thing'), root: up ? up.root : null, parent: t.in, thing: t };
}

// From the house object down to this place: [object, part?, thing, thing …]
export function pathTo(id, things = []) {
  const out = [];
  const seen = new Set();
  for (let cur = id; cur && !seen.has(cur); ) {
    seen.add(cur);
    const info = placeInfo(cur, things);
    if (!info) break;
    out.unshift(info);
    cur = info.parent;
  }
  return out;
}

export const inside = (id, things = []) => things.filter((t) => t.in === id).sort(byOrder);

// Everything inside, however deep (for counts on shelves and drawers).
export function countInside(id, things = []) {
  let n = 0;
  for (const t of inside(id, things)) n += 1 + countInside(t.id, things);
  return n;
}
export function photosInside(id, things = [], max = 4) {
  const out = [];
  const walk = (pid) => { for (const t of inside(pid, things)) { if (out.length >= max) return; if (t.photos?.[0]) out.push(t.photos[0]); walk(t.id); } };
  walk(id);
  return out;
}

// Is `id` the thing `ancestor` or somewhere inside it? (a box cannot go inside itself)
export function isWithin(id, ancestor, things = []) {
  return pathTo(id, things).some((p) => p.id === ancestor);
}

// Every place a thing can go, for the "where is it" picker: [{ id, label }]
export function placeChoices(things = [], { exclude = null } = {}) {
  const out = [];
  const addThings = (pid, depth) => {
    for (const t of inside(pid, things)) {
      if (exclude && t.id === exclude) continue; // not into itself or anything inside it
      out.push({ id: t.id, label: `${'　'.repeat(depth)}↳ ${t.name || '…'}` });
      addThings(t.id, depth + 1);
    }
  };
  // containers with parts first (that is what this is for), then every other object
  const ids = Object.keys(OBJECTS).sort((a, b) => (OBJECTS[b].parts ? 1 : 0) - (OBJECTS[a].parts ? 1 : 0));
  for (const oid of ids) {
    const o = OBJECTS[oid];
    if (o.secret || ['note', 'card', 'calendar'].includes(o.kind)) continue;
    out.push({ id: oid, label: objName(oid) });
    addThings(oid, 1);
    for (const p of partsOf(oid)) { out.push({ id: p.id, label: `　${objName(oid)} · ${p.name}` }); addThings(p.id, 2); }
  }
  return out;
}
