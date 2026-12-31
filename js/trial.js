// The trial version (/trial/…, put there by tools/trial.sh): new pages in front of the real houses. Whatever is changed there is changed for real, so both
// versions always show the same. Only one thing stands between: before a row about how a house looks is changed there for the first time, how it
// was is kept beside it, once ('house:was5-…': rows only their owner can read, schema.sql: site_open).
import { toast } from './dom.js';

export const TRIAL = /\/trial\//.test(location.pathname);
export const NEXT = TRIAL; // what is still being tried out: rooms put together on a map, lofts drawn by hand. Published by writing `true` here
const WAS = 'house:was5-site-', NO = '试用版里不能做这件事。注册、改密码和邀请朋友，请到正式版';
const refuse = (error) => { toast(NO, 6000); return { data: null, error: { message: error } }; };

/* ---------- the fourth trial kept its changes apart: { table, key, row, base } in rows of their own. carry.js brings in what is still there. ---------- */
const KEYS = { posts: ['world', 'id'], ideas: ['world', 'id'], site: ['world', 'id'], things: ['world', 'id'], notes: ['id'], bookings: ['id'], availability: ['world', 'slot'],
  counters: ['world', 'key'], feedback: ['id'], wants: ['person', 'what'], members: ['user_id'], worlds: ['id'] };
export const KEPT = 'house:trial4-', KEPT_KEYS = KEYS;
const markOf = ({ updated_at, ...r }) => { const t = JSON.stringify(r, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)); let a = 5381, b = 52711; for (let i = 0; i < t.length; i++) { a = (a * 33) ^ t.charCodeAt(i); b = (b * 31) ^ t.charCodeAt(i); } return `${t.length}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`; };
export const mark = (row) => (row ? markOf(row) : '');
export async function readKept(sb, world) {
  const out = [];
  for (let from = 0; ; from += 200) {
    const { data, error } = await sb.from('site').select('id, data').eq('world', world).like('id', KEPT + '%').order('id').range(from, from + 199);
    if (error) throw new Error(error.message);
    out.push(...data); if (data.length < 200) return out;
  }
}

/* ---------- the database client cloud.js gets ---------- */
const same = /^(inbox|site)$/, done = new Set(); // rows that say nothing about how a house looks
async function keepFirst(sb, world, ids) {
  const want = ids.filter((id) => typeof id === 'string' && !same.test(id) && !id.startsWith('house:was') && !done.has(world + id)); if (!world || !want.length) return;
  const there = async (list) => { const { data, error } = await sb.from('site').select('id, data').eq('world', world).in('id', list); if (error) throw new Error(error.message); return data; };
  const [now, kept] = await Promise.all([there(want), there(want.map((id) => WAS + id))]), has = new Set(kept.map((r) => r.id)), rows = now.filter((r) => !has.has(WAS + r.id)).map((r) => ({ id: WAS + r.id, world, data: { id: r.id, data: r.data }, updated_at: new Date().toISOString() }));
  if (rows.length) { const { error } = await sb.from('site').upsert(rows, { onConflict: 'world,id', ignoreDuplicates: true }); if (error) throw new Error(error.message); } // without a copy nothing is changed
  for (const id of want) done.add(world + id);
}
const later = (first, q) => ({ then: (yes, no) => first().then(() => q).catch((e) => ({ data: null, error: { message: e.message } })).then(yes, no) });
function site(sb) {
  const q = sb.from('site');
  return new Proxy(q, { get(t, k) {
    if (k === 'upsert') return (rows, opts) => { const list = [].concat(rows); return later(() => keepFirst(sb, list[0]?.world, list.map((r) => r.id)), t.upsert(rows, opts)); };
    if (k === 'delete') return () => { const eq = {}, d = t.delete(), one = { eq(c, v) { eq[c] = v; d.eq(c, v); return one; }, then: (yes, no) => later(() => keepFirst(sb, eq.world, [eq.id]), d).then(yes, no) }; return one; };
    return typeof t[k] === 'function' ? t[k].bind(t) : t[k];
  } });
}
export async function trialClient(sb) {
  const quiet = { tapped: null, my_invite: null };
  return {
    auth: new Proxy(sb.auth, { get(a, k) {
      if (['signUp', 'resend', 'resetPasswordForEmail', 'updateUser'].includes(k)) return async () => refuse('trial');
      return typeof a[k] === 'function' ? a[k].bind(a) : a[k];
    } }),
    channel: (...a) => sb.channel(...a), removeChannel: (c) => sb.removeChannel(c), functions: sb.functions, storage: sb.storage,
    from: (table) => (table === 'site' ? site(sb) : sb.from(table)),
    rpc(name, args) {
      if (name in quiet) return Promise.resolve({ data: quiet[name], error: null });
      if (['join_village', 'new_invite', 'set_member_invites', 'set_ai_cap'].includes(name)) return Promise.resolve(refuse('trial'));
      return sb.rpc(name, args);
    },
  };
}
