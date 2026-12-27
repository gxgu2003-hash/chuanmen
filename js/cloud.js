// Supabase backend. Used by content.js when js/config.js has a project URL; never imported directly by pages.
// Tables and access rules: supabase/schema.sql.
import { SUPABASE, OWNER_EMAIL } from './config.js';

let sb = null;
let session = null;
const cache = { notes: [], avail: new Set(), taken: new Set(), bookings: [], play: { waves: 0, water: 0 } };
const MY_NOTES = 'xw-cloud-my-notes-v1', MY_BOOKINGS = 'xw-cloud-my-bookings-v1', VIEW_AS_VISITOR = 'xw-view-as-visitor';
const readLS = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const writeLS = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const announce = (key) => window.dispatchEvent(new CustomEvent('xw:change', { detail: { key } }));
// Notes changed in one tab (say, deleted in the 发布台) also change in the others, so the room takes them off the wall.
const tabs = typeof BroadcastChannel === 'function' ? new BroadcastChannel('xw-notes') : null;
if (tabs) tabs.onmessage = () => announce('xw-notes');
const changed = (key) => { announce(key); if (key === 'xw-notes') tabs?.postMessage(1); };
const fail = (error) => { if (error) { console.error(error); throw new Error(error.message || 'cloud error'); } };

// Did this page open from the login email? (checked before the client tidies up the address bar)
const fromEmailLink = /access_token=|type=magiclink|[?&]code=/.test(location.hash + location.search);
export const cameFromEmailLink = () => fromEmailLink;

export async function init() {
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  sb = createClient(SUPABASE.url, SUPABASE.anonKey, { auth: { persistSession: true, detectSessionInUrl: true } });
  session = (await sb.auth.getSession()).data.session;
  sb.auth.onAuthStateChange((_e, s) => { session = s; changed('xw-owner'); });
  await Promise.all([refreshNotes(), refreshCalendar(), refreshPlay()]);
}

/* ---------- owner ---------- */
export const loggedInAsOwner = () => !!session && session.user?.email?.toLowerCase() === OWNER_EMAIL.toLowerCase();
export const isOwner = () => loggedInAsOwner() && !readLS(VIEW_AS_VISITOR, false);
export function setOwner(on) { writeLS(VIEW_AS_VISITOR, !on); changed('xw-owner'); }
export async function signIn(email) {
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: false } });
  fail(error);
}
// Email + password: works anywhere, including the home-screen app (an email link would open another browser).
export async function signInPassword(email, password) {
  const { error } = await sb.auth.signInWithPassword({ email, password });
  fail(error);
}
// Set or change the password (must already be logged in, e.g. via the email link).
export async function setPassword(password) {
  const { error } = await sb.auth.updateUser({ password });
  fail(error);
}
export async function signOut() { await sb.auth.signOut(); changed('xw-owner'); }

/* ---------- posts / ideas / site (stored as JSON documents) ---------- */
async function docs(table) {
  const { data, error } = await sb.from(table).select('id, data');
  fail(error);
  return data.map((r) => ({ ...r.data, id: r.id }));
}
export const loadPosts = () => docs('posts');
export const loadIdeas = () => docs('ideas');
export async function loadSite() {
  const { data, error } = await sb.from('site').select('data').eq('id', 'site').maybeSingle();
  fail(error);
  return data ? data.data : null;
}
// How the room is arranged: its own row next to the site info, so saving one never overwrites the other.
export async function loadRoom() {
  const { data, error } = await sb.from('site').select('data').eq('id', 'room').maybeSingle();
  fail(error);
  return data ? data.data : null;
}
export async function saveRoom(room) {
  const { data, error } = await sb.from('site').upsert({ id: 'room', data: room }).select('id');
  fail(error);
  if (!data.length) throw new Error('room not saved');
  changed('xw-room');
}
async function upsert(table, item) {
  const { id, ...rest } = item;
  const { error } = await sb.from(table).upsert({ id, data: rest, updated_at: new Date().toISOString() });
  fail(error); changed('xw-' + table);
}
async function remove(table, id) { const { error } = await sb.from(table).delete().eq('id', id); fail(error); changed('xw-' + table); }
export const savePost = (p) => upsert('posts', p);
export const deletePost = (id) => remove('posts', id);
export const saveIdea = (i) => upsert('ideas', i);
export const deleteIdea = (id) => remove('ideas', id);
export async function saveSite(site) {
  const { error } = await sb.from('site').upsert({ id: 'site', data: site });
  fail(error); changed('xw-site');
}
// First time: copy the JSON files of the site into the database.
export async function importAll({ posts, ideas, site }) {
  if (posts.length) fail((await sb.from('posts').upsert(posts.map(({ id, ...d }) => ({ id, data: d })))).error);
  if (ideas.length) fail((await sb.from('ideas').upsert(ideas.map(({ id, ...d }) => ({ id, data: d })))).error);
  if (site) fail((await sb.from('site').upsert({ id: 'site', data: site })).error);
  changed('all');
}

/* ---------- things (table `things`, one row per thing, grouped by world) ---------- */
export async function loadThings(world) {
  const { data, error } = await sb.from('things').select('id, world, parent, data, created_at').eq('world', world);
  if (error) throw new Error(error.message || 'things'); // quiet: before the table exists this is expected
  return data.map((r) => ({ createdAt: r.created_at, ...r.data, id: r.id, world: r.world, in: r.parent }));
}
export async function saveThing(t) {
  const { id, world, in: parent, ...rest } = t;
  fail((await sb.from('things').upsert({ id, world, parent, data: rest, updated_at: new Date().toISOString() })).error);
  changed('xw-things');
}
export async function deleteThing(id) { fail((await sb.from('things').delete().eq('id', id)).error); changed('xw-things'); }

/* ---------- media ---------- */
export async function uploadMedia(file, name = file.name || 'file') {
  const ext = (name.match(/\.([a-z0-9]+)$/i) || [, (file.type.split('/')[1] || 'bin')])[1].toLowerCase();
  const d = new Date();
  const path = `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb.storage.from('media').upload(path, file, { contentType: file.type || undefined, upsert: false });
  fail(error);
  return sb.storage.from('media').getPublicUrl(path).data.publicUrl;
}

/* ---------- visitor notes ---------- */
// What happened to every note: { asOf, found: [ids], unfound: [ids], gone: [ids] }, one row in the `site` table
// (everyone can read it, only the owner can write it). It holds ids only, never what a note says.
// The owner's browser keeps it up to date by itself; a visitor's browser uses it to follow the notes they left.
const NOTE_STATUS = 'note-status';
const DAY = 24 * 3600 * 1000;

function publishNoteStatus(rows, prev) {
  if (rows.length >= 1000) return; // the database answers with at most 1000 rows: this list may be incomplete
  const here = new Set(rows.map((r) => r.id));
  const next = {
    found: rows.filter((r) => r.found).map((r) => r.id).sort(),
    unfound: rows.filter((r) => !r.found).map((r) => r.id).sort(),
    gone: [...new Set([...(prev?.gone || []), ...(prev?.found || []), ...(prev?.unfound || [])])].filter((id) => !here.has(id)).sort(),
  };
  if (prev && ['found', 'unfound', 'gone'].every((k) => JSON.stringify(prev[k]) === JSON.stringify(next[k]))) return;
  sb.from('site').upsert({ id: NOTE_STATUS, data: { asOf: new Date().toISOString(), ...next } })
    .then(({ error }) => { if (error) console.warn('note status', error); }); // the next visit tries again
}

// Copies of my own notes that the owner has not deleted. Deleted ones are only hidden, not erased from the device.
function myLiveNotes(mine, status) {
  if (!status) return mine;
  const found = new Set(status.found), unfound = new Set(status.unfound), gone = new Set(status.gone);
  return mine.filter((n) => {
    if (gone.has(n.id)) return false;
    if (found.has(n.id) || unfound.has(n.id)) return true;
    // Never listed: either new since the list was written, or deleted before the list existed (a day of margin for wrong clocks).
    return !(Date.parse(n.createdAt) < Date.parse(status.asOf) - DAY);
  }).map((n) => ({ ...n, found: found.has(n.id), published: false })); // public ones are read from the database itself
}

// Refreshes can overlap; only the newest one may fill the cache, so an older, slower answer never undoes a change.
let notesRun = null;
function refreshNotes() {
  const run = (async () => {
    const asOwner = loggedInAsOwner();
    const [{ data, error }, st] = await Promise.all([
      sb.from('notes').select('*').order('created_at', { ascending: false }),
      sb.from('site').select('data').eq('id', NOTE_STATUS).maybeSingle(),
    ]);
    if (run !== notesRun) return notesRun;
    if (error) { console.error(error); return; }
    const mine = readLS(MY_NOTES, []);
    const mineIds = new Set(mine.map((n) => n.id));
    const ids = new Set(data.map((n) => n.id));
    // A visitor cannot read their own unpublished notes back, so those come from this device.
    // The owner reads every note: one that is only on this device was deleted, and must not come back as "not found yet".
    const onlyHere = asOwner ? [] : myLiveNotes(mine, st.data?.data).filter((n) => !ids.has(n.id));
    if (asOwner && loggedInAsOwner() && !st.error) publishNoteStatus(data, st.data?.data);
    cache.notes = [...data.map(fromRow), ...onlyHere].map((n) => ({ ...n, mine: mineIds.has(n.id) }));
  })();
  notesRun = run;
  return run;
}
const fromRow = (r) => ({ id: r.id, text: r.text, color: r.color, author: r.author, pos: r.pos, normal: r.normal, scene: r.scene, createdAt: r.created_at, found: r.found, read: r.read, published: r.published });
export async function loadNotes() {
  await refreshNotes();
  // logged in but looking as a visitor: show only what a visitor would see
  return isOwner() ? cache.notes : cache.notes.filter((n) => n.published || n.mine);
}
export const notesCache = () => cache.notes;
export async function submitNote(note) {
  const row = { id: note.id, text: note.text, color: note.color, author: note.author, pos: note.pos, normal: note.normal, scene: note.scene };
  fail((await sb.from('notes').insert(row)).error);
  writeLS(MY_NOTES, [...readLS(MY_NOTES, []), note]);
  await refreshNotes(); changed('xw-notes');
}
export async function patchNote(id, patch) {
  const { data, error } = await sb.from('notes').update(patch).eq('id', id).select('id');
  fail(error);
  if (!data.length) { // no error, but nothing was saved: the note is gone, or the login has expired
    await refreshNotes(); changed('xw-notes');
    throw new Error('note not saved');
  }
  cache.notes = cache.notes.map((n) => (n.id === id ? { ...n, ...patch } : n));
  await refreshNotes(); changed('xw-notes');
}
export async function deleteNote(id) {
  fail((await sb.from('notes').delete().eq('id', id)).error);
  writeLS(MY_NOTES, readLS(MY_NOTES, []).filter((n) => n.id !== id)); // also forget this device's own copy
  await refreshNotes(); changed('xw-notes');
}

/* ---------- calendar ---------- */
async function refreshCalendar() {
  const [a, t] = await Promise.all([sb.from('availability').select('slot'), sb.from('taken_slots').select('slot')]);
  if (!a.error) cache.avail = new Set(a.data.map((r) => r.slot));
  if (!t.error) cache.taken = new Set(t.data.map((r) => r.slot));
  if (loggedInAsOwner()) {
    const b = await sb.from('bookings').select('*').order('slot');
    if (!b.error) cache.bookings = b.data.map((r) => ({ id: r.id, slot: r.slot, name: r.name, contact: r.contact, topic: r.topic, status: r.status, createdAt: r.created_at }));
  } else {
    const mine = readLS(MY_BOOKINGS, []);
    if (mine.length) {
      const s = await sb.rpc('booking_status', { ids: mine.map((m) => m.id) });
      const st = new Map((s.data || []).map((r) => [r.id, r.status]));
      cache.bookings = mine.map((m) => ({ ...m, status: st.get(m.id) || m.status, mine: true }));
    }
  }
}
export const availabilityCache = () => cache.avail;
export const takenCache = () => cache.taken;
export const bookingsCache = () => cache.bookings;
export async function saveAvailability(set) {
  const before = cache.avail;
  const add = [...set].filter((s) => !before.has(s)), del = [...before].filter((s) => !set.has(s));
  cache.avail = new Set(set);
  if (add.length) fail((await sb.from('availability').upsert(add.map((slot) => ({ slot })))).error);
  if (del.length) fail((await sb.from('availability').delete().in('slot', del)).error);
  changed('xw-avail');
}
export async function submitBooking(b) {
  fail((await sb.from('bookings').insert({ id: b.id, slot: b.slot, name: b.name, contact: b.contact, topic: b.topic })).error);
  writeLS(MY_BOOKINGS, [...readLS(MY_BOOKINGS, []), b]);
  await refreshCalendar(); changed('xw-bookings');
}
export async function setBookingStatus(id, status) {
  fail((await sb.from('bookings').update({ status }).eq('id', id)).error);
  await refreshCalendar(); changed('xw-bookings');
}

/* ---------- shared counters (waves, garden water) ---------- */
async function refreshPlay() {
  const { data } = await sb.from('counters').select('key, value');
  for (const r of data || []) cache.play[r.key] = Number(r.value);
}
export const playCache = () => cache.play;
export async function bumpPlay(key) {
  const { data, error } = await sb.rpc('bump_counter', { k: key });
  if (!error) cache.play[key] = Number(data);
  return cache.play;
}
