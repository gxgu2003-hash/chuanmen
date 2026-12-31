// The server function (supabase/functions/read-room) against the real database rules, with a pretend AI: is every use of it counted,
// and does it stop at the limit?   PGLITE=<folder> bun test/allowance.js
import { db, as } from './pg.js';
const [A, C] = ['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002'];
for (const [i, u] of [A, C].entries()) await db.query('insert into auth.users (id, email) values ($1, $2)', [u, i + '@x.test']);
const code = (await db.query('select code from invites')).rows[0].code;
await as(A, `select join_village('${code}', 'a')`);
await db.query('insert into ai_caps values ($1, 2000000)', [A]); // the first member is the admin, who has Pro (5 dollars): here the usual 2

let answer, asked = 0, booksWork = true, handler;
class APIError extends Error { constructor(status, m) { super(m); this.status = status; } }
class Anthropic { constructor() { const create = async (q) => { asked++; const r = await answer(q); return r; }; this.messages = { create }; this.beta = { messages: { create } }; } }
Object.assign(Anthropic, { APIError, AuthenticationError: class extends APIError {}, RateLimitError: class extends APIError {} });
const createClient = (_, key, o) => {
  const who = key === 'service' ? 'service_role' : o.global.headers.Authorization.slice(7) || null;
  return {
    rpc: async (f, p = {}) => { if (f === 'ai_take' && !booksWork) return { data: null, error: { message: 'down' } }; const r = await as(who, `select ${f}(${Object.keys(p).map((k, i) => `${k} => $${i + 1}`)}) v`, Object.values(p)); return r.err ? { data: null, error: { message: r.err } } : { data: r.rows[0]?.v ?? null, error: null }; },
    auth: { getUser: async (t) => ({ data: { user: t ? { id: t } : null } }) },
  };
};
globalThis.__stub = { Anthropic, createClient };
globalThis.Deno = { env: { get: (k) => ({ SUPABASE_URL: 'x', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service', ANTHROPIC_API_KEY: 'k' })[k] }, serve: (h) => { handler = h; } };
const src = (await Bun.file(import.meta.dir + '/../supabase/functions/read-room/index.ts').text()).replace(/^import .* from "npm:.*$/gm, '');
new Function('const { Anthropic, createClient } = globalThis.__stub;' + new Bun.Transpiler({ loader: 'ts' }).transformSync(src))();
console.log = ((log) => (...a) => (/^read-room/.test(a[0]) ? 0 : log(...a)))(console.log); console.error = () => {};

let bad = 0, n = 0;
const check = (name, ok, extra) => { n++; if (!ok) { bad++; console.log('FAIL ' + name, JSON.stringify(extra)); } };
const ask = async (body, u = A) => { const r = await handler(new Request('http://x', { method: 'POST', headers: { Authorization: 'Bearer ' + u }, body: JSON.stringify(body) })); return [r.status, await r.json()]; };
const used = async () => Number((await db.query('select sum(used) n from ai_usage')).rows[0].n || 0), set = (v) => db.query('update ai_usage set used = $1', [v]);
const says = (out, usage, stop_reason = 'end_turn') => async () => ({ stop_reason, content: [{ type: 'text', text: JSON.stringify(out) }], usage });
const tr = { step: 'translate', texts: ['你好'], to: 'en' }, img = 'A'.repeat(2000), room = { step: 'room', images: [img] }, thing = { step: 'thing', what: 'item', images: [img] }, item = { name: 'x', type: 'desk', color: '#aabbcc', w: 1, h: 1, d: 1 };
let r;
answer = says({ texts: ['hi'] }, { input_tokens: 1000, output_tokens: 100 }); r = await ask(tr); check('translate counted at the Haiku price', r[0] === 200 && (await used()) === 150, [r, await used()]);
await set(0); const u = { input_tokens: 10000, output_tokens: 5000 }, dear = 140000;
for (const [name, body, out] of [['room', room, {}], ['room from words', { step: 'room', text: 'x' }, {}], ['thing', thing, {}], ['pieces', { step: 'pieces', images: [img], items: [item] }, { pieces: [] }], ['wish', { step: 'brief', text: 'x' }, {}]]) { await set(0); answer = says(out, u); r = await ask(body); check(name + ' counted', r[0] === 200 && (await used()) === dear, [r, await used()]); }
await set(0); answer = says({}, u, 'max_tokens'); await ask(room); check('an answer that failed still cost money', (await used()) === dear);
await set(0); answer = says({}, { ...u, iterations: [{ type: 'message', ...u }, { type: 'fallback_message', ...u }] }); await ask(room); check('both tries counted', (await used()) === dear + 175000, await used());
await set(0); answer = async () => { throw new APIError(529, 'overloaded'); }; await ask(room); check('turned down costs nothing', (await used()) === 0, await used());
answer = async () => { throw new APIError(undefined, 'timeout'); }; await ask(thing); check('cut off halfway: the estimate stays', (await used()) > 0);
await set(1999999); asked = 0; for (const b of [tr, room, thing]) { r = await ask(b); check('used up: ' + b.step, r[0] === 429 && r[1].error === 'allowance', r); } check('and the AI is not asked', asked === 0);
await set(1700000); answer = says({}, u); asked = 0; r = await Promise.all(Array.from({ length: 8 }, () => ask(thing))); check('many at once stop near the limit', r.some((x) => x[0] === 429) && (await used()) <= 2000000 + dear, [r.map((x) => x[0]), await used()]);
await set(0); booksWork = false; asked = 0; r = await ask(tr); check('no books, no spending', r[0] === 502 && asked === 0, r); booksWork = true;
r = await ask(tr, C); check('not a member', r[0] === 403 && asked === 0, r); r = await ask({ step: 'hello' }); check('hello is free', r[1].ready && (await used()) === 0);
// short music links: only the known services are asked, only a music address comes back, no allowance is used
{
  const real = fetch, went = [], hops = { 'https://163cn.tv/a': 'https://y.music.163.com/m/playlist?id=1', 'https://163cn.tv/b': 'http://169.254.169.254/x', 'https://163cn.tv/c': 'https://163cn.tv/c' };
  globalThis.fetch = async (u) => { went.push(String(u)); return new Response(null, { status: 302, headers: hops[String(u)] ? { location: hops[String(u)] } : {} }); };
  await set(0); asked = 0; const link = (url, u) => ask({ step: 'link', url }, u);
  r = await link('https://163cn.tv/a'); check('short link opened', r[1].url === 'https://y.music.163.com/m/playlist?id=1', r);
  for (const x of ['https://163cn.tv/b', 'https://163cn.tv/c', 'https://evil.test/', 'http://localhost/', 'file:///etc', '', null]) { r = await link(x); check('refused: ' + x, r[0] === 400, r); }
  check('nobody else was asked', went.every((x) => x.startsWith('https://163cn.tv/')), went); check('costs nothing', asked === 0 && (await used()) === 0);
  went.length = 0; r = await link('https://163cn.tv/a', C); check('not a member: no', r[0] === 403 && !went.length, r);
  globalThis.fetch = real;
}
console.log(bad ? `${bad} of ${n} failed` : `all ${n} passed`); process.exit(bad ? 1 : 0);
