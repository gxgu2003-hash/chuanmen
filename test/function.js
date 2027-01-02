// The server function from end to end with a made-up Claude: every step answers with what the page expects.   bun test/function.js
const src = (await Bun.file(import.meta.dir + '/../supabase/functions/read-room/index.ts').text()).replace(/^import .*$/gm, '');
let serve, answer, asked, books = [];
class Anthropic { constructor() { const create = async (q) => { asked = q; return { stop_reason: 'end_turn', usage: { input_tokens: 1000, output_tokens: 100 }, content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(answer) }] }; }; this.messages = { create }; this.beta = { messages: { create } }; } }
Object.assign(Anthropic, { APIError: class extends Error {}, AuthenticationError: class extends Error {}, RateLimitError: class extends Error {} });
const createClient = () => ({ rpc: async (f, a) => { books.push([f, a]); return { data: f === 'is_member' ? true : f === 'ai_take' ? '2026-12-01' : null, error: null }; }, auth: { getUser: async () => ({ data: { user: { id: 'u' } } }) } });
const Deno = { env: { get: () => 'x' }, serve: (f) => { serve = f; } };
new Function('Anthropic', 'createClient', 'Deno', new Bun.Transpiler({ loader: 'ts' }).transformSync(src))(Anthropic, createClient, Deno);
let bad = 0, n = 0;
const check = (name, ok, extra) => { n++; if (!ok) { bad++; console.log('FAIL ' + name, JSON.stringify(extra)?.slice(0, 400)); } };
console.log = ((log) => (...a) => (/^read-room/.test(a[0]) ? null : log(...a)))(console.log);
const pic = 'A'.repeat(1200), item = { name: '床', type: 'bed', w: 1, h: 1, d: 1, color: '#aabbcc' };
for (const [name, body, says, key, model] of [
  ['look: photos', { step: 'look', what: 'room', images: [pic], text: '蓝床单' }, { found: true, name: 'a', description: 'b' }, 'look', 'claude-haiku-5-5'], ['look: words', { step: 'look', what: 'pet', text: '一只猫' }, { found: true, name: 'a', description: 'b' }, 'look', 'claude-haiku-5-5'],
  ['brief', { step: 'brief', text: '书房' }, { is_room: true }, 'brief', 'claude-opus-5-6'], ['room: photos and words', { step: 'room', images: [pic], text: 'x' }, { is_room: true }, 'plan', 'claude-opus-5-6'], ['room: words', { step: 'room', text: 'x' }, { is_room: true }, 'plan', 'claude-opus-5-6'],
  ['look: person', { step: 'look', what: 'person', images: [pic] }, { found: true, name: '', description: 'b' }, 'look', 'claude-haiku-5-5'], ['person: words', { step: 'person', text: '红帽子' }, { found: true, parts: [] }, 'person', 'claude-opus-5-6'], ['person: photo and words', { step: 'person', images: [pic], text: 'x' }, { found: true, parts: [] }, 'person', 'claude-opus-5-6'], ['person: changed', { step: 'person', text: '帽子换蓝色', now: { found: true, parts: [] } }, { found: true, parts: [] }, 'person', 'claude-opus-5-6'],
  ['edit', { step: 'edit', text: '沙发换绿色', scene: { items: [] } }, { understood: true }, 'edit', 'claude-opus-5-6'], ['edit: photo', { step: 'edit', text: 'x', images: [pic], scene: { items: [] } }, { understood: true }, 'edit', 'claude-opus-5-6'],
  ['look: land', { step: 'look', what: 'land', text: '秋天的山谷' }, { found: true, name: 'a', description: 'b' }, 'look', 'claude-haiku-5-5'], ['land', { step: 'land', text: '秋天的山谷' }, { found: true, pieces: [] }, 'land', 'claude-opus-5-6'], ['land: photo', { step: 'land', images: [pic], text: 'x' }, { found: true, pieces: [] }, 'land', 'claude-opus-5-6'],
  ['thing', { step: 'thing', what: 'item', images: [pic], text: 'x' }, { found: true }, 'thing', 'claude-opus-5-6'], ['pieces', { step: 'pieces', images: [pic], text: 'x', items: [item] }, { pieces: [1] }, 'pieces', 'claude-opus-5-6'], ['translate', { step: 'translate', texts: ['a'], to: 'zh' }, { texts: ['啊'] }, 'texts', 'claude-haiku-5-5'],
]) {
  answer = says; books = [];
  const r = await serve(new Request('http://x', { method: 'POST', body: JSON.stringify(body) })), v = await r.json();
  check(name, r.status === 200 && Object.keys(v).join() === key && v[key] && JSON.stringify(v[key]) === JSON.stringify(says[key] && key !== 'plan' && Array.isArray(says[key]) ? says[key] : says), v);
  check(name + ': model', asked.model === model, asked.model); check(name + ': paid', books.map((b) => b[0]).join() === 'is_member,ai_take,ai_settle', books);
}
const bare = await serve(new Request('http://x', { method: 'POST', body: '{"step":"edit","text":"x"}' })); check('edit without a scene', bare.status === 400);
const no = await serve(new Request('http://x', { method: 'POST', body: '{"step":"look","what":"room"}' })); check('nothing to look at', no.status === 400);
console.log(bad ? `${bad} of ${n} failed` : `all ${n} passed`); process.exit(bad ? 1 : 0);
