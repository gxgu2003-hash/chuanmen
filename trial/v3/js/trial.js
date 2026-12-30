// The trial version (/trial/…, put there by tools/trial.sh): it shows the real houses, but whatever is changed stays in this browser.
// It stands between cloud.js and the database: everything is read from there, nothing is written; what would have been written is kept in
// IndexedDB, per account, and laid over what is read. On the real site this file does nothing.
import { toast } from './dom.js';

export const TRIAL = /\/trial\//.test(location.pathname);

const KEYS = { posts: ['world', 'id'], ideas: ['world', 'id'], site: ['world', 'id'], things: ['world', 'id'], notes: ['id'], bookings: ['id'], availability: ['world', 'slot'],
  counters: ['world', 'key'], feedback: ['id'], wants: ['person', 'what'], members: ['user_id'], worlds: ['id'] };
const NEW = { // what the database fills in by itself
  posts: () => ({}), ideas: () => ({}), site: () => ({}), things: () => ({ created_at: now() }), availability: () => ({}), counters: () => ({}), wants: (u) => ({ person: u }), members: () => ({}),
  notes: (u) => ({ author: u, created_at: now(), found: false, read: false, published: false, pos: null, normal: null, scene: null }),
  bookings: (u) => ({ person: u, status: 'pending', created_at: now(), answer: null }),
  feedback: (u) => ({ id: crypto.randomUUID(), author: u, status: 'new', created_at: now(), answer: null }),
};
const now = () => new Date().toISOString();
const NO = '试用版里不能做这件事。注册、改密码和邀请朋友，请到正式版';
const refuse = (error) => { toast(NO, 6000); return { data: null, error: { message: error } }; };

/* ---------- kept in this browser ---------- */
let store = null, uid = '', kept = {}; // kept: { table: { key: row, or null when it is deleted } }
const openStore = () => new Promise((yes, no) => { const r = indexedDB.open('cm-trial', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
const kv = async (mode, run) => { store ||= await openStore(); return new Promise((yes, no) => { const t = store.transaction('kv', mode), r = run(t.objectStore('kv')); t.oncomplete = () => yes(r?.result); t.onerror = t.onabort = () => no(t.error); }); };
const load = async (u) => { if (u === uid) return; kept = (await kv('readonly', (s) => s.get('rows:' + u))) || {}; uid = u; };
const save = () => kv('readwrite', (s) => s.put(kept, 'rows:' + uid));
export const changes = () => Object.values(kept).reduce((n, t) => n + Object.keys(t).length, 0);
export const forget = () => kv('readwrite', (s) => s.clear()); // back to what the real houses look like

/* ---------- photos and other files ---------- */
const shown = new Map(); // the address a picture has on this page → the path it is kept under
async function linkOf(path) {
  for (const [url, p] of shown) if (p === path) return url;
  const file = await kv('readonly', (s) => s.get('file:' + path));
  if (!file) return null;
  const url = URL.createObjectURL(file); shown.set(url, path);
  return url;
}
const fold = (row) => { let t = JSON.stringify(row); for (const [url, p] of shown) t = t.replaceAll(url, 'media://' + p); return JSON.parse(t); };

/* ---------- one question to the database, as supabase-js writes it ---------- */
const like = (p) => new RegExp('^' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll('%', '[\\s\\S]*') + '$');
class Ask {
  constructor(sb, table) { Object.assign(this, { sb, table, tests: [], sorts: [], job: null, back: false, one: false, span: null }); }
  select() { this.back = true; return this; }
  eq(k, v) { this.tests.push(['eq', k, v, (r) => String(r[k]) === String(v)]); return this; }
  in(k, list) { this.tests.push(['in', k, list, (r) => list.includes(r[k])]); return this; }
  like(k, p) { const re = like(p); this.tests.push(['like', k, p, (r) => re.test(r[k] ?? '')]); return this; }
  order(k, { ascending = true } = {}) { this.sorts.push([k, ascending]); return this; }
  range(a, b) { this.span = [a, b]; return this; }
  maybeSingle() { this.one = true; return this; }
  upsert(rows, opts = {}) { this.job = ['upsert', rows, opts]; return this; }
  insert(rows) { this.job = ['insert', rows, {}]; return this; }
  update(patch) { this.job = ['update', patch]; return this; }
  delete() { this.job = ['delete']; return this; }
  then(yes, no) { return this.run().catch((e) => ({ data: null, error: { message: e.message } })).then(yes, no); }
  key(r) { return KEYS[this.table].map((k) => r[k]).join('|'); }
  async rows() {
    const { sb, table } = this, own = kept[table] || {}, out = [], met = new Set();
    for (let from = 0; ; from += 1000) {
      let q = sb.from(table).select('*');
      for (const [how, k, v] of this.tests) q = q[how](k, v);
      for (const k of KEYS[table]) q = q.order(k);
      const { data, error } = await q.range(from, from + 999);
      if (error) throw new Error(error.message);
      for (const r of data) { const k = this.key(r); met.add(k); const x = k in own ? own[k] : r; if (x) out.push(x); }
      if (data.length < 1000) break;
    }
    for (const [k, r] of Object.entries(own)) if (r && !met.has(k)) out.push(r);
    const list = out.filter((r) => this.tests.every((t) => t[3](r)));
    return list.sort((a, b) => { for (const [k, up] of this.sorts) if (a[k] !== b[k]) return (a[k] < b[k] ? -1 : 1) * (up ? 1 : -1); return 0; });
  }
  async run() {
    const { table, job } = this;
    if (!job) {
      const list = structuredClone(await this.rows());
      return { data: this.one ? list[0] ?? null : this.span ? list.slice(this.span[0], this.span[1] + 1) : list, error: null };
    }
    const own = (kept[table] ||= {});
    let list = [];
    if (job[0] === 'upsert' || job[0] === 'insert') {
      const rows = [].concat(fold(job[1]));
      for (const r of rows) {
        const full = { ...NEW[table](uid), ...r }, k = this.key(full);
        let was = own[k];
        if (was === undefined && job[0] === 'upsert' && rows.length < 20) { const q = new Ask(this.sb, table); for (const f of KEYS[table]) q.eq(f, full[f]); [was] = await q.rows(); }
        if (was && job[2].ignoreDuplicates) continue;
        own[k] = was ? { ...was, ...r } : full; list.push(own[k]); // what is not mentioned stays as it was
      }
    } else {
      list = await this.rows();
      const patch = job[0] === 'update' ? fold(job[1]) : null;
      for (const r of list) own[this.key(r)] = patch ? { ...r, ...patch } : null;
    }
    await save();
    return { data: this.back ? structuredClone(list) : null, error: null };
  }
}

/* ---------- the database client cloud.js gets ---------- */
export async function trialClient(sb) {
  const who = async () => { const u = (await sb.auth.getSession()).data.session?.user?.id || ''; if (u) await load(u); return u; };
  const quiet = { came: null, tapped: null, my_invite: null };
  return {
    auth: new Proxy(sb.auth, { get(a, k) {
      if (['signUp', 'resend', 'resetPasswordForEmail', 'updateUser'].includes(k)) return async () => refuse('trial');
      return typeof a[k] === 'function' ? a[k].bind(a) : a[k];
    } }),
    channel: (...a) => sb.channel(...a), removeChannel: (c) => sb.removeChannel(c), // who is here now, and what they say: real, and kept nowhere
    functions: sb.functions, // the AI is the real one, and counts
    from: (table) => { const q = new Ask(sb, table), run = q.run.bind(q); q.run = async () => { await who(); return run(); }; return q; },
    async rpc(name, args) {
      if (name in quiet) return { data: quiet[name], error: null };
      if (['join_village', 'new_invite', 'set_member_invites', 'set_ai_cap'].includes(name)) return refuse('trial');
      if (name === 'bump_counter') {
        await who();
        const row = (await new Ask(sb, 'counters').eq('world', args.w).eq('key', args.k).maybeSingle()).data, value = Number(row?.value || 0) + 1;
        await new Ask(sb, 'counters').upsert({ world: args.w, key: args.k, value });
        return { data: value, error: null };
      }
      // Presents are real: a friend gets what is given here. Unwrapped here, they still wait at the door of the real site.
      if (name === 'take_gift') { await who(); (kept.taken ||= {})[args.g] = { id: args.g }; await save(); return { data: null, error: null }; }
      const r = await sb.rpc(name, args);
      if (name === 'my_gifts' && !r.error) { await who(); r.data = r.data.filter((g) => !kept.taken?.[g.id]); }
      if (name === 'taken_slots' && !r.error) for (const b of Object.values(kept.bookings || {})) if (b && b.world === args.w && b.status !== 'declined' && !r.data.includes(b.slot)) r.data.push(b.slot);
      return r;
    },
    storage: { from: (bucket) => ({
      async upload(path, file) { const p = 'trial/' + path; await kv('readwrite', (s) => s.put(file, 'file:' + p)); return { data: { path: p }, error: null }; },
      async createSignedUrls(paths, seconds) {
        const here = paths.filter((p) => p.startsWith('trial/')), there = paths.filter((p) => !p.startsWith('trial/'));
        const { data, error } = there.length ? await sb.storage.from(bucket).createSignedUrls(there, seconds) : { data: [] };
        return { data: [...(data || []), ...(await Promise.all(here.map(async (path) => ({ path, signedUrl: await linkOf(path) }))))], error: error || null };
      },
    }) },
  };
}
