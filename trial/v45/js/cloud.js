// Supabase backend: accounts, houses and what is in them. Used by content.js when js/config.js has a project URL; never
// imported directly by pages. Tables and access rules: supabase/schema.sql (that file decides, not this one).
import { SUPABASE, AI_TRANSLATE } from './config.js';
import { lang, setTranslator, translatorBroke } from './i18n.js';
import { TRIAL, KEPT, trialClient } from './trial.js';
import { setLive } from './features.js';

let sb = null, session = null;
let mine = null;                 // { id, name, admin, world } once logged in and joined
let houses = [];                 // [{ id, owner, name }] in the order people joined
let here = null;                 // the house on show: one of `houses`
let names = new Map();           // user id → name
let broughtBy = new Map();       // user id → who invited them
let guest = null;                // somebody without an account who opened a link to a house: all they may see of it (schema.sql: visit)
const cache = { notes: [], avail: new Set(), taken: new Set(), bookings: [], play: { waves: 0, water: 0 } };
const VIEW_AS_VISITOR = 'cm-view-as-visitor', MEDIA = 'cm-media-links';
const readLS = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const writeLS = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const announce = (key) => window.dispatchEvent(new CustomEvent('xw:change', { detail: { key } }));
// Notes changed in one tab (say, deleted in the 发布台) also change in the others, so the room takes them off the wall.
const tabs = typeof BroadcastChannel === 'function' ? new BroadcastChannel('cm-notes') : null;
if (tabs) tabs.onmessage = () => announce('xw-notes');
const changed = (key) => { announce(key); if (key === 'xw-notes') tabs?.postMessage(1); };
function ok({ data, error }) {
  if (error) { console.warn(error); throw new Error(error.message || 'cloud error'); }
  return data;
}

// Did this page open from an email (forgotten password)? Checked before the client tidies up the address bar.
const fromEmailLink = /type=recovery/.test(location.hash + location.search);
export const cameFromEmailLink = () => fromEmailLink && !!session;

/* ---------- start, account ---------- */
export async function init() {
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  // The login is kept on this device and renewed by itself, until I log out.
  sb = createClient(SUPABASE.url, SUPABASE.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  if (TRIAL) sb = await trialClient(sb); // the real houses; how each looked before is kept
  session = ok(await sb.auth.getSession()).session;
  sb.auth.onAuthStateChange((event, s) => {
    const before = session?.user?.id; session = s;
    if (before && before !== s?.user?.id) location.reload(); // logged out, or somebody else, in another tab
  });
  await Promise.all([enter(), sb.rpc('features').then(({ data, error }) => { if (!error) setLive(data); }, () => {})]);
  if (loggedInAsOwner()) await fromTrial().catch((e) => console.warn('from the trial', e));
  if (TRIAL) import('./trial-bar.js').then((m) => m.mountTrialBar(!!mine?.admin));
}
async function enter() {
  mine = here = guest = null; houses = [];
  if (!session) return visit();
  const [m, w] = await Promise.all([sb.from('members').select('user_id, name, is_admin, invited_by').then(ok), sb.from('worlds').select('id, owner').order('created_at').then(ok)]);
  names = new Map(m.map((x) => [x.user_id, x.name])); broughtBy = new Map(m.map((x) => [x.user_id, x.invited_by]));
  const admins = new Set(m.filter((x) => x.is_admin).map((x) => x.user_id));
  const me = m.find((x) => x.user_id === session.user.id), home = w.find((x) => x.owner === session.user.id);
  if (!me || !home) return; // logged in, but no invite code used yet: the database shows nothing
  houses = w.map((x) => ({ ...x, name: names.get(x.owner) || '', admin: admins.has(x.owner) }));
  mine = { id: me.user_id, name: me.name, admin: me.is_admin, world: home.id, host: me.invited_by };
  const want = new URLSearchParams(location.search).get('w');
  here = houses.find((x) => x.id === want) || houses.find((x) => x.id === home.id);
  sb.rpc('came', { w: here.id }).then(({ error }) => { if (error) console.warn('came', error.message); }); // that I was here today, not what I do
  await Promise.all([refreshNotes(), refreshCalendar(), refreshPlay(), sb.rpc('my_plan').then(({ data, error }) => { plan = error ? null : data; if (error) console.warn('plan', error.message); })]);
}
// { pro, asked }, or null: not known, then nothing new is forbidden (js/plan.js)
let plan = null;
export const myPlan = () => plan;
export async function askPro(why) { plan = ok(await sb.rpc('ask_pro', { why })); }
export async function planList() { return ok(await sb.rpc('plan_list')); }
export async function setPlan(p, live) { return ok(await sb.rpc('set_plan', { p, live })); }
// What I changed in the trial version (trial.js, carry.js): brought into my real house before anything of it is read.
let carried = null;
export const fromTheTrial = () => carried;
async function fromTrial() {
  if (!ok(await sb.from('site').select('id').eq('world', mine.world).like('id', KEPT + '%').range(0, 0)).length) return;
  carried = await (await import('./carry.js')).carry(sb, mine.world);
  if (carried.done) await Promise.all([refreshNotes(), refreshCalendar()]);
}
// Looking around before signing up: ?w=<house>, or an invitation (?code=), which leads to the house of whoever sent it.
async function visit() {
  const q = new URLSearchParams(location.search), w = q.get('w'), code = q.get('code');
  if ((!/^[0-9a-f-]{36}$/i.test(w || '') && !code) || q.has('login') || q.has('join')) return; // the last two: they asked for the login page
  const { data, error } = await sb.rpc('visit', { p_world: /^[0-9a-f-]{36}$/i.test(w || '') ? w : null, p_code: code });
  if (error || !data) return void (error && console.warn('visit', error)); // no such house: the page shows the login
  guest = data; here = { id: data.id, owner: data.owner, name: data.name, admin: data.admin }; houses = [here];
  cache.notes = data.comments.map((r) => ({ id: r.id, text: r.text, color: 'visitor', author: r.author, pos: null, normal: null, scene: r.scene, createdAt: r.created_at, found: true, read: true, published: true, mine: false, byOwner: r.byOwner }));
  cache.avail = new Set(data.avail); cache.taken = new Set(data.taken); cache.bookings = [];
  for (const k in data.counters) cache.play[k] = Number(data.counters[k]);
}
export const isGuest = () => !!guest;
export const loggedIn = () => !!session;
export const me = () => mine;
export const world = () => here;
export const worlds = () => houses;
export async function signIn(email, password) { session = ok(await sb.auth.signInWithPassword({ email, password })).session; await enter(); }
const backHere = () => location.origin + location.pathname; // without it the mail leads to the bare domain
// The name and the invite code travel with the account, so the link in the mail may be opened on another device.
export async function signUp(email, password, { name, code }) {
  const data = ok(await sb.auth.signUp({ email, password, options: { emailRedirectTo: backHere(), data: { join_name: name, join_code: code } } }));
  if (data.user && !data.session && data.user.identities?.length === 0) throw new Error('already registered'); // the server does not say so itself
  session = data.session;
  if (!session) throw new Error('confirm email');
}
export async function resend(email) { ok(await sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: backHere() } })); }
export const pendingJoin = () => { const m = session?.user?.user_metadata; return m?.join_code ? { code: m.join_code, name: m.join_name || '' } : null; };
export const email = () => session?.user?.email || '';
export async function join(code, name) { ok(await sb.rpc('join_village', { p_code: code, p_name: name })); await enter(); }
export async function forgot(email) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: backHere() })); }
export async function setPassword(password) { ok(await sb.auth.updateUser({ password })); }
export async function signOut() { localStorage.removeItem(MEDIA); await sb.auth.signOut({ scope: 'local' }); }
export async function rename(name) { ok(await sb.from('members').update({ name }).eq('user_id', mine.id)); mine.name = name; }
export async function invite() { return mine ? ok(await sb.rpc('my_invite')) : null; } // null: members may not bring friends at the moment
export async function newInvite() { ok(await sb.rpc('new_invite')); return invite(); }

/* ---------- feedback, and numbers for the admin ---------- */
export async function sendFeedback(f) { ok(await sb.from('feedback').insert(f)); }
export async function loadFeedback(own) {
  const q = sb.from('feedback').select('id, author, kind, text, page, created_at, status, answer').order('created_at', { ascending: false });
  return ok(await (own ? q.eq('author', mine.id) : q)).map((f) => ({ ...f, who: names.get(f.author) || '', createdAt: f.created_at }));
}
export async function answerFeedback(id, status, answer) { ok(await sb.from('feedback').update({ status, answer: answer.trim().slice(0, 500) || null, answered_at: new Date().toISOString() }).eq('id', id)); }
export async function deleteFeedback(id) { ok(await sb.from('feedback').delete().eq('id', id)); }
export async function want(what) { ok(await sb.from('wants').upsert({ what }, { onConflict: 'person,what', ignoreDuplicates: true })); }
export async function numbers() { return ok(await sb.rpc('numbers')); }
export async function sendTaps(list) { ok(await sb.rpc('tapped', { list })); }
export async function tapsReport() { return ok(await sb.rpc('taps_report')); }
export async function setAiCap(p, dollars) { return Number(ok(await sb.rpc('set_ai_cap', { p, dollars }))); }
export async function setFeature(f, on) { setLive(ok(await sb.rpc('set_feature', { f, live: on }))); } // the admin publishes one thing (features.js), or takes it back
export async function plaza(f, args) { return ok(await sb.rpc('plaza_' + f, args)); } // the plaza (schema.sql: plaza_…)
export async function likesOf(items, plaza) { return ok(await sb.rpc('likes_of', { w: plaza ? null : here.id, items })) || {}; } // likes.js
export async function likeIt(i, yes, plaza) { return ok(await sb.rpc('like_it', { w: plaza ? null : here.id, i, yes })); }
export async function eventCard(c) { return ok(await sb.rpc('event_card', { c })); }
export async function setMemberInvites(n) { return ok(await sb.rpc('set_member_invites', { n })); }

/* ---------- owner of the house on show ---------- */
export const loggedInAsOwner = () => !!mine && here?.id === mine.world;
export const isOwner = () => loggedInAsOwner() && !readLS(VIEW_AS_VISITOR, false);
export function setOwner(on) { writeLS(VIEW_AS_VISITOR, !on); changed('xw-owner'); }

/* ---------- people who are here at the same time (live.js) ---------- */
export const nameOf = (id) => names.get(id) || '';
export async function askName(id) { const { data } = await sb.rpc('person_name', { p: id }); if (data) names.set(id, data); return data || ''; } // somebody who came after this page was opened
export const channel = (name, options) => sb.channel(name, options);
export const leaveChannel = (c) => sb.removeChannel(c);

/* ---------- media: private files ---------- */
// Saved documents hold "media://<path>". When they are read, every path becomes a link that works for a day; when they are
// written, the link becomes the path again. Links are remembered on this device, so pictures come from the browser's cache.
const LINK_DAYS = 1;
const signedPrefix = `${SUPABASE.url}/storage/v1/object/sign/media/`;
const signedLink = new RegExp(signedPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([\\w./-]+)\\?token=[\\w.-]+', 'g');
const fold = (data) => JSON.parse(JSON.stringify(data).replace(signedLink, 'media://$1'));
async function unfold(rows) {
  const text = JSON.stringify(rows), paths = [...new Set([...text.matchAll(/media:\/\/([\w./-]+)/g)].map((m) => m[1]))];
  if (!paths.length) return rows;
  const now = Date.now(), links = Object.fromEntries(Object.entries(readLS(MEDIA, {})).filter(([, l]) => l[1] > now));
  const need = paths.filter((p) => !links[p]);
  for (let i = 0; i < need.length; i += 400) {
    const { data, error } = await sb.storage.from('media').createSignedUrls(need.slice(i, i + 400), LINK_DAYS * 86400);
    if (error) { console.warn('media', error); break; }
    for (const d of data) if (d.signedUrl) links[d.path] = [d.signedUrl, now + (LINK_DAYS * 24 - 4) * 3600e3];
  }
  if (need.length) try { writeLS(MEDIA, { ...readLS(MEDIA, {}), ...Object.fromEntries(Object.entries(links).filter(([, l]) => !l[0].startsWith('blob:'))) }); } catch { localStorage.removeItem(MEDIA); }
  return JSON.parse(text.replace(/media:\/\/([\w./-]+)/g, (all, p) => links[p]?.[0] || all));
}
export async function uploadMedia(file, name = file.name || 'file') {
  const ext = (name.match(/\.([a-z0-9]+)$/i) || [, (file.type.split('/')[1] || 'bin').replace(/[^a-z0-9]/gi, '')])[1].toLowerCase();
  const path = `${mine.id}/${crypto.randomUUID()}.${ext}`;
  const at = ok(await sb.storage.from('media').upload(path, file, { contentType: file.type || undefined, cacheControl: '31536000' }))?.path || path;
  return (await unfold(['media://' + at]))[0];
}

/* ---------- posts / ideas / site (JSON documents) ---------- */
async function docs(table) {
  if (guest) return (await unfold(guest[table])).map((r) => ({ ...r.data, id: r.id }));
  const out = [];
  for (let from = 0; ; from += 1000) { // the database answers with at most 1000 rows
    const rows = ok(await sb.from(table).select('id, data').eq('world', here.id).order('id').range(from, from + 999));
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return (await unfold(out)).map((r) => ({ ...r.data, id: r.id }));
}
const write = async (table, rows) => ok(await sb.from(table).upsert(fold(rows).map((r) => ({ ...r, world: mine.world, updated_at: new Date().toISOString() })), { onConflict: 'world,id' }));
const doc = ({ id, ...data }) => ({ id, data });
export const loadPosts = () => docs('posts');
export const loadIdeas = () => docs('ideas');
async function topic(id) {
  if (guest) return guest.site[id] ? (await unfold([guest.site[id]]))[0] : null;
  const row = ok(await sb.from('site').select('data').eq('world', here.id).eq('id', id).maybeSingle());
  return row ? (await unfold([row.data]))[0] : null;
}
export const loadSite = () => topic('site');
const of = (id, scene) => (scene ? `${id}:${scene}` : id);
export const loadRoom = async (scene) => (await topic(of('room', scene))) ?? (scene || loggedInAsOwner() ? null : (await asFriend())?.room ?? topic('room-open')); // how a scene is arranged ('' = the house itself)
// Houses that are built. Someone whose home is private shows no 'house' row, but always has a 'scenes' row.
export async function builtWorlds() {
  if (guest) return new Set([here.id]);
  const rows = ok(await sb.from('site').select('world').in('id', ['house', 'scenes']));
  return new Set([...rows.map((r) => r.world), ...houses.filter((w) => w.admin).map((w) => w.id)]);
}
// What changed lately in everybody else's house (news.js: housesNews). Every row goes through the same rules as in the house itself: what I may not see there does not come.
export async function lately(since) {
  const get = (table, cols, time) => sb.from(table).select(cols).neq('world', mine.world).gt(time, new Date(since).toISOString()).order(time, { ascending: false }).limit(300).then(ok);
  const [posts, things, rooms] = await Promise.all([get('posts', 'world, id, title:data->title, text:data->text, summary:data->summary, object:data->>object, newAt:data->newAt, draft:data->draft', 'updated_at'),
    get('things', 'world, id, created_at, name:data->name, hidden:data->hidden', 'created_at'), get('site', 'world, id, updated_at, content:data->content, friends:data->room->content', 'updated_at')]);
  return { posts, things, rooms: rooms.map(({ friends, ...r }) => ({ ...r, content: r.content || friends })) };
}
// The owner's day (schedule.js). Like the bin it is a 'room:' topic of a scene that is on no list: the database gives it to nobody else.
export const loadDays = () => topic('room:my-days');
export async function saveDays(days) { await write('site', [{ id: 'room:my-days', data: days }]); }
export async function dayNow() { const { data, error } = await sb.rpc('day_now', { w: here.id }); if (error) { console.warn('day', error.message); return null; } return data; } // what a visitor may know
// What is in my own house, wherever I am now: my album (polaroid.js), my rooms (to give away a copy of something).
const mineTopic = async (id) => { const row = ok(await sb.from('site').select('data').eq('world', mine.world).eq('id', id).maybeSingle()); return row ? (await unfold([row.data]))[0] : null; };
export const loadAlbum = () => mineTopic('room:my-album');
// 我的库 (library.js)
export const loadLibrary = () => mineTopic('room:my-library');
export async function saveLibrary(lib) { await write('site', [{ id: 'room:my-library', data: lib }]); }
export async function saveAlbum(photos) { await write('site', [{ id: 'room:my-album', data: { photos } }]); }
export async function myHouses() { return unfold(ok(await sb.from('site').select('id, data').eq('world', mine.world).like('id', 'house%'))); }
export async function myRooms() { return unfold(ok(await sb.from('site').select('id, data').eq('world', mine.world).like('id', 'room%'))); }
// Presents (schema.sql: gifts). They come with everything in them, so nothing has to be fetched from the giver's files.
export async function give(w, data, card) { ok(await sb.rpc('give', { w, d: data, c: card })); }
export async function myGifts() { const { data, error } = await sb.rpc('my_gifts'); if (error) { console.warn('gifts', error.message); return []; } return data || []; }
export async function takeGift(id) { ok(await sb.rpc('take_gift', { g: id })); }
export const loadHouse = (scene) => topic(of('house', scene)); // which room it is
// What only friends may know (schema.sql: is_friend); the database gives nothing to anybody else.
let forFriends = null;
const asFriend = () => (guest || !mine ? null : (forFriends ||= topic('room:for-friends').catch(() => null)));
export const loadScenes = async () => (loggedInAsOwner() ? topic('scenes-private') : (await asFriend())?.scenes ?? topic('scenes')); // the database gives the first to nobody else
// Can the database tell friends from others (schema.sql: is_friend)? Asked once.
let knows = null;
export const knowsFriends = () => (knows ||= sb.rpc('is_friend', { w: here.id }).then(({ error }) => !error, () => false));
// Who my friends are: everybody here, [{ id, name, on }]. Whom I invited and who invited me are friends until I say otherwise.
export async function loadFriends() {
  const said = (await mineTopic('room:my-friends')) || {}, usual = (id) => broughtBy.get(id) === mine.id || broughtBy.get(mine.id) === id;
  return [...names].filter(([id]) => id !== mine.id).map(([id, name]) => ({ id, name, usual: usual(id), on: said.yes?.includes(id) || (!said.no?.includes(id) && usual(id)) }));
}
export async function saveFriends(list) { await write('site', [{ id: 'room:my-friends', data: { yes: list.filter((f) => f.on && !f.usual).map((f) => f.id), no: list.filter((f) => !f.on && f.usual).map((f) => f.id) } }]); }
// all: every scene · rows: what others may know of them (content.js: forOthers). In one go, so nothing is ever half hidden.
export async function saveRows(rows) { await write('site', rows); changed('xw-room'); }
export async function saveScenes(all, rows) { await write('site', [{ id: 'scenes-private', data: all }, ...rows]); }
export const rawSite = () => topic('site');
export const ownSite = async () => ok(await sb.from('site').select('data').eq('world', mine.world).eq('id', 'site').maybeSingle())?.data || null;
export async function saveSite(site) { await write('site', [{ id: 'site', data: site }]); changed('xw-site'); }
export async function saveRoom(room, scene, rows = []) { await write('site', [{ id: of('room', scene), data: room }, ...rows]); changed('xw-room'); }
export async function saveHouse(house, scene) { await write('site', [{ id: of('house', scene), data: house }]); }
export async function replaceHouse(scene, { house, room, rows = [], at, old }) {
  await write('site', [{ id: of('house', scene), data: house }, { id: of('room', scene), data: room }, { id: of('house', at), data: old.house }, { id: of('room', at), data: old.room }, ...rows]);
}
async function remove(table, id) { ok(await sb.from(table).delete().eq('world', mine.world).eq('id', id)); changed('xw-' + table); }
export async function savePost(p) { await write('posts', [doc(p)]); changed('xw-posts'); }
export async function saveIdea(i) { await write('ideas', [doc(i)]); changed('xw-ideas'); }
// 最近删除 (bin.js). What is deleted waits as a topic called 'room:bin-…': like the arrangement of a scene that is on no list, the database gives it
// to its owner only (schema.sql: site_open).
const BIN = 'room:bin-', TABLES = { post: 'posts', thing: 'things', idea: 'ideas' };
export async function toBin(kind, id) {
  const table = TABLES[kind], row = ok(await sb.from(table).select(kind === 'thing' ? 'id, parent, data' : 'id, data').eq('world', mine.world).eq('id', id).maybeSingle());
  if (row) await write('site', [{ id: `${BIN}${kind}-${id}`, data: { at: Date.now(), kind, row } }]); // kept first, then taken away
  await remove(table, id);
}
export async function loadBin() {
  const rows = ok(await sb.from('site').select('id, data').eq('world', mine.world).like('id', BIN + '%'));
  return (await unfold(rows)).filter((r) => TABLES[r.data?.kind] && r.data.row).map((r) => ({ topic: r.id, kind: r.data.kind, at: r.data.at, row: r.data.row, data: r.data.row.data || {} })).sort((a, b) => b.at - a.at);
}
export async function restoreBin(b) { await write(TABLES[b.kind], [b.row]); await dropBin(b); changed('xw-' + TABLES[b.kind]); }
export async function dropBin(b) { await dropRow('site', b.topic); }
export async function dropRow(table, id) { ok(await sb.from(table).delete().eq('world', mine.world).eq('id', id)); }
export async function dropComments(post) { for (const m of ['eq', 'like']) ok(await sb.from('notes').delete().eq('world', mine.world)[m]('scene', `post|${post}${m === 'like' ? '|%' : ''}`)); }
export async function dropNotes(scenes) { if (scenes.length) ok(await sb.from('notes').delete().eq('world', mine.world).in('scene', scenes)); }
export async function importAll({ posts = [], ideas = [], things = [], site, room }) {
  if (posts.length) await write('posts', posts.map(doc));
  if (ideas.length) await write('ideas', ideas.map(doc));
  if (things.length) await write('things', things);
  if (site) await write('site', [{ id: 'site', data: site }]);
  if (room) await write('site', [{ id: 'room', data: room }]);
  changed('all');
}

// The AI that makes rooms from photos or words (supabase/functions/read-room). Throws an Error with a short code.
export async function askRoom(body) {
  const { data, error } = await sb.functions.invoke('read-room', { body: { ...body, lang } });
  if (!error) return data;
  let code = 'offline';
  try { code = (await error.context.json()).error || 'api'; } catch { /* no answer at all */ }
  throw new Error(code);
}

// What is left of this member's AI allowance this month, in dollars → { left, cap }.
export async function aiLeft() {
  const r = ok(await sb.rpc('ai_left'));
  return r && { left: Math.max(0, r.cap - r.used) / 1e6, cap: r.cap / 1e6 };
}

if (AI_TRANSLATE) setTranslator((texts, to) => askRoom({ step: 'translate', texts, to }).then((r) => r.texts, (e) => {
  if (['no_key', 'bad_key', 'limit', 'allowance', 'not_member', 'bad_request'].includes(e.message)) translatorBroke(e.message);
  throw e;
}));

/* ---------- things ---------- */
export async function loadThings() {
  const rows = guest ? guest.things : ok(await sb.from('things').select('id, parent, data, created_at').eq('world', here.id));
  return (await unfold(rows)).map((r) => ({ createdAt: r.created_at, ...r.data, id: r.id, world: here.id, in: r.parent }));
}
export async function saveThing({ id, world: _, in: parent, ...data }) { await write('things', [{ id, parent, data }]); changed('xw-things'); }

/* ---------- sticky notes and replies ---------- */
// Refreshes can overlap; only the newest one may fill the cache, so an older, slower answer never undoes a change.
let notesRun = null;
function refreshNotes() {
  if (guest) return;
  const run = (async () => {
    const { data, error } = await sb.from('notes').select('*').eq('world', here.id).order('created_at', { ascending: false });
    if (run !== notesRun) return notesRun;
    if (error) { console.warn(error); return; }
    cache.notes = data.map((r) => ({
      id: r.id, text: r.text, color: r.color, author: names.get(r.author) || '', pos: r.pos, normal: r.normal, scene: r.scene, createdAt: r.created_at,
      found: r.found, read: r.read, published: r.published, mine: r.author === mine.id, byOwner: r.author === here.owner,
    }));
  })();
  notesRun = run;
  return run;
}
export async function loadNotes() {
  await refreshNotes();
  // looking at my own house as a visitor: only what a visitor would see
  return loggedInAsOwner() && !isOwner() ? cache.notes.filter((n) => n.published || /^(post|note|thing|photo)\|/.test(n.scene || '')) : cache.notes;
}
export const notesCache = () => cache.notes;
export async function submitNote(n) {
  ok(await sb.from('notes').insert({ id: n.id, world: here.id, text: n.text, color: n.color, scene: n.scene, pos: n.pos, normal: n.normal }));
  await refreshNotes(); changed('xw-notes');
}
export async function patchNote(id, patch) {
  const data = ok(await sb.from('notes').update(patch).eq('id', id).select('id'));
  if (data.length) cache.notes = cache.notes.map((n) => (n.id === id ? { ...n, ...patch } : n));
  await refreshNotes(); changed('xw-notes');
  if (!data.length) throw new Error('note not saved'); // the note is gone, or the login has expired
}
// Messages: what others left in my house, and answers to what I left anywhere (schema.sql: inbox). seen: up to when I have looked.
const mySeen = async () => ok(await sb.from('site').select('data').eq('world', mine.world).eq('id', 'inbox').maybeSingle())?.data?.seen || '';
export async function inbox() { const [list, news, seen] = await Promise.all([sb.rpc('inbox').then(ok), sb.rpc('news_mine').then((r) => r.data || []), mySeen()]); return { list: [...(list || []), ...news].sort((a, b) => (a.at < b.at ? 1 : -1)), seen }; }
export async function inboxSeen(at) { await write('site', [{ id: 'inbox', data: { seen: at } }]); }
export async function deleteNote(id) { ok(await sb.from('notes').delete().eq('id', id)); await refreshNotes(); changed('xw-notes'); }

/* ---------- calendar ---------- */
async function refreshCalendar() {
  const [a, t, b] = await Promise.all([sb.from('availability').select('slot').eq('world', here.id), sb.rpc('taken_slots', { w: here.id }), sb.from('bookings').select('*').eq('world', here.id).order('slot')]);
  if (!a.error) cache.avail = new Set(a.data.map((r) => r.slot));
  if (!t.error) cache.taken = new Set(t.data);
  if (!b.error) cache.bookings = b.data.map((r) => ({ id: r.id, slot: r.slot, name: r.name, contact: r.contact, topic: r.topic, status: r.status, answer: r.answer || '', createdAt: r.created_at, mine: r.person === mine.id }));
}
export const availabilityCache = () => cache.avail;
export const takenCache = () => cache.taken;
export const bookingsCache = () => cache.bookings;
export async function saveAvailability(set) {
  const before = cache.avail, add = [...set].filter((s) => !before.has(s)), del = [...before].filter((s) => !set.has(s));
  cache.avail = new Set(set);
  if (add.length) ok(await sb.from('availability').upsert(add.map((slot) => ({ world: mine.world, slot })), { onConflict: 'world,slot', ignoreDuplicates: true }));
  if (del.length) ok(await sb.from('availability').delete().eq('world', mine.world).in('slot', del));
  changed('xw-avail');
}
export async function submitBooking(b) {
  ok(await sb.from('bookings').insert({ id: b.id, world: here.id, slot: b.slot, name: b.name, contact: b.contact, topic: b.topic }));
  await refreshCalendar(); changed('xw-bookings');
}
export async function setBookingStatus(id, status, answer = '') { ok(await sb.from('bookings').update({ status, answer: answer.trim().slice(0, 280) || null, answered_at: new Date().toISOString() }).eq('id', id)); await refreshCalendar(); changed('xw-bookings'); }

/* ---------- shared counters (waves, garden water) ---------- */
async function refreshPlay() {
  const { data } = await sb.from('counters').select('key, value').eq('world', here.id);
  for (const r of data || []) cache.play[r.key] = Number(r.value);
}
export const playCache = () => cache.play;
export async function bumpPlay(key) {
  if (guest) { cache.play[key]++; return cache.play; } // only on their screen
  const { data, error } = await sb.rpc('bump_counter', { w: here.id, k: key });
  if (!error) cache.play[key] = Number(data);
  return cache.play;
}
