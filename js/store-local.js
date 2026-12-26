// Trial mode: pretend accounts and all data in this browser's IndexedDB.
import { demoWorld } from './demo.js';

const TABLES = ['members', 'worlds', 'places', 'items', 'notes', 'photos'];
const SESSION = 'cm-local-me';
let db;
const wrap = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const all = (t) => wrap(db.transaction(t).objectStore(t).getAll());
const get = (t, id) => wrap(db.transaction(t).objectStore(t).get(id));
// ops: [[table, 'put' | 'delete', value or id], …] in one transaction
const write = (ops) => new Promise((ok, no) => {
  if (!ops.length) return ok();
  const tx = db.transaction([...new Set(ops.map((o) => o[0]))], 'readwrite');
  for (const [t, op, v] of ops) tx.objectStore(t)[op](v);
  tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => no(tx.error || new Error('没存上'));
});
const copy = (v) => JSON.parse(JSON.stringify(v));

let mine = null;
async function loadMe() {
  const id = localStorage.getItem(SESSION);
  const m = id && await get('members', id);
  const w = m && (await all('worlds')).find((x) => x.owner === m.id);
  mine = m && w ? { id: m.id, name: m.name, admin: true, world: w.id } : null;
}

export async function init() {
  const open = indexedDB.open('chuanmen', 1);
  open.onupgradeneeded = () => TABLES.forEach((t) => open.result.createObjectStore(t, { keyPath: 'id' }));
  db = await wrap(open);
  if (!(await all('members')).length) {
    const d = demoWorld();
    await write([['members', 'put', d.member], ['worlds', 'put', d.world], ...d.places.map((p) => ['places', 'put', p]), ...d.items.map((i) => ['items', 'put', i])]);
  }
  await loadMe();
}
export const me = () => mine;
export const accounts = async () => (await all('members')).filter((m) => !m.demo);
export async function signIn({ id }) { localStorage.setItem(SESSION, id); await loadMe(); }
export async function signUp() {}
export async function join({ name }) {
  const id = crypto.randomUUID();
  await write([['members', 'put', { id, name }], ['worlds', 'put', { id: crypto.randomUUID(), owner: id, name: name + '的家' }]]);
  await signIn({ id });
}
export async function signOut() { localStorage.removeItem(SESSION); mine = null; }

export async function worlds() {
  const names = new Map((await all('members')).map((m) => [m.id, m.name]));
  return (await all('worlds')).map((w) => ({ ...w, ownerName: names.get(w.owner) || '' }));
}
const own = async (world) => { const w = await get('worlds', world); if (!mine || w?.owner !== mine.id) throw new Error('这不是你的家'); };
export async function saveWorld(w) { await own(w.id); const { ownerName, ...rest } = w; await write([['worlds', 'put', copy(rest)]]); }
export async function loadWorld(id) {
  const [ws, p, i] = await Promise.all([worlds(), all('places'), all('items')]);
  const world = ws.find((w) => w.id === id);
  return world ? { world, places: p.filter((x) => x.world === id), items: i.filter((x) => x.world === id) } : null;
}
export async function savePlace(p) { await own(p.world); await write([['places', 'put', copy(p)]]); }
export async function deletePlace(p) {
  await own(p.world);
  await write([['places', 'delete', p.id], ...(await all('items')).filter((i) => i.place === p.id).map((i) => ['items', 'delete', i.id])]);
}
export async function saveItems(list) { for (const w of new Set(list.map((i) => i.world))) await own(w); await write(list.map((i) => ['items', 'put', copy(i)])); }
export async function deleteItem(i) { await own(i.world); await write([['items', 'delete', i.id]]); }

export async function notes(world) {
  const names = new Map((await all('members')).map((m) => [m.id, m.name]));
  return (await all('notes')).filter((n) => n.world === world).map((n) => ({ ...n, authorName: names.get(n.author) || '' })).sort((a, b) => b.at.localeCompare(a.at));
}
export async function addNote(world, text) { await write([['notes', 'put', { id: crypto.randomUUID(), world, author: mine.id, text, at: new Date().toISOString() }]]); }
export async function deleteNote(n) { await write([['notes', 'delete', n.id]]); }

export async function uploadPhoto(blob) {
  const src = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
  const id = crypto.randomUUID();
  await write([['photos', 'put', { id, src }]]);
  return id;
}
export async function photoUrl(path) { return (await get('photos', path))?.src || ''; }
export const invite = async () => null;
export const newInvite = async () => null;

// The AI that reads room photos runs on this computer's preview server (serve.py → read_room.py).
// On a plain file server or GitHub Pages there is none, and the caller falls back to the browser guess.
export const hasRoomAI = ['localhost', '127.0.0.1'].includes(location.hostname);
export async function readRoomAI(body) {
  try {
    const r = await fetch('/api/read-room', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return r.headers.get('content-type')?.includes('json') ? await r.json() : { error: 'no_server' };
  } catch { return { error: 'offline' }; }
}
