// The trial version (/trial/…, put there by tools/trial.sh): it shows the real houses, but whatever is changed stays apart.
// It stands between cloud.js and the database: everything is read from there, nothing that is there is changed; what would have been written is
// kept apart, for this person only, and laid over what is read. When the trial is published, carry.js brings it into the real house.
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

/* ---------- where it is kept: rows of their own, which only their owner can read ('house:' of a scene that is on no list, schema.sql: site_open) ---------- */
// One row per change: { table, key, row (null: deleted), base }. base: the mark of the real row when it was changed here for the first time,
// '' when there was none. So the real site can carry it over later and notices what was changed there meanwhile (carry.js).
// The number belongs to this trial and to the carry.js that is published with it. The next trial needs the next number here (and carry.js then reads both):
// otherwise the real site would take over what is still being tried.
export const KEPT = 'house:trial4-', KEPT_KEYS = KEYS;
const markOf = ({ updated_at, ...r }) => { const t = JSON.stringify(r, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)); let a = 5381, b = 52711; for (let i = 0; i < t.length; i++) { a = (a * 33) ^ t.charCodeAt(i); b = (b * 31) ^ t.charCodeAt(i); } return `${t.length}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`; };
export const mark = (row) => (row ? markOf(row) : '');
let real = null, uid = '', home = '', kept = {}, base = {}; // kept: { table: { key: row, or null when it is deleted } }
export async function readKept(sb, world) {
  const out = [];
  for (let from = 0; ; from += 200) {
    const { data, error } = await sb.from('site').select('id, data').eq('world', world).like('id', KEPT + '%').order('id').range(from, from + 199);
    if (error) throw new Error(error.message);
    out.push(...data); if (data.length < 200) return out;
  }
}
let loading = null;
const load = (u) => { if (u === uid) return loading; uid = u; return (loading = (async () => {
  kept = {}; base = {}; home = (await real.from('worlds').select('id').eq('owner', u).maybeSingle()).data?.id || '';
  if (home) for (const { data: d } of await readKept(real, home)) if (d?.table) { (kept[d.table] ||= {})[d.key] = d.row; base[`${d.table} ${d.key}`] = d.base; }
})().catch((e) => { uid = ''; throw e; })); };
async function save(table, keys) {
  if (!home) return;
  const rows = keys.map((key) => ({ id: `${KEPT}${table}-${key}`, world: home, updated_at: now(), data: { table, key, row: kept[table][key] ?? null, base: base[`${table} ${key}`] ?? '' } }));
  for (let i = 0; i < rows.length; i += 50) { const { error } = await real.from('site').upsert(rows.slice(i, i + 50), { onConflict: 'world,id' }); if (error) throw new Error(error.message); }
}
export const changes = () => Object.values(kept).reduce((n, t) => n + Object.keys(t).length, 0);
export async function forget() { if (home) { const { error } = await real.from('site').delete().eq('world', home).like('id', KEPT + '%'); if (error) throw new Error(error.message); } } // back to what the real houses look like

/* ---------- one question to the database, as supabase-js writes it ---------- */
const like = (p) => new RegExp('^' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll('%', '[\\s\\S]*') + '$');
class Ask {
  constructor(sb, table) { Object.assign(this, { sb, table, tests: [], sorts: [], job: null, back: false, one: false, span: null, seen: new Map() }); }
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
      for (const r of data) { const k = this.key(r); if (table === 'site' && r.id.startsWith(KEPT)) continue; met.add(k); this.seen.set(k, r); const x = k in own ? own[k] : r; if (x) out.push(x); }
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
    const first = (k, r) => { if (!(k in own)) base[`${table} ${k}`] = mark(r); }, keys = [];
    let list = [];
    if (job[0] === 'upsert' || job[0] === 'insert') {
      const rows = [].concat(structuredClone(job[1]));
      for (const r of rows) {
        const full = { ...NEW[table](uid), ...r }, k = this.key(full);
        let was = own[k];
        if (was === undefined && job[0] === 'upsert' && rows.length < 20) { const q = new Ask(this.sb, table); for (const f of KEYS[table]) q.eq(f, full[f]); [was] = await q.rows(); first(k, q.seen.get(k)); } else first(k, null);
        if (was && job[2].ignoreDuplicates) continue;
        own[k] = was ? { ...was, ...r } : full; keys.push(k); list.push(own[k]); // what is not mentioned stays as it was
      }
    } else {
      list = await this.rows();
      const patch = job[0] === 'update' ? structuredClone(job[1]) : null;
      for (const r of list) { const k = this.key(r); first(k, this.seen.get(k)); own[k] = patch ? { ...r, ...patch } : null; keys.push(k); }
    }
    await save(table, keys);
    return { data: this.back ? structuredClone(list) : null, error: null };
  }
}

/* ---------- the database client cloud.js gets ---------- */
export async function trialClient(sb) {
  real = sb;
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
      if (name === 'take_gift') { await who(); (kept.taken ||= {})[args.g] = { id: args.g }; await save('taken', [args.g]); return { data: null, error: null }; }
      const r = await sb.rpc(name, args);
      if (name === 'my_gifts' && !r.error) { await who(); r.data = r.data.filter((g) => !kept.taken?.[g.id]); }
      if (name === 'taken_slots' && !r.error) for (const b of Object.values(kept.bookings || {})) if (b && b.world === args.w && b.status !== 'declined' && !r.data.includes(b.slot)) r.data.push(b.slot);
      return r;
    },
    storage: sb.storage, // photos go to one's own folder, as always
  };
}
