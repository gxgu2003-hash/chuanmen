// What is new in a house: a post, a thing or a clickable piece that came within the last day. Its star stays on for whoever has not opened it yet (main.js: sparkles).
// post.newAt and layout.content[id].newAt are written when something first can be seen (content.js); editing later, or moving a piece through 我的库, changes neither.
// No three.js here. bun test/news.js
export const DAY = 864e5;
const at = (v) => { const t = typeof v === 'string' ? Date.parse(v) : v; return Number.isFinite(t) ? t : 0; };

// → Map: object (as it is saved: 'books', 'smroom:item-x') → when its newest part came. rootOf(id) → the object a post or a thing is in.
export function newsOf({ posts = [], things = [], rooms = [] }, rootOf, now = Date.now()) {
  const out = new Map(), add = (o, t) => { t = at(t); if (o && t > now - DAY && t < now + 36e5) out.set(o, Math.max(t, out.get(o) || 0)); }; // an hour ahead: clocks differ
  for (const p of posts) if (!p.draft) add(rootOf(p.object), p.newAt);
  for (const t of things) if (!t.hidden) add(rootOf(t.id), t.createdAt);
  for (const { id, content } of rooms) for (const [k, c] of Object.entries(content || {})) if (c?.open) add(k.startsWith('@') ? '' : (['', 'home'].includes(id) ? '' : id + ':') + 'item-' + k, c.newAt);
  return out;
}
// A piece that can be opened for the first time. old: how the room was saved until now · keep: pieces out of the library, they are not new
export function stampNew(old, room, keep = [], now = Date.now()) {
  if (!room?.content) return room;
  const was = old?.content || {}, added = new Set((room.added || []).map((a) => a.id)), before = new Set((old?.added || []).map((a) => a.id));
  for (const [k, c] of Object.entries(room.content)) {
    if (!c || k.startsWith('@') || keep.includes(k)) continue;
    const w = was[k], fresh = c.open && (w ? !w.open : !added.has(k) || !before.has(k) || !c.newAt);
    const t = fresh ? now : w?.newAt; const { newAt, ...rest } = c; room.content[k] = t ? { ...rest, newAt: t } : rest;
  }
  return room;
}
export const firstShown = (old, post, now = Date.now()) => { const { newAt, ...rest } = post; const t = post.draft ? null : !old || old.draft ? now : old.newAt; return t ? { ...rest, newAt: t } : rest; };

/* ---- what this person has opened already, on this device ---- */
const KEY = (world) => 'cm-seen-' + world;
export function loadSeen(world) { try { const d = JSON.parse(localStorage.getItem(KEY(world))) || {}; return Object.fromEntries(Object.entries(d).filter(([, t]) => t > Date.now() - DAY)); } catch { return {}; } }
export function saveSeen(world, seen) { try { localStorage.setItem(KEY(world), JSON.stringify(seen)); } catch { /* full */ } }
export const stillNew = (news, seen) => new Set([...news].filter(([o, t]) => !(seen[o] >= t)).map(([o]) => o));
