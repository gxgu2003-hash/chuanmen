// Shared mode: Supabase. Who may read or change what is decided by supabase/schema.sql, not here.
import { SUPABASE } from './config.js';

let sb, session = null, mine = null;
const SAY = [
  [/bad code/, '邀请码不对，或者已经用完了'], [/Invalid login credentials/i, '邮箱或密码不对'],
  [/already registered/i, '这个邮箱注册过了，直接登录就行'], [/at least \d+ characters/i, '密码太短了'],
  [/row-level security/i, '没有权限，或者照片已经传满 400 张'], [/Failed to fetch|NetworkError/i, '网络连不上，等一下再试'],
];
function ok({ data, error }) {
  if (!error) return data;
  console.error(error);
  const m = error.message || '';
  throw new Error((SAY.find(([re]) => re.test(m)) || [, m || '出错了'])[1]);
}

async function loadMe() {
  mine = null;
  if (!session) return;
  const uid = session.user.id;
  const m = ok(await sb.from('members').select('*').eq('user_id', uid).maybeSingle());
  if (!m) return;
  const w = ok(await sb.from('worlds').select('id').eq('owner', uid).single());
  mine = { id: uid, name: m.name, admin: m.is_admin, world: w.id };
}
export async function init() {
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  sb = createClient(SUPABASE.url, SUPABASE.key);
  session = ok(await sb.auth.getSession()).session;
  await loadMe();
}
export const me = () => mine;
export const accounts = async () => (session ? [{ id: session.user.id }] : []); // logged in, maybe not joined yet
export async function signIn({ email, password }) { session = ok(await sb.auth.signInWithPassword({ email, password })).session; await loadMe(); }
export async function signUp({ email, password }) {
  session = ok(await sb.auth.signUp({ email, password })).session;
  if (!session) throw new Error('账号建好了，但还要点邮件确认。请管理员在 Supabase 里关掉 Confirm email');
}
export async function join({ code, name }) { ok(await sb.rpc('join_village', { p_code: code, p_name: name })); await loadMe(); }
export async function signOut() { await sb.auth.signOut(); session = null; mine = null; urls.clear(); }

const split = ({ id, world, place, ...data }) => ({ id, world, place, data });
const names = async () => new Map(ok(await sb.from('members').select('user_id, name')).map((m) => [m.user_id, m.name]));
export async function worlds() {
  const [w, n] = await Promise.all([sb.from('worlds').select('*').order('created_at').then(ok), names()]);
  return w.map((r) => ({ ...r.data, id: r.id, owner: r.owner, ownerName: n.get(r.owner) || '' }));
}
export async function saveWorld({ id, owner, ownerName, ...data }) { ok(await sb.from('worlds').update({ data }).eq('id', id)); }

// Supabase returns at most 1000 rows at a time
async function every(table, world) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const rows = ok(await sb.from(table).select('*').eq('world', world).order('created_at').order('id').range(from, from + 999));
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}
export async function loadWorld(id) {
  const [ws, p, i] = await Promise.all([worlds(), every('places', id), every('items', id)]);
  const world = ws.find((w) => w.id === id);
  return world ? { world, places: p.map((r) => ({ ...r.data, id: r.id, world: r.world })), items: i.map((r) => ({ ...r.data, id: r.id, world: r.world, place: r.place })) } : null;
}
export async function savePlace(p) { const { id, world, data } = split(p); ok(await sb.from('places').upsert({ id, world, data })); }
export async function deletePlace(p) { ok(await sb.from('places').delete().eq('id', p.id)); }
export async function saveItems(list) { if (list.length) ok(await sb.from('items').upsert(list.map(split))); }
export async function deleteItem(i) { ok(await sb.from('items').delete().eq('id', i.id)); }

export async function notes(world) {
  const [r, n] = await Promise.all([sb.from('notes').select('*').eq('world', world).order('created_at', { ascending: false }).limit(200).then(ok), names()]);
  return r.map((x) => ({ id: x.id, world, author: x.author, authorName: n.get(x.author) || '', text: x.text, at: x.created_at }));
}
export async function addNote(world, text) { ok(await sb.from('notes').insert({ world, text })); }
export async function deleteNote(n) { ok(await sb.from('notes').delete().eq('id', n.id)); }

export async function uploadPhoto(blob) {
  const path = `${mine.id}/${crypto.randomUUID()}.jpg`;
  ok(await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }));
  return path;
}
const urls = new Map(); // path → { url, until }: links to private photos last an hour
export async function photoUrl(path) {
  const c = urls.get(path);
  if (c && c.until > Date.now()) return c.url;
  const url = ok(await sb.storage.from('photos').createSignedUrl(path, 3600)).signedUrl;
  urls.set(path, { url, until: Date.now() + 50 * 60e3 });
  return url;
}
export async function invite() { return mine?.admin ? ok(await sb.from('invites').select('code, uses_left').limit(1).maybeSingle()) : null; }
export async function newInvite() { ok(await sb.rpc('new_invite')); return invite(); }

// Supabase Edge Function supabase/functions/read-room (keeps the Anthropic key, checks membership).
export const hasRoomAI = true;
export async function readRoomAI(body) {
  const { data, error } = await sb.functions.invoke('read-room', { body });
  if (!error) return data;
  try { return await error.context.json(); } catch { return { error: /fetch|network/i.test(error.message || '') ? 'offline' : 'no_server' }; }
}
