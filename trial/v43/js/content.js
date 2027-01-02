// Content layer: the ONLY file pages talk to about data.
//
// Two backends, same functions:
//  - local: JSON files in /content + changes saved in this browser (localStorage). Used when js/config.js has no URL.
//  - cloud: Supabase (js/cloud.js). Everybody logs in with email and password, has a house of their own, and can visit the others'.
//    Everything below is about ONE house, the one on show: ?w=<house id> in the address, or my own.
// Pages must `await ready` once before calling the synchronous helpers (isOwner, noteCounts, loadAvailability …).
import { cleanLands, knowLands } from './lands.js';
import { SUPABASE, PERSONAL_SITE } from './config.js';
import { MAX_LIB, cleanLibrary, settleLibrary, takeOut, moved, libObject } from './library.js';
import { stampNew, firstShown, housesNews, beenIn, loadBeen, LATELY } from './news.js';

let C = null; // the cloud module once it is up
// On my own computer, add ?local to the address to try things without touching the live database.
const forceLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]local\b/.test(location.search);
export const backend = SUPABASE.url && SUPABASE.anonKey && !forceLocal ? 'cloud' : 'local';
export const ready = (async () => {
  if (backend !== 'cloud') return;
  try { const m = await import('./cloud.js'); await m.init(); C = m; }
  catch (e) { console.error('Cloud backend failed to start.', e); }
  if (C?.fromTheTrial()?.done) await tellOthers().catch((e) => console.warn('from the trial', e));
  // Members, and guests with a link to a house. index.html shows the login (gate.js); every other page sends people there.
  if (!isMember() && !(isGuest() && /\/card\.html$/.test(location.pathname)) && !(C && /\/plaza\.html$/.test(location.pathname) && /[?&]e=/.test(location.search)) && !/(\/|\/index\.html)$/.test(location.pathname)) { location.replace(siteUrl('index.html')); await new Promise(() => {}); }
})();
// What came over from the trial version: null, or { done, doubt, use } (carry.js)
export const fromTheTrial = () => C?.fromTheTrial() || null;
export async function useFromTrial(trial) { const c = C.fromTheTrial(); for (const d of c.doubt) await c.use(d, trial); await tellOthers(); }
async function tellOthers() { const s = await C.loadScenes(); if (s) { const all = cleanScenes(s); await C.saveScenes(all, forOthers(all, await C.loadRoom(''), true)); } } // the rows others read, made again
export const isCloud = () => !!C;
export const isMember = () => backend !== 'cloud' || !!C?.me();
export const isGuest = () => !!C?.isGuest(); // no account, came with a link: may look at what is open, nothing else

/* ------------------------------------------------------------------ people and houses */
export const account = () => ({ online: !!C, loggedIn: !!C?.loggedIn(), email: C?.email() || '', me: C?.me() || null });
export const houses = () => (C ? C.worlds().map((w) => ({ ...w, mine: w.id === C.me()?.world, here: w.id === C.world().id })) : []);
// The address of a page about the house on show (or another one); my own needs no ?w=.
export function pageUrl(page = 'index.html', house = C?.world()?.id) { return house && house !== C.me()?.world ? `${page}?w=${house}${isGuest() && invited ? `&code=${encodeURIComponent(invited)}` : ''}` : page; }
const invited = new URLSearchParams(location.search).get('code') || ''; // a guest's invitation stays with them while they walk around
// One scene of a house: '' is the house itself; the others are in the list of scenes (loadScenes). view: garden, studio, office
export function sceneUrl(scene = '', view = '', more = '') {
  const u = new URL(pageUrl('index.html'), location.href);
  if (scene) u.searchParams.set('s', scene);
  if (view) u.searchParams.set('v', view);
  if (more) u.searchParams.set(more, '');
  if (forceLocal) u.searchParams.set('local', '');
  return u.pathname + u.search.replace(/=(?=&|$)/g, '');
}
// The address to send to anybody, account or not: it names the house, the scene, and what is open there ('#/p/…' gets lost in some apps).
export function shareUrl(post, place = 'home') { // a post, or a scene
  const u = new URL(siteUrl('index.html').replace(/index\.html$/, '')), at = post ? placeOf(saved(post.object)) : place;
  if (C) u.searchParams.set('w', C.world().id);
  if (!FIXED.includes(at)) u.searchParams.set('s', at); else if (at !== 'home') u.searchParams.set('v', at);
  if (post) u.searchParams.set('p', post.id);
  return u.href;
}
// Would somebody without an account find this post? null = yes, otherwise the place that is private or put away.
export function closedPlace(post) { const at = placeOf(saved(post.object)); return isOpen(at) ? null : at; }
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
  localStorage.setItem(NO_HOUSE(), '1');
  if (!(await C.loadSite())) await C.saveSite({ name, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, links: [], cats: [], playlist: [] });
}
// The house a new member visits first (of whoever invited them), and whether this member's own house is still to be built.
export const hostHouse = () => { const l = (C?.worlds() || []).filter((w) => w.id !== C.me()?.world); return (l.find((w) => w.owner === C.me()?.host) || l.find((w) => w.admin))?.id || ''; };
const NO_HOUSE = () => `cm-no-house:${C?.me()?.id}`;
export const needsHouse = () => !!C?.me() && !C.me().admin && localStorage.getItem(NO_HOUSE()) === '1';
export async function rename(name) { return cloud().rename(name); }
export async function invite() { return C ? C.invite() : null; }
export async function newInvite() { return cloud().newInvite(); }
export const isAdmin = () => !!C?.me()?.admin;
export async function sendFeedback(f) { return cloud().sendFeedback(f); }
export async function loadFeedback(own = false) { return cloud().loadFeedback(own); }
export async function answerFeedback(id, status, answer = '') { return cloud().answerFeedback(id, status, answer); }
export async function deleteFeedback(id) { return cloud().deleteFeedback(id); }
export async function want(what) { return cloud().want(what); }
export async function loadNumbers() { return cloud().numbers(); }
export async function sendTaps(list) { return cloud().sendTaps(list); }
export async function tapsReport() { return cloud().tapsReport(); }
export async function setAiCap(id, dollars) { return cloud().setAiCap(id, dollars); }
export async function setMemberInvites(n) { return cloud().setMemberInvites(n); }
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
  scenes: 'xw-local-scenes-v1',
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
// The owner's day (schedule.js, days-card.js). ownDays: all of it, for the owner; dayNow: { act, text }, { hidden } or null (the usual day), for everybody else.
export async function ownDays() { return (C ? await C.loadDays() : readKey(KEYS.site + '-days', null)) || null; }
export async function saveDays(days) { const { own, ...d } = days; if (C) return C.saveDays(d); writeKey(KEYS.site + '-days', d); }
export async function dayNow() { return C ? C.dayNow() : null; }
// 我的相册 (polaroid.js), newest first; mine, wherever I am.
export async function loadAlbum() { const l = (C ? await C.loadAlbum() : readKey(KEYS.site + '-album', null))?.photos; return Array.isArray(l) ? l.filter((p) => p?.id && typeof p.src === 'string') : []; }
export async function saveAlbum(photos) { if (C) return C.saveAlbum(photos); writeKey(KEYS.site + '-album', { photos }); }
// Things of my own making, in any of my rooms: [{ id, name, cat, model }]. For gift.js.
export async function myThings() {
  const rows = C ? await C.myRooms() : [], out = [];
  for (const { id, data } of rows) if (/^room(:[a-z0-9]{4,16})?$/.test(id)) for (const part of [data, data?.garden, data?.studio, data?.office]) for (const a of part?.added || []) if (a?.kind === 'own' && !a.gone && !a.photo && Array.isArray(a.model?.parts)) out.push({ id: a.id, name: String(a.name || '物品'), cat: a.cat, model: { ...(a.redo || a.model), ...(a.fx || a.model.fx ? { fx: a.fx || a.model.fx } : {}) } });
  return out;
}
// All that could be put on the plaza (plaza-pick.js), read from my own rows wherever I am.
export async function plazaThings() { const c = cloud(), [rooms, houses, lib] = await Promise.all([c.myRooms(), c.myHouses(), c.loadLibrary()]); return { rooms, houses, library: cleanLibrary(lib).items }; }
// One thing into 我的库 from anywhere (plaza-hand.js). Twice the same id: once.
export async function addToLibrary(item) { const lib = cleanLibrary(await cloud().loadLibrary()); if (lib.items.some((x) => x.id === item.id)) return; if (lib.items.length >= MAX_LIB) throw new Error('library full'); lib.items.push(item); if (cleanLibrary(lib).items.length !== lib.items.length) throw new Error('not for the library'); await C.saveLibrary(lib); }
export const plaza = (f, args = {}) => cloud().plaza(f, args); // js/plaza.js
export const likesOf = (items, plaza) => cloud().likesOf(items, plaza); // likes.js
export const likeIt = (item, yes, plaza) => cloud().likeIt(item, yes, plaza);
export const eventCard = (c) => cloud().eventCard(c); // what its link shows, account or not
export const give = (data, card) => cloud().give(C.world().id, data, card);
export const giveTo = (world, data, card) => cloud().give(world, data, card); // from the plaza
export async function myGifts() { return C && canBeOwner() ? C.myGifts() : []; }
export const takeGift = (id) => cloud().takeGift(id);
// How the little person looks (avatar.js: LOOK), part of the site's data.
export async function saveLook(look) { return saveSite({ ...((C ? await C.rawSite() : await loadSite()) || {}), look }); }
export async function saveSite(site) { if (C) return C.saveSite(clean(site)); writeKey(KEYS.site, clean(site)); }
/* A house is one scene to begin with. More can be added: rooms made the same way as the first (setup.js), each with its own
   `house` and `room`, and the garden, which comes ready-made. The address says which one is on show: ?s=<id>. */
const askedScene = new URLSearchParams(location.search).get('s') || '';
let scene = /^[a-z0-9]{4,16}$/.test(askedScene) ? askedScene : '';
// How many rooms besides the first home, and whether another scene may be opened (js/plan.js). Whoever has more already keeps them.
export const plan = () => C?.myPlan() || null;
export const maxRooms = () => (plan()?.pro ? 20 : 6);
export const moreScenes = () => !plan() || plan().pro;
export async function askPro(why) { return cloud().askPro(why); }
export async function planList() { return cloud().planList(); }
export async function setPlan(id, live) { return cloud().setPlan(id, live); }
export const sceneId = () => scene;
export const useScene = (id) => { scene = id; };
const inScene = (key, id) => (id ? `${key}:${id}` : key);
// { garden, hidden: [ids that only I see], list: [{ id, name, off, gone, on }], goneAt: { garden: when } }. off: not there; gone (goneAt for the built-in places): deleted at
// that time, and for a week in 最近删除. Off without a time: replaced by 让 AI 重新做, or put away before there was a bin; kept. on: an upper floor, and of which place. Visitors get the open ones only.
export async function loadScenes() {
  if (scenesAhead) { const s = scenesAhead; scenesAhead = null; return s; }
  const all = cleanScenes(C ? await C.loadScenes() : readKey(KEYS.scenes, null));
  if (canBeOwner()) allScenes = all;
  knowLands(all.lands);
  return isOwner() || !canBeOwner() ? all : openScenes(all, Object.keys(all.only || {}));
}
let scenesAhead = null, allScenes = null; // gate.js already looked · my own, for saving
export async function peekScenes() { scenesAhead = null; return (scenesAhead = await loadScenes()); }
const FIXED = ['home', 'garden', 'studio', 'office'];
// Who may see what: 'all', 'friends' or 'me'. A place for friends is in `hidden` like a private one, and in `friends` too; a piece (the calendar, a bookcase)
// is in `only`: { <object>: 'friends' | 'me' }. So whatever does not know about friends takes it for private. shut: what is closed to whoever looks.
const someFriends = (s) => { const l = (Array.isArray(s?.friends) ? s.friends : []).filter((x) => s.hidden?.includes(x)); return l.length ? { friends: l } : {}; };
const someOnly = (s) => { const l = Object.entries(s?.only || {}).filter(([k, v]) => /^[\w:-]{1,80}$/.test(k) && ['friends', 'me'].includes(v)); return l.length ? { only: Object.fromEntries(l) } : {}; };
export const levelOf = (s, id) => (!s.hidden.includes(id) ? 'all' : s.friends?.includes(id) ? 'friends' : 'me');
export const withLevel = (s, id, level) => ({ ...s, hidden: [...s.hidden.filter((x) => x !== id), ...(level === 'all' ? [] : [id])], friends: [...(s.friends || []).filter((x) => x !== id), ...(level === 'friends' ? [id] : [])] });
const whole = (o) => { o = String(o || '').split('/')[0]; return /(^|:)calendar$/.test(o) ? 'calendar' : o; }, wholeOf = (object) => whole(saved(object)); // one calendar, wherever it hangs
export const thingLevel = (s, object) => s.only?.[wholeOf(object)] || 'all';
export const withThingLevel = (s, object, level) => { const { [wholeOf(object)]: _, ...only } = s.only || {}; return { ...s, only: level === 'all' ? only : { ...only, [wholeOf(object)]: level } }; };
export const isShut = (s, object) => (isOwner() ? false : preview() ? !!allScenes?.only?.[wholeOf(object)] : !!s.shut?.includes(wholeOf(object)));
export const setFeature = (id, on) => C.setFeature(id, on);
export const loadFriends = () => C.loadFriends(), knowsFriends = () => C.knowsFriends();
export const saveFriends = (list) => C.saveFriends(list);
// The rows others read: 'scenes' and 'room-open' for everybody, 'room:for-friends' for friends (empty when there is nothing only for them).
function forOthers(s, room, all = false) {
  const kind = { ...s, hidden: s.hidden.filter((x) => !s.friends?.includes(x)) }, some = !!(s.friends?.length || Object.keys(s.only || {}).length);
  return [...(all ? [{ id: 'scenes', data: openScenes(s, Object.keys(s.only || {})) }] : []), { id: 'room-open', data: publicRoom(room, shutPlaces(s)) },
    { id: 'room:for-friends', data: some ? { scenes: openScenes(kind, Object.keys(s.only || {}).filter((k) => s.only[k] === 'me')), room: publicRoom(room, shutPlaces(kind)) } : {} }];
}
const cleanScenes = (s) => ({ garden: !!s?.garden, ...(s?.noPhotos ? { noPhotos: true } : {}), caps: Object.fromEntries(Object.entries(s?.caps || {}).filter(([k, v]) => isPlace(k) && Number.isInteger(v) && v >= 0 && v <= 30)), goneAt: Object.fromEntries(Object.entries(s?.goneAt || {}).filter(([k, v]) => k !== 'home' && FIXED.includes(k) && Number.isFinite(v))), away: (Array.isArray(s?.away) ? s.away : []).filter((x) => x !== 'home' && FIXED.includes(x)), hidden: (Array.isArray(s?.hidden) ? s.hidden : []).filter((x) => typeof x === 'string'),
  ...someFriends(s), ...someOnly(s), ...(Array.isArray(s?.shut) && s.shut.length ? { shut: s.shut.filter((x) => typeof x === 'string') } : {}),
  list: (Array.isArray(s?.list) ? s.list : []).filter((x) => /^[a-z0-9]{4,16}$/.test(x?.id)).map((x) => ({ id: x.id, name: String(x.name || '场景').slice(0, 24), ...(x.page ? { page: true } : {}), ...(x.off ? { off: true } : {}), ...(x.off && Number.isFinite(x.gone) ? { gone: x.gone } : {}), ...(FIXED.includes(x.from) ? { from: x.from } : {}), ...(isPlace(x.on) && x.on !== x.id ? { on: x.on } : {}) })),
  links: (Array.isArray(s?.links) ? s.links : []).filter((l) => isPlace(l?.a) && isPlace(l?.b) && l.a !== l.b).slice(0, 24).map((l) => ({ a: l.a, b: l.b, ...(l.apart ? { apart: true } : { as: side(l.as), bs: side(l.bs), shift: Number.isFinite(l.shift) ? Math.max(-20, Math.min(20, l.shift)) : 0 }) })),
  ...(Array.isArray(s?.sets) && s.sets.length ? { sets: cleanSets(s.sets) } : {}), ...(s?.spots ? { spots: cleanSpots(s.spots) } : {}), ...(Array.isArray(s?.lands) && s.lands.length ? { lands: cleanLands(s.lands) } : {}) });
const cleanSets = (l) => { const met = new Set(); return (Array.isArray(l) ? l : []).filter((g) => /^[a-z0-9-]{1,40}$/.test(g?.id) && Array.isArray(g.rooms)).slice(0, 30).map((g) => ({ id: g.id, name: String(g.name || '').slice(0, 24), ...(typeof g.around === 'string' ? { around: g.around.slice(0, 12) } : {}), rooms: g.rooms.filter((id) => isPlace(id) && !met.has(id) && met.add(id)) })).filter((g) => g.rooms.length); };
const cleanSpots = (o) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => isPlace(k) && ['x', 'z', 'r'].every((q) => Number.isFinite(v?.[q]) && Math.abs(v[q]) < 300)).slice(0, 60).map(([k, v]) => [k, { x: Math.round(v.x * 1000) / 1000, z: Math.round(v.z * 1000) / 1000, r: v.r }]));
const isPlace = (id) => id === 'home' || (typeof id === 'string' && /^[a-z0-9]{4,16}$/.test(id)), side = (s) => (['north', 'west', 'east', 'south'].includes(s) ? s : '');
const shutPlaces = (s) => [...new Set([...s.hidden, ...Object.keys(s.goneAt || {})])]; // private, or deleted: nobody else sees what is there
const openScenes = (s, shut = []) => ({ ...(shut.length ? { shut } : {}), caps: s.caps, ...(s.noPhotos ? { noPhotos: true } : {}), garden: s.garden && !s.hidden.includes('garden'), away: s.away, hidden: shutPlaces(s).filter((x) => FIXED.includes(x)), list: s.list.filter((x) => !x.off && !s.hidden.includes(x.id)), links: s.links.filter((l) => !s.hidden.includes(l.a) && !s.hidden.includes(l.b)),
  ...(s.lands ? { lands: s.lands.filter((l) => !l.off) } : {}), ...(s.sets ? { sets: s.sets.map((g) => ({ ...g, rooms: g.rooms.filter((id) => mayShow(s, id)) })).filter((g) => g.rooms.length) } : {}), ...(s.spots ? { spots: Object.fromEntries(Object.entries(s.spots).filter(([id]) => mayShow(s, id))) } : {}) });
const mayShow = (s, id) => !s.hidden.includes(id) && (id === 'home' || s.list.some((x) => x.id === id && !x.off));
export async function saveScenes(s) {
  if (!isOwner()) throw new Error('not the owner');
  s = cleanScenes(s);
  if (C) await C.saveScenes(s, forOthers(s, await C.loadRoom(''), true)); else writeKey(KEYS.scenes, s);
  allScenes = s; knowLands(s.lands);
}
// 自己的周围 (lands.js): one more, one deleted (it waits a week like everything else), one back
export const withLand = (s, land) => ({ ...s, lands: [...(s.lands || []), land] });
export const changeLand = (s, id, off) => ({ ...s, lands: (s.lands || []).map((l) => { if (l.id !== id) return l; const { off: _, gone, ...rest } = l; return off ? { ...rest, off: true, gone: Date.now() } : rest; }) });
// The places of the house itself that whoever looks may see. The cottage has all four.
export const placesOf = (scenes) => (C && !C.world().admin ? ['home', ...(scenes.garden ? ['garden'] : [])] : FIXED).filter((p) => !scenes.away?.includes(p)).filter((p) => isOwner() || !scenes.hidden.includes(p));
// A built-in place (garden, studio, office) leaves the row of scenes, or returns to it. Nothing in it is changed.
export const putAway = (s, place) => ({ ...s, garden: place === 'garden' ? false : s.garden, away: [...new Set([...(s.away || []), place])] });
export const bringBack = (s, place) => ({ ...s, garden: place === 'garden' || s.garden, away: (s.away || []).filter((p) => p !== place) });
/* ---------- 最近删除 (bin.js): a week to change one's mind ---------- */
export const WEEK = 7 * 864e5;
export const daysLeft = (at) => Math.max(0, Math.ceil((at + WEEK - Date.now()) / 864e5));
export const sceneCount = (s) => s.list.filter((x) => !x.off).length;
const deletedPlace = (id) => !!allScenes && (!!allScenes.goneAt[id] || allScenes.list.some((x) => x.id === id && x.off && x.gone));
// Everything that can come back: [{ id, name, gone, builtIn, replaced }]
export const deletedPlaces = (s) => [...s.list.filter((x) => x.off).map((x) => ({ id: x.id, name: x.name, gone: x.gone, replaced: !x.gone && !!x.from })),
  ...(s.away || []).filter((p) => s.goneAt[p] || (C.world().admin && s.list.some((x) => x.from === p)) || s.list.some((x) => x.from === p)).map((p) => ({ id: p, gone: s.goneAt[p], builtIn: true, replaced: !s.goneAt[p] }))].filter((p) => !p.gone || p.gone + WEEK > Date.now());
const floorsOn = (s, id) => { const up = s.list.find((x) => x.on === id && !x.off); return up ? [up.id, ...floorsOn({ ...s, list: s.list.filter((x) => x !== up) }, up.id)] : []; }; // what stands on it goes with it
export const withFloors = (s, id) => [id, ...floorsOn(s, id)];
// How much is written in a place (and on the floors above it), for the question before it is deleted.
export async function whatIsIn(id) {
  const s = cleanScenes(await C.loadScenes()), ids = [id, ...floorsOn(s, id)], [posts, things] = await Promise.all([C.loadPosts(), C.loadThings()]), root = rootOf(things);
  return { floors: ids.length - 1, posts: posts.filter((p) => ids.includes(placeOf(p.object))).length, things: things.filter((x) => ids.includes(placeOf(root(x.in)))).length };
}
const rootOf = (things) => { const up = new Map(things.map((x) => [x.id, x.in])), root = (p, n = 0) => (up.has(p) && n < 30 ? root(up.get(p), n + 1) : p); return root; };
// ops: its furniture goes to 我的库 first (library.js: storing)
export async function deletePlace(id, ops = null) {
  if (ops?.length) { const at = FIXED.includes(id) ? '' : id; await saveMoving((await C.loadRoom(at)) || {}, ops, at); }
  const s = cleanScenes(await C.loadScenes()), now = Date.now(), base = s.list.find((x) => x.id === id)?.on, ids = [id, ...floorsOn(s, id)];
  const next = FIXED.includes(id) ? { ...putAway(s, id), goneAt: { ...s.goneAt, [id]: now } } : s;
  await saveScenes({ ...next, list: next.list.map((x) => (ids.includes(x.id) ? { ...x, off: true, gone: now } : x)) });
  if (base) await stairs(base, false).catch((e) => console.warn('stairs', e));
}
export async function restorePlace(id) {
  const s = cleanScenes(await C.loadScenes()), x = s.list.find((y) => y.id === id);
  if (!x) { const { [id]: _, ...goneAt } = s.goneAt; return saveScenes({ ...bringBack(s, id), goneAt }); }
  const ids = [id]; // the floors that went at the same moment come back together
  for (let more = true; more;) { more = false; for (const y of s.list) if (y.off && y.gone && y.gone === x.gone && !ids.includes(y.id) && (ids.includes(y.on) || s.list.some((z) => ids.includes(z.id) && z.on === y.id))) { ids.push(y.id); more = true; } }
  if (sceneCount(s) + ids.length > maxRooms()) throw new Error('full');
  const taken = x.on && s.list.some((y) => y.on === x.on && !y.off); // another floor was built there meanwhile: it becomes a scene of its own
  await saveScenes({ ...s, list: s.list.map((y) => { if (!ids.includes(y.id)) return y; const { off, gone, ...rest } = y; if (taken && y.on === x.on) delete rest.on; return rest; }) });
  if (x.on && !taken) await stairs(x.on, true).catch((e) => console.warn('stairs', e));
}
async function stairs(place, on) { // they lead to the floor above: they go and come with it
  const at = place === 'home' ? '' : place, room = await C.loadRoom(at), list = (room?.added || []).filter((a) => a.kind === 'stairs' && !a.gone);
  if (!list.length || (on && list.some((a) => !a.off))) return;
  for (const a of on ? list.slice(0, 1) : list) a.off = !on;
  await C.saveRoom(room, at, at || !allScenes ? [] : forOthers(allScenes, room));
}
export async function loadBin() { return (await C.loadBin()).filter((b) => b.at + WEEK > Date.now()); }
export const restoreBin = (b) => C.restoreBin(b);
async function tidyLibrary() { // a deleted piece with something written in it stays: words are not thrown away with a chair
  const lib = await loadLibrary(), due = (x) => x.gone && x.gone + WEEK < Date.now(); if (!lib.items.some(due)) return;
  const written = await writtenIn(); if (lib.items.some((x) => due(x) && !written[libObject(x.id)])) await changeLibrary((l) => { l.items = l.items.filter((x) => !(due(x) && !written[libObject(x.id)])); });
}
// What has waited a week goes for good: with a scene everything that is in it. Asked on the owner's page, and by the clock of the server.
export async function emptyBin() {
  if (!C || !isOwner()) return;
  const rows = await C.loadBin(), all = cleanScenes(await C.loadScenes()), old = (at) => Number.isFinite(at) && at + WEEK < Date.now();
  await tidyLibrary().catch((e) => console.warn('library', e));
  if (!rows.some((b) => old(b.at)) && !all.list.some((x) => old(x.gone)) && !Object.values(all.goneAt).some(old) && !all.lands?.some((l) => old(l.gone))) return;
  const now = Date.parse((await fetch(location.pathname, { method: 'HEAD', cache: 'no-store' })).headers.get('date') || '');
  const due = (at) => Number.isFinite(now) && Number.isFinite(at) && at + WEEK < now;
  for (const b of rows) if (due(b.at)) { if (b.kind === 'post') await C.dropComments(b.row.id); await C.dropBin(b); }
  if (all.lands?.some((l) => l.off && due(l.gone))) { const s = cleanScenes(await C.loadScenes()); await saveScenes({ ...s, lands: (s.lands || []).filter((l) => !(l.off && due(l.gone))) }); }
  const ids = [...all.list.filter((x) => x.off && due(x.gone)).map((x) => x.id), ...Object.keys(all.goneAt).filter((p) => due(all.goneAt[p]))];
  if (!ids.length) return;
  const [posts, things] = await Promise.all([C.loadPosts(), C.loadThings()]), root = rootOf(things);
  for (const p of posts) if (ids.includes(placeOf(p.object))) { await C.dropComments(p.id); await C.dropRow('posts', p.id); }
  for (const x of things) if (ids.includes(placeOf(root(x.in)))) await C.dropRow('things', x.id);
  await C.dropNotes(ids);
  for (const id of ids) if (!FIXED.includes(id)) for (const k of ['house:', 'room:', 'house:old-', 'room:old-']) await C.dropRow('site', k + id);
  const parts = ids.filter((id) => FIXED.includes(id));
  if (parts.length) { const room = await C.loadRoom(''); if (room) { for (const p of parts) delete room[p]; await C.saveRoom(room, '', forOthers(all, room)); } }
  const s = cleanScenes(await C.loadScenes()); // it may have changed meanwhile
  await saveScenes({ ...s, list: s.list.filter((x) => !(x.off && ids.includes(x.id))), hidden: s.hidden.filter((x) => FIXED.includes(x) || !ids.includes(x)), links: s.links.filter((l) => !ids.includes(l.a) && !ids.includes(l.b)), goneAt: Object.fromEntries(Object.entries(s.goneAt).filter(([p]) => !ids.includes(p))) });
}
// Scenes that stand next to each other (joined.js): links = [{ a, as, b, bs, shift }], side `as` of a at side `bs` of b ('' = whichever
// suits), shifted along a's side; { a, b, apart: true }: not joined. A place made instead of the garden is behind the house until told otherwise.
const pair = (l, x, y) => (l.a === x && l.b === y) || (l.a === y && l.b === x);
const hasGarden = (s) => (!C || C.world().admin ? !s.away?.includes('garden') : s.garden);
export function linksOf(s) {
  const there = (id) => (id === 'home' ? isOwner() || !s.hidden.includes('home') : s.list.some((x) => x.id === id && !x.off && !x.page)), links = s.links || [], used = new Set();
  return [...links, ...s.list.filter((x) => x.from === 'garden' && !links.some((l) => pair(l, 'home', x.id))).map((x) => ({ a: 'home', as: 'south', b: x.id, bs: '', shift: 0 }))]
    .filter((l) => !l.apart && there(l.a) && there(l.b)).filter((l) => {
      const pairs = [l.a, l.b].sort().join();
      if ((hasGarden(s) && ((l.a === 'home' && l.as === 'south') || (l.b === 'home' && l.bs === 'south'))) || used.has(pairs)) return false; // the garden is there
      return used.add(pairs);
    });
}
// The same, seen from one place: [{ id, here, there, shift, from }]. from: it was measured on the other one's side.
export const neighboursOf = (s, id) => linksOf(s).filter((l) => l.a === id || l.b === id).map((l) => (l.a === id ? { id: l.b, here: l.as, there: l.bs, shift: l.shift } : { id: l.a, here: l.bs, there: l.as, shift: l.shift, from: true }));
/* ---------- a scene and its rooms ---------- */
// sets: [{ id, name, around, rooms: [ids] }] the scenes, each with its rooms · spots: { room: { x, z, r } } where each stands in its scene. Both are only there once
// the owner said so; until then rooms that are linked are one scene, and every other room is a scene of its own. An upper floor goes with what it stands on, garden, studio
// and office go with the house. mapPlaces: the rooms somebody can put somewhere.
export const mapPlaces = (s) => [...(isOwner() || !s.hidden.includes('home') ? ['home'] : []), ...s.list.filter((x) => !x.off && !x.on).map((x) => x.id)];
export const groundOf = (s, id) => { if (FIXED.includes(id)) return 'home'; for (let n = 0, x; n < 5 && (x = s.list.find((y) => y.id === id)?.on); n++) id = x; return id; };
export function setsOf(s) {
  const left = new Set(mapPlaces(s)), links = linksOf(s), out = [];
  for (const g of s.sets || []) { const rooms = g.rooms.filter((id) => left.delete(id)); if (rooms.length) out.push({ ...g, rooms }); }
  for (const id of [...left]) {
    if (!left.has(id)) continue;
    const own = [id]; for (const at of own) for (const l of links) { const o = l.a === at ? l.b : l.b === at ? l.a : null; if (o && !own.includes(o)) own.push(o); }
    const mine = own.filter((x) => left.delete(x)), to = out.find((g) => g.rooms.some((x) => own.includes(x))); // tied to a room that has its scene already
    if (to) to.rooms.push(...mine); else out.push({ id: 'set-' + id, name: '', rooms: mine });
  }
  return out.sort((a, b) => b.rooms.includes('home') - a.rooms.includes('home'));
}
export const setOf = (s, id) => { const at = groundOf(s, id); return setsOf(s).find((g) => g.rooms.includes(at)) || { id: 'set-' + at, name: '', rooms: [at] }; };
export const setLinks = (s, g) => linksOf(s).filter((l) => g.rooms.includes(l.a) && g.rooms.includes(l.b));
// How the rooms of a scene stand now: links (together.js: linksAt) and spots. What is said about other scenes stays.
export const withPlan = (s, g, links, spots) => ({ ...withLinks(s, links, g.rooms), sets: setsOf(s), spots: { ...s.spots, ...spots } });
// A room goes to another scene ('new': one of its own), or a new room into one.
export function intoSet(s, id, to) {
  const { [id]: _, ...spots } = s.spots || {}, sets = setsOf(s).map((g) => ({ ...g, rooms: g.rooms.filter((x) => x !== id) }));
  if (to === 'new') sets.push({ id: 'set-' + Date.now().toString(36), name: '', rooms: [id] }); else (sets.find((g) => g.id === to) || sets[0]).rooms.push(id);
  const links = (s.links || []).filter((l) => l.a !== id && l.b !== id); for (const x of s.list) if (x.from === 'garden' && (x.id === id || id === 'home')) links.push({ a: 'home', b: x.id, apart: true });
  return { ...s, links, spots, sets: sets.filter((g) => g.rooms.length) };
}
export const withSet = (s, id, more) => ({ ...s, sets: setsOf(s).map((g) => (g.id === id ? { ...g, ...more } : g)) });
// next: { here, there, shift }, or null to take them apart
export function joinPlaces(s, id, other, next) {
  const links = [...(s.links || []).filter((l) => !pair(l, id, other)), next ? { a: id, as: next.here, b: other, bs: next.there, shift: next.shift } : { a: id, b: other, apart: true }], { [other]: _, ...spots } = s.spots || {};
  if (!next || !s.sets) return { ...s, links };
  const sets = setsOf(s), to = sets.find((g) => g.rooms.includes(id)); return { ...s, links, spots, sets: sets.map((g) => (g === to ? { ...g, rooms: [...g.rooms.filter((x) => x !== other), other] } : { ...g, rooms: g.rooms.filter((x) => x !== other) })).filter((g) => g.rooms.length) }; // it comes into this scene
}
// links: how the rooms `ids` stand now. What is said about others stays; a place made instead of the garden is only apart when that is written down.
export const withLinks = (s, links, ids) => ({ ...s, links: [...(s.links || []).filter((l) => !ids.includes(l.a) || !ids.includes(l.b)), ...links, ...s.list.filter((x) => x.from === 'garden' && ids.includes(x.id) && !links.some((l) => pair(l, 'home', x.id))).map((x) => ({ a: 'home', b: x.id, apart: true }))] });
// The row of rooms by scene: [{ set, ids }]
export function scenesTogether(s, ids) {
  const sets = setsOf(s), out = new Map();
  for (const id of ids) { const at = groundOf(s, id), g = sets.find((x) => x.rooms.includes(at)) || sets.find((x) => x.rooms.includes('home')) || { id: 'set-' + at, name: '', rooms: [at] }; if (!out.has(g.id)) out.set(g.id, { set: g, ids: [] }); out.get(g.id).ids.push(id); }
  return [...out.values()];
}
// An upper floor and what it stands on: below = [the floor right under this one, the next one down …], above = the scene on top or null.
export function floorsOf(s, id) {
  const there = (x) => (x === 'home' ? isOwner() || !s.hidden.includes('home') : s.list.some((y) => y.id === x && !y.off)), below = [];
  for (let at = s.list.find((x) => x.id === id)?.on; at && !below.includes(at) && at !== id && there(at); at = s.list.find((x) => x.id === at)?.on) below.push(at);
  return { below, above: s.list.find((x) => x.on === id && !x.off) || null };
}
export async function loadPlace(id) { // the house and room of another scene; null: nothing is built there
  const at = id === 'home' ? '' : id, [house, room] = await Promise.all([C ? C.loadHouse(at) : readKey(inScene(KEYS.house, at), null), loadRoom(at)]);
  if (house?.page) return null; // somebody's own page stands alone (page-scene.js)
  const cottage = !house || house.cottage;
  return cottage && (at || (C && !C.world().admin)) ? null : { house: cottage ? null : house, room };
}
// Which scene a piece of furniture is in (supabase/schema.sql: scene_of does the same).
const STUDIO = ['sewing', 'gallery', 'model', 'seal', 'jewelry', 'collection'];
function placeOf(object) {
  const o = String(object || ''), root = o.split('/')[0];
  return o.match(/^([a-z0-9]{4,16}):/)?.[1] || (STUDIO.includes(root) || o.startsWith('item-studio-') ? 'studio' : ['office', 'garden'].find((p) => root === p || o.startsWith(`item-${p}-`)) || 'home');
}
export const isOpen = (place) => !allScenes || (FIXED.includes(place) ? !allScenes.hidden.includes(place) && !allScenes.away.includes(place) : openScenes(allScenes).list.some((s) => s.id === place));
const preview = () => !!C && canBeOwner() && !isOwner(); // me, looking at my own house as a visitor
// How the house is arranged, without its private places.
function publicRoom(room, hidden) {
  const { garden, studio, office, content, ...home } = room || {}, parts = { garden, studio, office }, out = hidden.includes('home') ? (home.around ? { around: home.around } : {}) : { ...home };
  for (const p in parts) if (parts[p] && !hidden.includes(p)) out[p] = parts[p];
  if (content) out.content = Object.fromEntries(Object.entries(content).filter(([id]) => !hidden.includes(placeOf(id[0] === '@' ? id.slice(1) : 'item-' + id))));
  return out;
}
// Every scene has its own furniture. Saved, an added scene's bookcase is '<scene>:books'. On that scene's page it is simply
// 'books', and the one in the house is '~books'; on the house's page names stay as they are saved.
const seen = (o) => (!scene || !o || /^t-|^~/.test(o) ? o : o.startsWith(scene + ':') ? o.slice(scene.length + 1) : /^[a-z0-9]{4,16}:/.test(o) ? o : '~' + o);
const saved = (o) => (!scene || !o || /^t-|^[a-z0-9]{4,16}:/.test(o) ? o : o.startsWith('~') ? o.slice(1) : `${scene}:${o}`);
export const savedName = (o) => { const s = saved(o); return s?.startsWith('~') ? s.slice(1) : s; }; // the same name on every page
// How I arranged the room (see js/room.js); null = the original arrangement.
export async function loadRoom(id = scene) { return C ? C.loadRoom(id) : readKey(inScene(KEYS.room, id), null); }
// Another scene is written without leaving this one: the room first, then what is in it.
export async function saveOther(id, { house, room }) {
  const back = scene;
  scene = id;
  try { await saveRoom(room); await saveHouse(house); } finally { scene = back; }
}
export async function saveRoom(room) {
  if (!isOwner()) throw new Error('not the owner');
  if (room?.lib) { const { lib, ...rest } = room; if (C && lib.ops?.length) { stampNew(await C.loadRoom(scene), rest, lib.ops.filter((o) => o.out && o.to).map((o) => o.to.slice(o.to.indexOf('item-') + 5))); return saveMoving(rest, lib.ops); } room = rest; }
  if (C) { if (room?.content) stampNew(await C.loadRoom(scene), room); return C.saveRoom(room, scene, scene || !allScenes ? [] : forOthers(allScenes, room)); }
  writeKey(inScene(KEYS.room, scene), room);
}
/* ---------- 我的库 (library.js) ---------- */
export async function loadLibrary() { return cleanLibrary(C && isOwner() ? await C.loadLibrary() : null); }
// Something about the library alone: names, categories, deleting. Always on top of how it is saved now.
export async function changeLibrary(fn) { const lib = await loadLibrary(); fn(lib); await C.saveLibrary(lib); return lib; }
// A room is saved together with what came out of the library or went into it, all in one go: nothing is ever in two places, or in none.
// What is written in the pieces follows right after; if that is interrupted, the next visit goes on with it.
async function saveMoving(room, ops, place = scene) {
  const all = allScenes || cleanScenes(await C.loadScenes()), { lib, only, marks } = settleLibrary(await C.loadLibrary(), ops, all.only), rows = [{ id: 'room:my-library', data: lib }];
  const key = (at) => (FIXED.includes(at) || !at ? '' : at), rooms = new Map([[key(place), room]]);
  for (const m of marks) { const k = key(m.place); if (!rooms.has(k)) rooms.set(k, (await C.loadRoom(k)) || {}); takeOut(rooms.get(k), FIXED.includes(m.place) ? m.place : 'home', m.id); }
  for (const [k, data] of rooms) rows.push({ id: k ? 'room:' + k : 'room', data });
  const home = rooms.get('') || (await C.loadRoom('')), next = { ...all, only };
  if (JSON.stringify(only) !== JSON.stringify(all.only || {})) rows.push({ id: 'scenes-private', data: next }, ...forOthers(next, home, true)); else rows.push(...forOthers(all, home));
  await C.saveRows(rows); if (allScenes) allScenes = next;
  await finishMoves().catch((e) => console.warn('moving what is written', e));
  return { rooms: Object.fromEntries(rooms), only };
}
// Posts and things change their place after the piece they are in. Every one is written on its own, and it does no harm to do it twice.
let finishing = Promise.resolve();
export const finishMoves = () => (finishing = finishing.catch(() => {}).then(async () => {
  if (!C || !isOwner()) return;
  const { moves } = await loadLibrary(); if (!moves.length) return;
  const [posts, things] = await Promise.all([C.loadPosts(), C.loadThings()]);
  for (const p of posts) { const to = moved(moves, p.object); if (p.object && to !== p.object) await C.savePost({ ...p, object: to }); }
  for (const x of things) { const to = moved(moves, x.in); if (x.in && to !== x.in) await C.saveThing({ ...x, in: to }); }
  await changeLibrary((lib) => { if (JSON.stringify(lib.moves.slice(0, moves.length)) === JSON.stringify(moves)) lib.moves = lib.moves.slice(moves.length); }); // new ones are added at the end
}));
// How much is written in every object: { <object as it is saved>: posts and things }
export async function writtenIn() {
  const [posts, things, lib] = await Promise.all([C.loadPosts(), C.loadThings(), loadLibrary()]), out = {}, add = (o) => { o = moved(lib.moves, o).split('/')[0]; if (o) out[o] = (out[o] || 0) + 1; };
  for (const p of posts) add(p.object); for (const x of things) if (!/^t-/.test(x.in || '')) add(x.in);
  return out;
}
// Which house it is (house.js builds the usual one when this is null).
let ahead; // gate.js already looked: the answer is used once more
export async function loadHouse() { if (ahead !== undefined) { const h = ahead; ahead = undefined; return h; } const h = C ? await C.loadHouse(scene) : readKey(inScene(KEYS.house, scene), null); return h?.cottage ? null : h; }
export async function peekHouse() { ahead = undefined; return (ahead = await loadHouse()); }
// The admin's house is the cottage this site began with. Everybody else makes a house first (setup.js).
export async function builtWorlds() { return cloud().builtWorlds(); }
// 串门: what is new in the other houses, and where a tap on it leads. fresh: it came after I was there last.
export async function neighbourNews() {
  const been = loadBeen(C.me().id), all = housesNews(await cloud().lately(Date.now() - LATELY));
  for (const [w, l] of all) for (const n of l) n.fresh = n.at > (been[w] || 0);
  return all;
}
export const iAmHere = () => { if (C?.me()) beenIn(C.me().id, C.world().id); };
export function newsUrl(world, n) {
  if (n.kind === 'post' || n.kind === 'thing') return messageUrl({ ...n, world });
  const u = new URL(pageUrl('index.html', world), location.href), at = n.scene || placeOf(n.object);
  if (!FIXED.includes(at)) u.searchParams.set('s', at); else if (at !== 'home') u.searchParams.set('v', at);
  return u.pathname + u.search;
}
export const isUnbuilt = (house) => !!C && !house && !C.world().admin;
export async function askRoom(body) { return cloud().askRoom(body); }
export async function aiLeft() { return cloud().aiLeft(); }
export async function saveHouse(house) { if (!isOwner()) throw new Error('not the owner'); if (C) { await C.saveHouse(house, scene); return localStorage.removeItem(NO_HOUSE()); } writeKey(inScene(KEYS.house, scene), house); }
// A scene made again. How it was is kept, once, in topics nobody else can read ('house:old-…', schema.sql: site_open), and all of
// it is saved in one go. The cottage has no house of its own to keep: { cottage: true } stands for it.
const COTTAGE = { cottage: true }, OLD = () => `old-${scene || 'home'}`, PLACES = ['garden', 'studio', 'office', 'content'];
const isCottage = (house) => !house || house.cottage === true;
const swapHouse = (house, room, before) => {
  if (!isOwner()) throw new Error('not the owner');
  const old = { house: { house: before.house || COTTAGE }, room: { room: before.room || {} } };
  if (C) return C.replaceHouse(scene, { house, room, rows: scene || !allScenes ? [] : forOthers(allScenes, room), at: OLD(), old });
  writeKey(inScene(KEYS.house, scene), isCottage(house) ? null : house); writeKey(inScene(KEYS.room, scene), room); writeKey(inScene(KEYS.house, OLD()), old.house); writeKey(inScene(KEYS.room, OLD()), old.room);
};
const loadOld = async () => { const [a, b] = C ? await Promise.all([C.loadHouse(OLD()), C.loadRoom(OLD())]) : [readKey(inScene(KEYS.house, OLD()), null), readKey(inScene(KEYS.room, OLD()), null)]; return a?.house ? { house: a.house, room: b?.room || {} } : null; };
const asItIs = async () => { ahead = undefined; const [house, room] = await Promise.all([loadHouse(), loadRoom()]); return { house, room }; };
export async function replaceHouse(house, room) { await swapHouse(house, room, await asItIs()); if (C) localStorage.removeItem(NO_HOUSE()); }
export const hasOld = async () => !!(await loadOld());
export async function swapOld() {
  const [old, now] = await Promise.all([loadOld(), asItIs()]);
  if (!old) throw new Error('nothing to go back to');
  const room = { ...old.room }; // the garden and what I made clickable belong to the house, however its room looks
  for (const k of PLACES) { delete room[k]; if (now.room?.[k]) room[k] = now.room[k]; }
  await swapHouse(old.house, room, now);
}
// How many guests may be in a place with their little person at the same time (live.js). The owner is not counted.
export const MAX_GUESTS = 30;
export const guestsIn = (s, id) => s.caps?.[id] ?? 10;
export async function myLook() { return C && !C.me() ? null : canBeOwner() ? (await loadSite()).look : (await C.ownSite())?.look; } // of my own little person, wherever I am
export const live = () => (C ? { channel: C.channel, leave: C.leaveChannel, nameOf: C.nameOf, askName: C.askName, owner: C.world().owner, me: C.me() } : null);
// How often a thought pops up in the room: the first one after `first` seconds, then every `every` minutes (0 = only that one).
export function thoughtTimes(site) {
  const t = site?.thoughts || {}, n = (v, d, a, b) => (v != null && Number.isFinite(+v) ? Math.max(a, Math.min(b, +v)) : d);
  return { first: n(t.first, 30, 5, 600), every: n(t.every, 5, 0, 240) };
}
export function hasLocalSite() { return !C && readKey(KEYS.site, null) != null; }

/* ------------------------------------------------------------------ posts */
export async function loadPosts() {
  if (C) return (await C.loadPosts()).filter((p) => !p.draft && !deletedPlace(placeOf(p.object)) && (!preview() || (isOpen(placeOf(p.object)) && !allScenes?.only?.[whole(p.object)]))).map((p) => ({ ...p, object: seen(p.object) })).sort(byDateDesc);
  const base = await getJSON('content/posts.json', []);
  return mergeById(base, readLocal(KEYS.posts)).filter((p) => !p.draft).sort(byDateDesc);
}

export async function loadAllPostsForAdmin() {
  if (C) return { base: (await C.loadPosts()).filter((p) => !deletedPlace(placeOf(p.object))), local: [] };
  const base = await getJSON('content/posts.json', []);
  return { base, local: readLocal(KEYS.posts) };
}

export async function savePost(post) {
  post = { ...post, object: saved(post.object) };
  if (C) return C.savePost(clean(firstShown((await C.loadPosts()).find((p) => p.id === post.id), post)));
  const local = readLocal(KEYS.posts).filter((p) => p.id !== post.id);
  local.push({ ...clean(post), _savedAt: Date.now() });
  writeLocal(local, KEYS.posts);
}

export async function deletePost(id) {
  if (C) return C.toBin('post', id);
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
    try { 
      let list = await C.loadThings(); thingsProblem = '';
      { const root = rootOf(list), all = list; list = all.filter((t) => { const at = placeOf(root(t.in)); return !deletedPlace(at) && (!preview() || (isOpen(at) && !allScenes?.only?.[whole(root(t.in))])); }); }
      return list.filter((t) => isOwner() || !t.hidden).map((t) => ({ ...t, in: seen(t.in) }));
    }
    catch (e) { thingsProblem = /things|relation|schema|PGRST/i.test(e.message || '') ? 'no-table' : (e.message || 'error'); return []; }
  }
  const list = readLocal(KEYS.things).filter((t) => !t._deleted);
  return isOwner() ? list : list.filter((t) => !t.hidden);
}
export async function saveThing(thing) {
  const t = { ...clean(thing), in: saved(thing.in), world: thing.world || worldId(), createdAt: thing.createdAt || new Date().toISOString() };
  if (C) return C.saveThing(t);
  writeLocal([...readLocal(KEYS.things).filter((x) => x.id !== t.id), t], KEYS.things);
}
export async function deleteThing(id) {
  if (C) return C.toBin('thing', id);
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
  if (C) return C.toBin('idea', id);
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

// Bring what everybody can see on my personal site into my house here, photos included: from then on nothing here needs that site.
// Only adds what is not here yet; what I already changed here stays as it is, so it can be done again safely.
export async function importPersonalSite(onStep = () => {}) {
  if (!cloud().me().admin || !isOwner()) throw new Error('not yours');
  const get = async (q) => {
    const r = await fetch(`${PERSONAL_SITE.url}/rest/v1/${q}`, { headers: { apikey: PERSONAL_SITE.anonKey } });
    if (!r.ok) throw new Error('personal site ' + r.status);
    return r.json();
  };
  const [posts, ideas, things, topics, myPosts, myIdeas, myThings, site, room] = await Promise.all([
    get('posts?select=id,data'), get('ideas?select=id,data'), get('things?select=id,parent,data'), get('site?select=id,data&id=in.(site,room)'),
    C.loadPosts(), C.loadIdeas(), C.loadThings(), C.rawSite(), C.loadRoom()]);
  const missing = (rows, have) => { const ids = new Set(have.map((x) => x.id)); return rows.filter((r) => !ids.has(r.id)); };
  const flat = (rows) => rows.map((r) => ({ ...r.data, id: r.id })), topic = (id) => topics.find((t) => t.id === id)?.data;
  const there = topic('site'), filled = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length)));
  const next = { posts: flat(missing(posts, myPosts)), ideas: flat(missing(ideas, myIdeas)), things: missing(things, myThings), site: there && { ...there, ...filled(site) }, room: room ? null : topic('room') };
  if (!site?.playlist?.length && next.site) { // records there may be whole sentences with a short link: keep each list once, with its real link
    const { recordFrom } = await import('./player.js'), shelf = new Map();
    for (const r of there.playlist || []) { const f = await recordFrom(r.url).catch(() => null); if (f?.url && !shelf.has(f.url)) shelf.set(f.url, { url: f.url, label: f.name || r.label }); }
    next.site.playlist = [...shelf.values()];
  }
  let text = JSON.stringify(next);
  const files = [...new Set(text.match(new RegExp(PERSONAL_SITE.url.replace(/[.]/g, '\\.') + '/storage/[^"\\\\\\s)]+', 'g')) || [])];
  for (const [i, url] of files.entries()) {
    onStep(i + 1, files.length);
    const r = await fetch(url); if (!r.ok) throw new Error('photo ' + r.status);
    const mine = await C.uploadMedia(await r.blob(), url.split('?')[0].split('/').pop());
    text = text.replaceAll(JSON.stringify(url).slice(1, -1), JSON.stringify(mine).slice(1, -1));
  }
  await C.importAll(JSON.parse(text));
  return { posts: next.posts.length, ideas: next.ideas.length, things: next.things.length, photos: files.length };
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

// Comments under posts are kept in the same table, with scene = "post|<post id>" or "post|<post id>|<comment it answers>".
// Everybody who can read the post can read them, at once (supabase/schema.sql).
// Answers to a sticky note work the same way, with scene = "note|<note id>"; they are read by whoever may read the note.
const isComment = (n) => /^(post|note|thing|photo)\|/.test(n.scene || '');
const onWall = (n) => !isReply(n) && !isComment(n);
// Owner sees every note. A visitor sees published notes and the ones posted from this device.
export async function loadNotes() { return (await everyNote()).filter((n) => onWall(n) && (!preview() || isOpen(n.scene || 'home'))); }
async function everyNote() {
  if (C) return C.loadNotes();
  const mine = myNoteIds();
  const owner = isOwner();
  return allNotes()
    .map((n) => ({ ...n, mine: mine.has(n.id) }))
    .filter((n) => owner || n.published || n.mine || isComment(n))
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
export async function inbox() { return C.inbox(); }
export async function inboxSeen(at) { return C.inboxSeen(at); }
// Where a message is about: that house, that scene, with the thing already open (main.js: arriveAt).
export function messageUrl(m) {
  if (m.card || /^offer\|/.test(m.item || '')) return 'plaza.html?' + (m.card ? 't=' + encodeURIComponent(m.card) : 'swap=1');
  if (m.kind === 'like') { // as if it were a message about the same thing; a comment that was liked is shown under what it belongs to
    let [kind, ref] = m.item.split('|'), id = ''; const scene = m.scene || '';
    if (kind === 'note' && scene.includes('|')) { id = ref; [kind, ref] = scene.split('|'); } else if (kind === 'note') kind = 'wall';
    m = { ...m, kind, ref, id };
  }
  if (m.kind === 'photo' || m.kind === 'thing') {
    const u = new URL(pageUrl('index.html', m.world), location.href), at = m.kind === 'photo' ? placeOf(m.ref) : 'home';
    if (!FIXED.includes(at)) u.searchParams.set('s', at); else if (at !== 'home') u.searchParams.set('v', at);
    u.searchParams.set(m.kind === 'photo' ? 'f' : 't', m.ref); if (m.id) u.searchParams.set('c', m.id); return u.pathname + u.search;
  }
  const u = new URL(pageUrl('index.html', m.world), location.href), at = m.kind === 'post' ? placeOf(m.object) : m.kind === 'wall' ? m.scene || 'home' : 'home';
  if (m.kind === 'post' || m.kind === 'wall') { if (!FIXED.includes(at)) u.searchParams.set('s', at); else if (at !== 'home') u.searchParams.set('v', at); }
  u.searchParams.set({ post: 'p', idea: 'i', wall: 'n', note: 'n', booking: 'b' }[m.kind], m.ref);
  if (m.kind !== 'wall' && m.kind !== 'booking' && m.id) u.searchParams.set('c', m.id);
  return u.pathname + u.search;
}
export async function markNoteFound(id) { if (isOwner()) return patchNote(id, { found: true }); }
export async function markNoteRead(id) { if (isOwner()) return patchNote(id, { found: true, read: true }); }
export async function setNotePublished(id, on) { if (isOwner()) return patchNote(id, { found: true, published: !!on }); }
// The furniture a note was stuck on has moved: the note goes along.
export async function moveNote(id, pos, normal) { if (isOwner()) return patchNote(id, { pos, normal }); }
export async function deleteNote(id) { if (!isOwner()) return; if (C) return C.deleteNote(id); writeNotes(allNotes().filter((n) => n.id !== id)); }

export function noteCounts() {
  const list = (C ? C.notesCache() : allNotes()).filter(onWall);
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

/* ------------------------------------------------------------------ comments under posts */
// on: 'post', 'note' (a sticky note), 'thing' or 'photo' (one on show in the house), id: which one
export async function loadComments(id = null, on = 'post') { // oldest first
  return (await everyNote()).filter((n) => String(n.scene || '').startsWith(on + '|')).map((n) => { const [, at, parent] = n.scene.split('|'); return { ...n, postId: at, on, parent: parent || null, byOwner: C ? n.byOwner : n.color === 'me' }; })
    .filter((c) => !id || c.postId === id).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}
export async function submitComment({ id, on = 'post', parent = null, text, author }) {
  const t = String(text || '').trim().slice(0, NOTE_MAX), me = isOwner();
  if (!t) throw new Error('empty comment');
  const note = { id: uid('c'), text: t, color: me ? 'me' : 'visitor', author: me ? '' : String(author || '').trim().slice(0, 40), pos: null, normal: null,
    scene: [on, id, parent].filter(Boolean).join('|'), createdAt: new Date().toISOString(), found: false, read: false, published: false };
  if (C) await C.submitNote(note);
  else { writeNotes([...allNotes(), note]); writeKey(KEYS.myNotes, [...myNoteIds(), note.id]); }
}
export async function deleteComment(c) { // mine, or anybody's in my own house, with the answers under it that may go too
  if (!isOwner() && !c.mine) return;
  const ids = [c.id, ...(isOwner() ? (await loadComments(c.postId, c.on)).filter((x) => x.parent === c.id).map((x) => x.id) : [])];
  if (!C) return writeNotes(allNotes().filter((n) => !ids.includes(n.id)));
  for (const id of ids.reverse()) await C.deleteNote(id);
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
export async function setBookingStatus(id, status, answer = '') {
  if (!isOwner()) return;
  if (C) return C.setBookingStatus(id, status, answer);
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
