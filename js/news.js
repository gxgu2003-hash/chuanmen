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

/* ---- 串门: whose house has something new (neighbours.js). Two days back, every house but mine; the list only says that there is something, not what ---- */
export const LATELY = 2 * DAY;
// rows: as the database gives them to me, so nothing private is in them (cloud.js: lately). → Map: world → [{ kind, at, about, ref, object }], the newest first.
// kind: post, thing, piece (something that opens) or room (furniture, walls: only when nothing else came in the same place with it).
export function housesNews({ posts = [], things = [], rooms = [] }, now = Date.now()) {
  const out = new Map(), ok = (t) => t > now - LATELY && t < now + 36e5, add = (w, n) => { if (ok(n.at)) out.set(w, [...(out.get(w) || []), n]); };
  for (const p of posts) if (!p.draft) add(p.world, { kind: 'post', at: at(p.newAt), about: p.title || p.text || p.summary, ref: p.id, object: p.object });
  for (const t of things) if (!t.hidden) add(t.world, { kind: 'thing', at: at(t.created_at), about: t.name, ref: t.id });
  const moved = new Map();
  for (const r of rooms) {
    const [, what, scene = ''] = r.id.match(/^(room|house)(?::([a-z0-9]{4,16}))?$/) || [], open = ['room-open', 'room:for-friends'].includes(r.id); if (!what && !open) continue;
    for (const [k, c] of Object.entries(r.content || {})) if (c?.open && !k.startsWith('@') && !(out.get(r.world) || []).some((n) => n.kind === 'piece' && n.object === (scene ? scene + ':' : '') + 'item-' + k)) add(r.world, { kind: 'piece', at: at(c.newAt), about: c.name, object: (scene ? scene + ':' : '') + 'item-' + k });
    if (open) continue; // the part of a house with private places is written again whenever those change, too: its time says nothing one may know
    const key = r.world + '|' + scene, t = at(r.updated_at); if (t > (moved.get(key)?.at || 0)) moved.set(key, { world: r.world, scene, at: t });
  }
  for (const { world, scene, at: t } of moved.values()) if (!(out.get(world) || []).some((n) => n.kind === 'piece' && Math.abs(n.at - t) < 6e4 && (scene ? n.object.startsWith(scene + ':') : !n.object.includes(':')))) add(world, { kind: 'room', at: t, scene });
  for (const l of out.values()) l.sort((a, b) => b.at - a.at);
  return out;
}
// When I was last in a house, on this device: what came later is new to me.
const BEEN = (me) => 'cm-been-' + me;
export function loadBeen(me) { try { return JSON.parse(localStorage.getItem(BEEN(me))) || {}; } catch { return {}; } }
export function beenIn(me, world) { try { localStorage.setItem(BEEN(me), JSON.stringify({ ...loadBeen(me), [world]: Date.now() })); } catch { /* full */ } }
