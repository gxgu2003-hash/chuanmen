// Content layer: the ONLY file pages talk to about data.
//
// Two backends, same functions:
//  - local: JSON files in /content + changes saved in this browser (localStorage). Used when js/config.js has no URL.
//  - cloud: Supabase (js/cloud.js). Everybody logs in with email and password, has a house of their own, and can visit the others'.
//    Everything below is about ONE house, the one on show: ?w=<house id> in the address, or my own.
// Pages must `await ready` once before calling the synchronous helpers (isOwner, noteCounts, loadAvailability …).
import { SUPABASE, PERSONAL_SITE } from './config.js';

let C = null; // the cloud module once it is up
// On my own computer, add ?local to the address to try things without touching the live database.
const forceLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]local\b/.test(location.search);
export const backend = SUPABASE.url && SUPABASE.anonKey && !forceLocal ? 'cloud' : 'local';
export const ready = (async () => {
  if (backend !== 'cloud') return;
  try { const m = await import('./cloud.js'); await m.init(); C = m; }
  catch (e) { console.error('Cloud backend failed to start.', e); }
  // Members only. index.html shows the login (gate.js); every other page sends people there.
  if (!isMember() && !/(\/|\/index\.html)$/.test(location.pathname)) { location.replace(siteUrl('index.html')); await new Promise(() => {}); }
})();
export const isCloud = () => !!C;
export const isMember = () => backend !== 'cloud' || !!C?.me();

/* ------------------------------------------------------------------ people and houses */
export const account = () => ({ online: !!C, loggedIn: !!C?.loggedIn(), email: C?.email() || '', me: C?.me() || null });
export const houses = () => (C ? C.worlds().map((w) => ({ ...w, mine: w.id === C.me().world, here: w.id === C.world().id })) : []);
// The address of a page about the house on show (or another one); my own needs no ?w=.
export function pageUrl(page = 'index.html', house = C?.world()?.id) { return house && house !== C.me().world ? `${page}?w=${house}` : page; }
export const memberName = () => C?.me()?.name || '';
export const ownerName = () => (C ? C.world().name : '');
export async function signIn(email, pw) { return cloud().signIn(email, pw); }
export async function signUp(email, pw, who) { return cloud().signUp(email, pw, who); }
export async function resendMail(email) { return cloud().resend(email); }
export const pendingJoin = () => C?.pendingJoin() || null; // { code, name } given when signing up, not used yet
export async function forgotPassword(email) { return cloud().forgot(email); }
export async function setPassword(pw) { return cloud().setPassword(pw); }
export async function signOut() { if (C) return C.signOut(); setOwner(false); }
export async function join(code, name) {
  await cloud().join(code, name);
  if (!(await C.loadSite())) await C.saveSite({ name, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, links: [], cats: [], playlist: [] });
}
export async function rename(name) { return cloud().rename(name); }
export async function invite() { return C ? C.invite() : null; }
export async function newInvite() { return cloud().newInvite(); }
function cloud() { if (!C) throw new Error('no cloud'); return C; }
//
// Data shapes
//   Post  { id, object, title, date, dateEnd?, style, tags[], cover?, summary, body(HTML), draft? }
//   Idea  { id, date, text, tags[] }
//   Site  { name, nameEn, title, bio, avatar?, timezone, links[{label,url}], calLink, cats[], playlist[{label,url}] }
//   Note  { id, text, color, author, pos[x,y,z], normal[x,y,z], scene, createdAt, found, read, published }
//   Thing { id, world, in, name, text, photos[], audio?, link?{url,label}, order?, hidden?, createdAt }  (see things.js)
//   Post  moments use { photos[], text, format:'moment' } instead of cover/summary/body (see post-model.js)

/* ------------------------------------------------------------------ keys */
const KEYS = {
  posts: 'xw-local-posts-v1',
  things: 'xw-local-things-v1',
  ideas: 'xw-local-ideas-v1',
  site: 'xw-local-site-v1',
  notes: 'xw-notes-v1',
  myNotes: 'xw-my-notes-v1',
  owner: 'xw-owner-v1',
  avail: 'xw-avail-v1',
  bookings: 'xw-bookings-v1',
  myBookings: 'xw-my-bookings-v1',
  visitor: 'xw-visitor-v1',
  stories: 'xw-stories-v1',
  play: 'xw-play-v1',
  room: 'xw-local-room-v1',
  house: 'xw-local-house-v1',
  answers: 'xw-seen-answers-v1',
  invited: 'xw-door-invited-v1',
};
export const POSTS_KEY = KEYS.posts;
export const IDEAS_KEY = KEYS.ideas;
const LOCAL_KEY = KEYS.posts; // kept for older imports

/* ------------------------------------------------------------------ storage (swap this section for a backend) */
// Paths are relative to the site root (this file lives in js/), so any page at any depth can use them.
const siteUrl = (path) => new URL('../' + path, import.meta.url).href;

async function getJSON(path, fallback) {
  try {
    const r = await fetch(siteUrl(path), { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    return await r.json();
  } catch (e) {
    console.warn('Could not load', path, e);
    return fallback;
  }
}

// Online, what this device remembers (visits, stories told …) is kept apart for every person and house.
const slotKey = (key) => (C ? `cm-${key}:${C.me()?.id}:${C.world()?.id}` : key);
const putKey = (key, value) => localStorage.setItem(slotKey(key), JSON.stringify(value)); // silent: no change event
function readKey(key, fallback) {
  try {
    const v = localStorage.getItem(slotKey(key));
    return v == null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
}
function writeKey(key, value) {
  putKey(key, value);
  window.dispatchEvent(new CustomEvent('xw:change', { detail: { key } }));
}

export function readLocal(key = LOCAL_KEY) { return readKey(key, []); }
export function writeLocal(list, key = LOCAL_KEY) { writeKey(key, list); }

/* ------------------------------------------------------------------ helpers */
export function uid(prefix = 'p') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function mergeById(base, local) {
  const map = new Map(base.map((p) => [p.id, p]));
  for (const p of local) {
    if (p._deleted) map.delete(p.id);
    else map.set(p.id, { ...p, _local: true });
  }
  return [...map.values()];
}

// Remove fields that only make sense inside this browser.
function clean(item) {
  const out = {};
  for (const [k, v] of Object.entries(item)) if (!k.startsWith('_')) out[k] = v;
  return out;
}

export function byDateDesc(a, b) {
  return String(b.date || '').localeCompare(String(a.date || ''));
}

export function fmtDate(d) {
  if (!d) return '';
  const [y, m, day] = d.split('-');
  return `${y}.${m}${day ? '.' + day : ''}`;
}

export function fmtRange(p) {
  return p.dateEnd && p.dateEnd !== p.date ? `${fmtDate(p.date)} – ${fmtDate(p.dateEnd)}` : fmtDate(p.date);
}

// Call fn whenever saved data changes, in this tab or another tab (for example admin.html open next to the site).
export function onContentChange(fn) {
  const own = (e) => fn(e.detail && e.detail.key);
  const other = (e) => { if (e.key && Object.values(KEYS).includes(e.key)) fn(e.key); };
  window.addEventListener('xw:change', own);
  window.addEventListener('storage', other);
  return () => { window.removeEventListener('xw:change', own); window.removeEventListener('storage', other); };
}

/* ------------------------------------------------------------------ site */
const SITE_FALLBACK = { name: '', links: [], cats: [], playlist: [] };

export async function loadSiteBase() {
  return getJSON('content/site.json', SITE_FALLBACK);
}
export async function loadSite() {
  if (C) return { ...SITE_FALLBACK, name: ownerName(), ...(await C.loadSite()) };
  const base = await loadSiteBase();
  const local = readKey(KEYS.site, null);
  return { ...SITE_FALLBACK, ...base, ...(local || {}) };
}
export async function saveSite(site) { if (C) return C.saveSite(clean(site)); writeKey(KEYS.site, clean(site)); }
// How I arranged the room (see js/room.js); null = the original arrangement.
export async function loadRoom() { return C ? C.loadRoom() : readKey(KEYS.room, null); }
export async function saveRoom(room) { if (!isOwner()) throw new Error('not the owner'); if (C) return C.saveRoom(room); writeKey(KEYS.room, room); }
// Which house it is (house.js builds the usual one when this is null).
let ahead; // gate.js already looked: the answer is used once more
export async function loadHouse() { if (ahead !== undefined) { const h = ahead; ahead = undefined; return h; } return C ? C.loadHouse() : readKey(KEYS.house, null); }
export async function peekHouse() { ahead = undefined; return (ahead = await loadHouse()); }
// The admin's house is the cottage this site began with. Everybody else makes a house first (setup.js).
export const isUnbuilt = (house) => !!C && !house && !C.world().admin;
export async function askRoom(body) { return cloud().askRoom(body); }
export async function saveHouse(house) { if (!isOwner()) throw new Error('not the owner'); if (C) return C.saveHouse(house); writeKey(KEYS.house, house); }
// How often a thought pops up in the room: the first one after `first` seconds, then every `every` minutes (0 = only that one).
export function thoughtTimes(site) {
  const t = site?.thoughts || {}, n = (v, d, a, b) => (v != null && Number.isFinite(+v) ? Math.max(a, Math.min(b, +v)) : d);
  return { first: n(t.first, 30, 5, 600), every: n(t.every, 5, 0, 240) };
}
export function hasLocalSite() { return !C && readKey(KEYS.site, null) != null; }

/* ------------------------------------------------------------------ posts */
export async function loadPosts() {
  if (C) return (await C.loadPosts()).filter((p) => !p.draft).sort(byDateDesc);
  const base = await getJSON('content/posts.json', []);
  return mergeById(base, readLocal(KEYS.posts)).filter((p) => !p.draft).sort(byDateDesc);
}

export async function loadAllPostsForAdmin() {
  if (C) return { base: await C.loadPosts(), local: [] };
  const base = await getJSON('content/posts.json', []);
  return { base, local: readLocal(KEYS.posts) };
}

export async function savePost(post) {
  if (C) return C.savePost(clean(post));
  const local = readLocal(KEYS.posts).filter((p) => p.id !== post.id);
  local.push({ ...clean(post), _savedAt: Date.now() });
  writeLocal(local, KEYS.posts);
}

export async function deletePost(id) {
  if (C) return C.deletePost(id);
  const local = readLocal(KEYS.posts).filter((p) => p.id !== id);
  local.push({ id, _deleted: true, _savedAt: Date.now() });
  writeLocal(local, KEYS.posts);
}

// Drop this browser's change to one post (back to the published version, or gone if it was new).
export function revertPost(id) {
  writeLocal(readLocal(KEYS.posts).filter((p) => p.id !== id), KEYS.posts);
}

/* ------------------------------------------------------------------ things (photographed objects placed in the world) */
// Every thing belongs to a world (a house).
export const worldId = () => (C ? C.world().id : 'local');
let thingsProblem = '';
// '' = fine; otherwise a short reason the owner should know (e.g. the database table is not created yet).
export const thingsStatus = () => thingsProblem;
export async function loadThings() {
  if (C) {
    try { const list = await C.loadThings(); thingsProblem = ''; return isOwner() ? list : list.filter((t) => !t.hidden); }
    catch (e) { thingsProblem = /things|relation|schema|PGRST/i.test(e.message || '') ? 'no-table' : (e.message || 'error'); return []; }
  }
  const list = readLocal(KEYS.things).filter((t) => !t._deleted);
  return isOwner() ? list : list.filter((t) => !t.hidden);
}
export async function saveThing(thing) {
  const t = { ...clean(thing), world: thing.world || worldId(), createdAt: thing.createdAt || new Date().toISOString() };
  if (C) return C.saveThing(t);
  writeLocal([...readLocal(KEYS.things).filter((x) => x.id !== t.id), t], KEYS.things);
}
export async function deleteThing(id) {
  if (C) return C.deleteThing(id);
  writeLocal(readLocal(KEYS.things).filter((x) => x.id !== id), KEYS.things);
}

/* ------------------------------------------------------------------ ideas */
export async function loadIdeas() {
  if (C) return (await C.loadIdeas()).sort(byDateDesc);
  const base = await getJSON('content/ideas.json', []);
  return mergeById(base, readLocal(KEYS.ideas)).sort(byDateDesc);
}
export async function loadAllIdeasForAdmin() {
  const base = await getJSON('content/ideas.json', []);
  return { base, local: readLocal(KEYS.ideas) };
}
export async function saveIdea(idea) {
  if (C) return C.saveIdea(clean(idea));
  const local = readLocal(KEYS.ideas).filter((p) => p.id !== idea.id);
  local.push({ ...clean(idea), _savedAt: Date.now() });
  writeLocal(local, KEYS.ideas);
}
export async function deleteIdea(id) {
  if (C) return C.deleteIdea(id);
  const local = readLocal(KEYS.ideas).filter((p) => p.id !== id);
  local.push({ id, _deleted: true });
  writeLocal(local, KEYS.ideas);
}

/* ------------------------------------------------------------------ publishing (local files) */
// The final lists to write into content/*.json: published files + this browser's changes, cleaned.
export async function buildExport() {
  if (C) return { 'posts.json': (await C.loadPosts()).sort(byDateDesc), 'ideas.json': (await C.loadIdeas()).sort(byDateDesc), 'site.json': await loadSite() };
  const posts = mergeById(await getJSON('content/posts.json', []), readLocal(KEYS.posts)).sort(byDateDesc).map(clean);
  const ideas = mergeById(await getJSON('content/ideas.json', []), readLocal(KEYS.ideas)).sort(byDateDesc).map(clean);
  const site = clean(await loadSite());
  return { 'posts.json': posts, 'ideas.json': ideas, 'site.json': site };
}

// Copy what everybody can see on my personal site into my house here. Pictures stay where they are and are linked.
export async function importPersonalSite() {
  if (!cloud().me().admin || !isOwner()) throw new Error('not yours');
  const get = async (q) => {
    const r = await fetch(`${PERSONAL_SITE.url}/rest/v1/${q}`, { headers: { apikey: PERSONAL_SITE.anonKey } });
    if (!r.ok) throw new Error('personal site ' + r.status);
    return r.json();
  };
  const [posts, ideas, things, topics] = await Promise.all([get('posts?select=id,data'), get('ideas?select=id,data'), get('things?select=id,parent,data'), get('site?select=id,data&id=in.(site,room)')]);
  const flat = (rows) => rows.map((r) => ({ ...r.data, id: r.id })), topic = (id) => topics.find((t) => t.id === id)?.data;
  await C.importAll({ posts: flat(posts), ideas: flat(ideas), things, site: topic('site'), room: topic('room') });
  return { posts: posts.length, ideas: ideas.length, things: things.length };
}

// Photos, audio, video → a public URL (cloud), or an inline data URL for images (local).
export async function uploadMedia(file, name) {
  if (C) return C.uploadMedia(file, name);
  if (!/^image\//.test(file.type)) throw new Error('local mode cannot store audio/video');
  return await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
}

// After the exported files have replaced content/*.json, the browser copies are no longer needed.
export function clearLocalContent() {
  for (const k of [KEYS.posts, KEYS.ideas, KEYS.site]) localStorage.removeItem(k);
  window.dispatchEvent(new CustomEvent('xw:change', { detail: { key: 'all' } }));
}

export function localChangeCount() {
  if (C) return 0;
  return readLocal(KEYS.posts).length + readLocal(KEYS.ideas).length + (hasLocalSite() ? 1 : 0);
}

/* ------------------------------------------------------------------ owner mode */
// Local: a switch on this device. Cloud: this is my own house (and I am not "viewing as a visitor").
export function isOwner() { return C ? C.isOwner() : readKey(KEYS.owner, false) === true; }
export function canBeOwner() { return C ? C.loggedInAsOwner() : true; }
export const cameFromEmailLink = () => !!(C && C.cameFromEmailLink());
export function setOwner(on) { if (C) return C.setOwner(on); writeKey(KEYS.owner, !!on); }

/* ------------------------------------------------------------------ visitor notes */
export const NOTE_COLORS = ['#FFE58A', '#FFB8B0', '#B8E3C9', '#B9D7F5', '#E4CCF5'];
export const NOTE_MAX = 280;

function allNotes() { return readKey(KEYS.notes, []); }
function writeNotes(list) { writeKey(KEYS.notes, list); }
function myNoteIds() { return new Set(readKey(KEYS.myNotes, [])); }

// Owner sees every note. A visitor sees published notes and the ones posted from this device.
export async function loadNotes() { return (await everyNote()).filter((n) => !isReply(n)); }
async function everyNote() {
  if (C) return C.loadNotes();
  const mine = myNoteIds();
  const owner = isOwner();
  return allNotes()
    .map((n) => ({ ...n, mine: mine.has(n.id) }))
    .filter((n) => owner || n.published || n.mine)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export async function getNote(id) {
  const note = (await loadNotes()).find((n) => n.id === id) || null;
  if (!note && C) window.dispatchEvent(new CustomEvent('xw:change', { detail: { key: 'xw-notes' } })); // deleted meanwhile: take it off the wall too
  return note;
}

export async function submitNote({ text, color, author, pos, normal, scene }) {
  const t = String(text || '').trim().slice(0, NOTE_MAX);
  if (!t) throw new Error('empty note');
  const note = {
    id: uid('n'),
    text: t,
    color: NOTE_COLORS.includes(color) ? color : NOTE_COLORS[0],
    author: String(author || '').trim().slice(0, 40),
    pos: Array.isArray(pos) ? pos.slice(0, 3).map(Number) : [0, 1, 0],
    normal: Array.isArray(normal) ? normal.slice(0, 3).map(Number) : [0, 1, 0],
    scene: scene || 'home',
    createdAt: new Date().toISOString(),
    found: false,
    read: false,
    published: false,
  };
  if (C) { await C.submitNote(note); return { ...note, mine: true }; }
  writeNotes([...allNotes(), note]);
  writeKey(KEYS.myNotes, [...myNoteIds(), note.id]);
  return { ...note, mine: true };
}

function patchNote(id, patch) {
  if (C) return C.patchNote(id, patch);
  writeNotes(allNotes().map((n) => (n.id === id ? { ...n, ...patch } : n)));
}
// Only the owner can change a note's state.
export async function markNoteFound(id) { if (isOwner()) return patchNote(id, { found: true }); }
export async function markNoteRead(id) { if (isOwner()) return patchNote(id, { found: true, read: true }); }
export async function setNotePublished(id, on) { if (isOwner()) return patchNote(id, { found: true, published: !!on }); }
// The furniture a note was stuck on has moved: the note goes along.
export async function moveNote(id, pos, normal) { if (isOwner()) return patchNote(id, { pos, normal }); }
export async function deleteNote(id) { if (!isOwner()) return; if (C) return C.deleteNote(id); writeNotes(allNotes().filter((n) => n.id !== id)); }

export function noteCounts() {
  const list = (C ? C.notesCache() : allNotes()).filter((n) => !isReply(n));
  return {
    total: list.length,
    unfound: list.filter((n) => !n.found).length,
    unread: list.filter((n) => n.found && !n.read).length,
    published: list.filter((n) => n.published).length,
  };
}

/* ------------------------------------------------------------------ replies to my ideas */
// A reply is kept next to the sticky notes (same table, same rules: anyone may add one, only I can publish or delete),
// with scene = "idea|<idea id>" or "idea|<idea id>|<reply it answers>" and no place in the room.
// My own answers carry color 'me'; that only counts once published, which only I can do.
const isReply = (n) => String(n.scene || '').startsWith('idea|');
function toReply(n) {
  const [, ideaId, parent] = n.scene.split('|');
  return { ...n, ideaId, parent: parent || null, byOwner: C ? n.byOwner : n.color === 'me' && !!n.published };
}
export async function loadReplies(ideaId = null) { // oldest first
  return (await everyNote()).filter(isReply).map(toReply).filter((r) => !ideaId || r.ideaId === ideaId)
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}
export async function submitReply({ ideaId, parent = null, to = parent, text, author }) {
  const t = String(text || '').trim().slice(0, NOTE_MAX);
  if (!t) throw new Error('empty reply');
  const me = isOwner();
  const note = {
    id: uid('r'), text: t, color: me ? 'me' : 'visitor', author: me ? '' : String(author || '').trim().slice(0, 40), pos: null, normal: null,
    scene: ['idea', ideaId, parent].filter(Boolean).join('|'), createdAt: new Date().toISOString(), found: false, read: false, published: false,
  };
  if (C) await C.submitNote(note);
  else { writeNotes([...allNotes(), note]); writeKey(KEYS.myNotes, [...myNoteIds(), note.id]); }
  if (!me) return;
  await patchNote(note.id, { found: true, read: true, published: true });
  const all = await loadReplies(ideaId); // an answer needs its question: make that public too
  for (const id of new Set([parent, to])) if (all.some((r) => r.id === id && !r.published)) await patchNote(id, { found: true, read: true, published: true });
}
export async function publishReply(r, on) { if (isOwner()) return patchNote(r.id, { found: true, read: true, published: !!on, color: 'visitor' }); }
export async function markReplyRead(id) { if (isOwner()) return patchNote(id, { found: true, read: true }); }
export async function deleteReply(r) { // with everything said under it
  for (const s of (await loadReplies(r.ideaId)).filter((x) => x.parent === r.id)) await deleteNote(s.id);
  return deleteNote(r.id);
}
// Visitors: answers from me, in conversations they started, that this device has not shown yet.
export async function newAnswers() {
  if (isOwner()) return [];
  const all = await loadReplies(), seen = new Set(readKey(KEYS.answers, []));
  const mine = new Set(all.filter((r) => r.mine).flatMap((r) => [r.id, r.parent]));
  return all.filter((r) => r.byOwner && mine.has(r.parent) && !seen.has(r.id));
}
export function seeAnswers(list) {
  const seen = new Set(readKey(KEYS.answers, [])), fresh = list.filter((r) => r.byOwner && !seen.has(r.id));
  if (fresh.length) putKey(KEYS.answers, [...seen, ...fresh.map((r) => r.id)].slice(-500));
}

// Answered = I made it public and said something after it in the same conversation. `all` = every reply, or those to one idea.
export function isAnswered(r, all) {
  return !!r.published && all.some((a) => a.byOwner && a.parent === (r.parent || r.id) && a.createdAt > r.createdAt);
}
// The door to my inner world (ideas.html): it opens for someone once I have answered this many of their replies.
// Public replies are read from the database, so this cannot be reached by replying alone. Counted per device, like everything a visitor does.
export const DOOR_NEEDS = 10;
export async function innerDoor() {
  if (isOwner()) return { open: true, count: 0, needs: DOOR_NEEDS };
  const all = await loadReplies();
  const count = all.filter((r) => r.mine && !r.byOwner && isAnswered(r, all)).length;
  return { open: count >= DOOR_NEEDS, count, needs: DOOR_NEEDS };
}

export function onNotesChange(fn) {
  return onContentChange((key) => { if (key === KEYS.notes || key === KEYS.owner || key === 'all' || key === 'xw-notes' || key === 'xw-owner') fn(); });
}

/* ------------------------------------------------------------------ calendar: open hours + booking requests */
// Availability is a list of one-hour slots in MY time zone: "YYYY-MM-DDTHH" (e.g. "2026-12-18T14" = 14:00–15:00).
// Booking { id, slot, name, contact, topic, createdAt, status: 'pending'|'accepted'|'declined' }
export function loadAvailability() { return C ? new Set(C.availabilityCache()) : new Set(readKey(KEYS.avail, [])); }
export async function saveAvailability(set) { if (!isOwner()) return; if (C) return C.saveAvailability(set); writeKey(KEYS.avail, [...set].sort()); }

function allBookings() { return readKey(KEYS.bookings, []); }
function myBookingIds() { return new Set(readKey(KEYS.myBookings, [])); }

// Owner sees every request. A visitor sees only their own, plus which slots are taken (no names).
export function loadBookings() {
  if (C) return C.bookingsCache().map((b) => ({ ...b, mine: !!b.mine }));
  const mine = myBookingIds();
  const owner = isOwner();
  return allBookings()
    .map((b) => ({ ...b, mine: mine.has(b.id) }))
    .filter((b) => owner || b.mine)
    .sort((a, b) => String(a.slot).localeCompare(String(b.slot)));
}
export function takenSlots() {
  if (C) return new Set(C.takenCache());
  return new Set(allBookings().filter((b) => b.status !== 'declined').map((b) => b.slot));
}
export async function submitBooking({ slot, name, contact, topic }) {
  if (!loadAvailability().has(slot) || takenSlots().has(slot)) throw new Error('slot not open');
  const b = {
    id: uid('b'), slot,
    name: String(name || '').trim().slice(0, 60),
    contact: String(contact || '').trim().slice(0, 120),
    topic: String(topic || '').trim().slice(0, 500),
    createdAt: new Date().toISOString(), status: 'pending',
  };
  if (!b.name || !b.contact) throw new Error('name and contact required');
  if (C) { await C.submitBooking(b); return { ...b, mine: true }; }
  writeKey(KEYS.bookings, [...allBookings(), b]);
  writeKey(KEYS.myBookings, [...myBookingIds(), b.id]);
  return { ...b, mine: true };
}
export async function setBookingStatus(id, status) {
  if (!isOwner()) return;
  if (C) return C.setBookingStatus(id, status);
  writeKey(KEYS.bookings, allBookings().map((b) => (b.id === id ? { ...b, status } : b)));
}
export function bookingCounts() {
  const list = C ? C.bookingsCache() : allBookings();
  return { pending: list.filter((b) => b.status === 'pending').length, accepted: list.filter((b) => b.status === 'accepted').length };
}

/* ------------------------------------------------------------------ visitor progress (this device) */
// { visits, lastVisit, seconds, found:[objectIds], badges:[ids], waves, pets, waters }
const VISITOR0 = { visits: 0, lastVisit: '', seconds: 0, found: [], badges: [], waves: 0, pets: 0, waters: 0 };
export function loadVisitor() { return { ...VISITOR0, ...readKey(KEYS.visitor, {}) }; }
export function wasInvited() { return readKey(KEYS.invited, false); } // told once that the door is open
export function setInvited() { putKey(KEYS.invited, true); }
export function saveVisitor(v) { putKey(KEYS.visitor, v); } // silent: no change event

// Earlier stories this visitor has unlocked (unlock.js): { ids: [postIds], lastVisit: n }
export function loadStories() { return { ids: [], lastVisit: 0, ...readKey(KEYS.stories, {}) }; }
export function saveStories(s) { putKey(KEYS.stories, s); }

// Shared counters that the owner sees (waves, garden water level). With a backend these become server counters.
const PLAY0 = { waves: 0, water: 0, lastWatered: '' };
export function loadPlay() { return C ? { ...PLAY0, ...C.playCache() } : { ...PLAY0, ...readKey(KEYS.play, {}) }; }
export async function bumpPlay(key, n = 1) {
  if (C) return { ...PLAY0, ...(await C.bumpPlay(key)) };
  const p = loadPlay();
  p[key] = (p[key] || 0) + n;
  if (key === 'water') p.lastWatered = new Date().toISOString();
  localStorage.setItem(KEYS.play, JSON.stringify(p));
  return p;
}
