// The site with a pretend Supabase behind it (test/pg.js: real rules, throwaway data), to try everything without the live one.
//   PGLITE=<folder> bun test/server.js 5190
import { db, as } from './pg.js';
const port = +process.argv[2] || 5190, origin = `http://localhost:${port}`, root = import.meta.dir + '/..';
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/json', png: 'image/png' };
const json = (v, status = 200) => Response.json(v ?? null, { status });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const files = new Map();
const userOf = (req) => { try { return JSON.parse(Buffer.from((req.headers.get('authorization') || '').split('.')[1], 'base64url')).sub || null; } catch { return null; } };
// Confirming the address by mail, as on the real project: on with /test/mail?on=1, the link is /test/confirm?email=…
let mailer = false;
const waiting = new Set(), meta = new Map();
function session(u) {
  const exp = Math.floor(Date.now() / 1000) + 3600, user = { id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, app_metadata: {}, user_metadata: meta.get(u.email) || {}, created_at: new Date().toISOString() };
  return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.id, exp, role: 'authenticated', email: u.email, aud: 'authenticated' })}.c2ln`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: u.id, user };
}
const one = async (sql, p) => (await db.query(sql, p)).rows[0];
async function auth(req, path, q) {
  const body = req.method === 'GET' ? {} : await req.json().catch(() => ({}));
  if (path === 'signup') {
    if (await one('select 1 from auth.users where email = $1', [body.email])) return json({ code: 422, error_code: 'user_already_exists', msg: 'User already registered' }, 422);
    const s = session(await one('insert into auth.users (email, pw) values ($1, $2) returning *', [body.email, body.password]));
    meta.set(body.email, s.user.user_metadata = body.data || {});
    if (!mailer) return json(s);
    waiting.add(body.email);
    return json({ ...s.user, identities: [{ id: '1' }] });
  }
  if (path === 'token') {
    const u = q.get('grant_type') === 'password' ? await one('select * from auth.users where email = $1 and pw = $2', [body.email, body.password]) : await one('select * from auth.users where id = $1', [body.refresh_token]);
    if (u && waiting.has(u.email)) return json({ code: 400, error_code: 'email_not_confirmed', msg: 'Email not confirmed' }, 400);
    return u ? json(session(u)) : json({ code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400);
  }
  if (path === 'user' && req.method === 'PUT') { const u = await one('update auth.users set pw = $1 where id = $2 returning *', [body.password, userOf(req)]); return json(session(u).user); }
  if (path === 'user') { const u = await one('select * from auth.users where id = $1', [userOf(req)]); return u ? json(session(u).user) : json({ msg: 'no' }, 401); }
  return new Response(null, { status: path === 'recover' ? 200 : 204 });
}
const id = (s) => { if (!/^[a-z_]+$/.test(s)) throw Error('bad name ' + s); return `"${s}"`; };
function where(q) {
  const w = [], p = [];
  for (const [k, v] of q) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue;
    if (v.startsWith('eq.')) { p.push(v.slice(3)); w.push(`${id(k)}::text = $${p.length}`); }
    else if (v.startsWith('in.(')) { p.push(v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, ''))); w.push(`${id(k)}::text = any($${p.length})`); }
    else if (v.startsWith('like.')) { p.push(v.slice(5).replaceAll('*', '%')); w.push(`${id(k)}::text like $${p.length}`); }
    else if (/^(gt|neq)\./.test(v)) { p.push(v.replace(/^\w+\./, '')); w.push(v[0] === 'g' ? `${id(k)} > $${p.length}` : `${id(k)}::text <> $${p.length}`); }
    else throw Error('filter ' + v);
  }
  return [w.length ? ' where ' + w.join(' and ') : '', p];
}
const col = (c) => { if (c === '*') return c; const m = c.match(/^([a-zA-Z]+):([a-z_]+)((?:->>?[a-zA-Z]+)+)$/); return m ? `${id(m[2])}${m[3].replace(/(->>?)(\w+)/g, "$1'$2'")} as "${m[1]}"` : id(c); }; // name:data->title
const val = (v) => (v !== null && typeof v === 'object' ? JSON.stringify(v) : v);
async function rest(req, path, q) {
  const u = userOf(req), body = ['POST', 'PATCH'].includes(req.method) ? await req.json().catch(() => ({})) : null, prefer = req.headers.get('prefer') || '';
  let r;
  if (path.startsWith('rpc/')) {
    const f = path.slice(4), names = Object.keys(body);
    r = await as(u, `select ${id(f)}(${names.map((n, i) => `${id(n)} => $${i + 1}`).join(', ')}) v`, Object.values(body));
    if (!r.err) return json(f === 'taken_slots' ? r.rows.map((x) => x.v) : typeof r.rows[0]?.v === 'bigint' ? Number(r.rows[0].v) : r.rows[0]?.v);
  } else {
    const t = 'public.' + id(path), cols = (q.get('select') || '*').split(',').map(col).join(', '), back = prefer.includes('return=representation') ? ` returning ${cols}` : '';
    const [w, p] = where(q);
    if (req.method === 'GET') {
      const o = q.get('order')?.split(',').map((x) => { const [c, d] = x.split('.'); return `${id(c)} ${d === 'desc' ? 'desc' : 'asc'}`; }).join(', ');
      r = await as(u, `select ${cols} from ${t}${w}${o ? ' order by ' + o : ''} limit ${+q.get('limit') || 1000} offset ${+q.get('offset') || 0}`, p);
    } else if (req.method === 'DELETE') r = await as(u, `delete from ${t}${w}${back}`, p);
    else if (req.method === 'PATCH') {
      const set = Object.entries(body).map(([k, v]) => { p.push(val(v)); return `${id(k)} = $${p.length}`; });
      r = await as(u, `update ${t} set ${set.join(', ')}${w}${back}`, p);
    } else {
      const rows = [].concat(body), keys = [...new Set(rows.flatMap(Object.keys))], pv = [];
      const values = rows.map((x) => `(${keys.map((k) => { pv.push(val(x[k])); return '$' + pv.length; }).join(', ')})`).join(', ');
      const conflict = q.get('on_conflict')?.split(',').map(id);
      const on = prefer.includes('merge-duplicates') ? ` on conflict (${conflict}) do update set ${keys.map((k) => `${id(k)} = excluded.${id(k)}`).join(', ')}` : prefer.includes('ignore-duplicates') ? ` on conflict (${conflict}) do nothing` : '';
      r = await as(u, `insert into ${t} (${keys.map(id)}) values ${values}${on}${back}`, pv);
    }
    if (!r.err) return req.method === 'GET' || back ? json(r.rows) : new Response(null, { status: 204 });
  }
  return json({ message: r.err, code: r.code }, 400);
}
async function storage(req, path, q) {
  const u = userOf(req);
  if (path.startsWith('object/sign/media/')) return files.has(path.slice(18)) && q.get('token') ? new Response(files.get(path.slice(18))) : json({ error: 'no' }, 400);
  if (path === 'object/sign/media') {
    const { paths } = await req.json(), r = await as(u, `select name from storage.objects where bucket_id = 'media' and name = any($1)`, [paths], 'storage.object.sign_many'), seen = new Set((r.rows || []).map((x) => x.name));
    return json(paths.map((p) => (seen.has(p) ? { path: p, error: null, signedURL: `/object/sign/media/${p}?token=a.b-${Math.random().toString(36).slice(2)}` } : { path: p, error: 'Either the object does not exist or you do not have access to it', signedURL: null })));
  }
  const name = path.replace('object/media/', ''), type = req.headers.get('content-type') || '';
  let blob = await req.blob();
  if (type.startsWith('multipart')) { // the file part has an empty name, which formData() drops
    const raw = Buffer.from(await blob.arrayBuffer()), from = raw.indexOf('\r\n\r\n', raw.indexOf('filename=')) + 4, sep = Buffer.from('\r\n--' + type.split('boundary=')[1]);
    blob = new Blob([raw.subarray(from, raw.indexOf(sep, from))], { type: 'image/png' });
  }
  const r = await as(u, `insert into storage.objects (bucket_id, name, metadata) values ('media', $1, $2)`, [name, JSON.stringify({ size: blob.size })]);
  if (r.err) return json({ statusCode: '403', error: 'Unauthorized', message: r.err }, 400);
  files.set(name, blob);
  return json({ Key: 'media/' + name, Id: crypto.randomUUID() });
}
// The photo AI (supabase/functions/read-room) with a made-up answer; switched on with /test/ai.
let translate = false, translated = 0, aiPrice = 1000, ai = false, thingFails = false;
const asked = []; // what the made-up AI was asked, for tests: /test/asked
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function functions(req) {
  if (!(await as(userOf(req), 'select public.is_member() v')).rows?.[0]?.v) return json({ error: 'not_member' }, 403);
  const { step, images, items, text, answers, what, texts, to, url, place, scene } = await req.json();
  if (step === 'hello') return json({ ready: ai });
  if (step === 'link') return /163cn/.test(url) ? json({ url: 'https://y.music.163.com/m/playlist?id=10129009940' }) : json({ error: 'bad_request' }, 400);
  if (!ai) return json({ error: 'no_key' }, 501);
  const { rows: [{ v: month }] } = await as('service_role', 'select public.ai_take($1, $2) v', [userOf(req), aiPrice]); // every made-up answer costs the same
  if (!month) return json({ error: 'allowance' }, 429);
  if (step === 'translate') return translated++, json({ texts: texts.map((x) => (to === 'en' ? `EN<${x.length}>` : `中文<${x.length}>`)) });
  if (step === 'brief') {
    await wait(400);
    if (!text?.trim()) return json({ error: 'bad_text' }, 400);
    if (/天气/.test(text)) return json({ brief: { is_room: false, understood: '', name: '', questions: [], description: '' } });
    const ask = !answers && !/书房/.test(text);
    return json({ brief: { is_room: true, understood: '你想要一个能安静待着的地方。', name: '小书房', questions: ask ? [{ ask: '主要用来做什么？', options: ['看书', '工作', '发呆'] }, { ask: '喜欢什么光线？', options: ['明亮', '昏黄'] }, { ask: '一定要有什么？', options: [] }, { ask: '第四个', options: ['不该出现'] }] : [],
      description: ask ? '' : `安静的小房间，米色的墙，木地板。${(answers || []).map((x) => x.answer).join('，')}` } });
  }
  if (step === 'habit') return json({ habits: [...(/桌/.test(text) ? [{ when: 'desk', do: 'table' }] : []), ...(/窗/.test(text) ? [{ when: 'night', do: 'window' }] : [])], cannot: /飞/.test(text) ? ['会飞'] : [] });
  if (step === 'look') {
    if (!['room', 'item', 'pet', 'land', 'person'].includes(what) || (!images?.length && !text?.trim())) return json({ error: 'bad_request' }, 400);
    asked.push({ step, what, photos: images?.length || 0, text }); await wait(400);
    return json({ look: thingFails ? { found: false, name: '', description: '' } : { found: true, name: what === 'room' ? '卧室' : what === 'pet' ? '' : '水杯', description: `${what === 'room' ? '一间明亮的卧室，白墙，木地板，床靠着北墙。' : what === 'pet' ? '一只金色的短毛狗，腿和尾巴尖是白的。' : '一个蓝色的陶瓷水杯，右边有把手，高约 10 厘米。'}${text ? `主人说：${text}` : ''}` } });
  }
  asked.push({ step, what, photos: images?.length || 0, text });
  if (text !== undefined && !text.trim()) return json({ error: 'bad_text' }, 400);
  if (text === undefined && (!images?.length || images.some((i) => !/^[A-Za-z0-9+/]+={0,2}$/.test(i)))) return json({ error: 'bad_image' }, 400);
  await wait(600);
  if (step === 'edit') { // changes made up for what the test asks for
    const none = { w: 0, l: 0, h: 0, wall_color: '', floor_kind: 'same', floor_color: '', around: 'same', sides: { north: 'same', east: 'same', south: 'same', west: 'same' } }, first = (f) => scene.items.find(f), out = { understood: true, say: '改好了。', room: none, openings: [], remove: [], bring_back: [], styles: [], recolor: [], resize: [], place: [], build: [], moves: [] };
    asked.at(-1).scene = scene;
    const floor = first((i) => i.id === scene.about) || first((i) => !i.wall && !i.on && i.colors) || first((i) => !i.wall && !i.on), part = (shape, size, at, color) => ({ shape, size, at, turn: [0, 0, 0], color, finish: 'matte' });
    if (/看不懂/.test(text)) return json({ edit: { ...out, understood: false, say: '你想改哪一件？' } });
    if (/墙/.test(text)) out.room = { ...none, wall_color: '#aaccee', floor_kind: 'tiles', floor_color: '#eeeeee', w: scene.size?.w ? scene.size.w.now + 0.4 : 0 };
    if (/挪/.test(text)) out.place.push({ id: floor.id, x: 1.5, z: 2, y: 0, turn: 90, wall: '', on: '' });
    if (/颜色/.test(text) && floor.colors) out.recolor.push({ id: floor.id, colors: floor.colors.map((from) => ({ from, to: '#2f6b4f' })) });
    if (/样子/.test(text)) out.build.push({ replaces: floor.id, name: '', place: 'floor', w: 1, h: 0.8, d: 0.5, x: 0, z: 0, y: 0, turn: 0, wall: '', on: '', parts: [part('box', [1, 0.8, 0.5], [0, 0.4, 0], '#cc3333')] });
    if (/大/.test(text)) out.resize.push({ id: floor.id, w: floor.size[0] * 1.5, h: floor.size[1], d: floor.size[2] });
    if (/台灯/.test(text)) { const t = first((i) => /桌/.test(i.name)); out.build.push({ replaces: '', name: '台灯', place: 'table', w: 0.2, h: 0.4, d: 0.2, x: t.x + 0.2, z: t.z, y: t.y + t.size[1], turn: 0, wall: '', on: t.id, parts: [part('cone', [0.2, 0.4, 0.2], [0, 0.2, 0], '#ffcc66')] }); }
    if (/画/.test(text)) out.build.push({ replaces: '', name: '画', place: 'wall', w: 0.5, h: 0.4, d: 0.03, x: 1, z: 0, y: 1.4, turn: 0, wall: 'north', on: '', parts: [part('box', [0.5, 0.4, 0.03], [0, 0.2, 0], '#336699')] });
    if (/窗/.test(text)) out.openings.push({ id: '', kind: 'window', wall: 'south', center: 0.8, width: 0.6, sill: 1, height: 0.8, style: 'round', curtain: false, remove: false });
    if (/转/.test(text)) out.moves.push(floor.shapes ? { id: floor.id, parts: [0], how: 'spin', axis: 'y', at: [0, 0, 0], speed: 20, by: 0, phase: 0, tap: false } : { id: floor.id, parts: [], how: 'spin', axis: 'y', at: [0, 0, 0], speed: 20, by: 0, phase: 0, tap: /点/.test(text) });
    if (/木马/.test(text)) { // a new one: the platform turns, the horses go up and down on it
      const at = [[0.3, 0], [0, 0.3], [-0.3, 0], [0, -0.3]], mv = (o) => ({ id: 'new0', axis: 'y', at: [0, 0, 0], speed: 6, by: 0, phase: 0, tap: false, ...o });
      out.build.push({ replaces: '', name: '旋转木马', place: 'floor', w: 0.9, h: 0.9, d: 0.9, x: 2, z: 2.4, y: 0, turn: 0, wall: '', on: '', parts: [part('cylinder', [0.9, 0.06, 0.9], [0, 0.03, 0], '#c94f4f'), part('box', [9, 9, 9], [40, 0, 0], '#000000'), part('cylinder', [0.86, 0.04, 0.86], [0, 0.08, 0], '#f3e3bf'), part('cone', [0.9, 0.2, 0.9], [0, 0.8, 0], '#e8b04b'), ...at.flatMap(([x, z]) => [part('cylinder', [0.02, 0.6, 0.02], [x, 0.4, z], '#d9c27a'), part('box', [0.1, 0.1, 0.18], [x, 0.35, z], '#ffffff')])] });
      out.moves.push(mv({ parts: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11], how: 'spin' }), ...at.map((_, i) => mv({ parts: [5 + i * 2], how: 'slide', by: 0.08, speed: 30, phase: i / 4 })));
    }
    if (/停/.test(text)) out.moves.push({ id: floor.id, parts: [], how: 'still', axis: 'y', at: [0, 0, 0], speed: 0, by: 0, phase: 0, tap: false });
    if (/拿走/.test(text)) out.remove.push(floor.id);
    return json({ edit: out });
  }
  if (step === 'land') {
    const p = (shape, size, at, color) => ({ shape, size, at, turn: [0, 0, 0], color, finish: 'matte' }), q = (o) => ({ name: 'x', side: 'all', on: 'land', count: 1, near: 12, far: 30, up: 0, small: 0.8, big: 1.4, turned: 'any', w: 2, h: 4, d: 2, ...o });
    return json({ land: { found: true, name: '红叶山谷', ground: '#b08a4c', flats: [{ kind: 'ring', color: '#6fb7cc', shiny: true, side: 'all', near: 13, far: 16 }, { kind: 'lake', color: '#5fa8c0', shiny: true, side: 'west', near: 20, far: 36 }], pieces: [
      q({ count: 60, parts: [p('cylinder', [0.3, 1, 0.3], [0, 0.5, 0], '#6b4a38'), p('ball', [2, 2.4, 2], [0, 2.3, 0], '#c8562f'), p('ball', [1.4, 1.6, 1.4], [0.3, 3.1, 0.2], '#e08a3a')] }),
      q({ side: 'back', count: 9, near: 45, far: 60, w: 22, h: 18, d: 22, small: 0.7, big: 1.2, parts: [p('cone', [22, 18, 22], [0, 9, 0], '#8a7a6a'), p('cone', [8.4, 6.6, 8.4], [0, 14.8, 0], '#fbfdff')] }),
      q({ side: 'north', turned: 'middle', near: 20, far: 22, w: 4, h: 4, d: 4, small: 1, big: 1, parts: [p('box', [3.6, 2.4, 3.6], [0, 1.2, 0], '#8a5a3a'), p('cone', [4, 1.8, 4], [0, 3.2, 0], '#5a3a2a'), p('box', [0.8, 1.5, 0.1], [0, 0.75, 1.82], '#f2c55c')] }),
      q({ side: 'west', on: 'flat', count: 2, near: 20, far: 36, w: 2, h: 1.6, d: 1, parts: [p('box', [2, 0.4, 0.9], [0, 0.2, 0], '#f3f0e9'), p('box', [0.9, 1.2, 0.05], [0, 1, 0], '#ffffff')] }),
      q({ on: 'air', count: 6, up: 16, near: 30, far: 50, w: 6, h: 2, d: 3, parts: [p('ball', [4, 2, 3], [-0.6, 1, 0], '#ffffff'), p('ball', [3, 1.6, 2.4], [1.4, 0.9, 0], '#f4f7fa')] }),
      q({ count: 60, near: 7, far: 18, w: 0.3, h: 0.3, d: 0.3, parts: [p('cone', [0.1, 0.3, 0.1], [0, 0.15, 0], '#d9a441')] })] } });
  }
  if (step === 'person') { const part = (of, shape, size, at, color, turn = [0, 0, 0]) => ({ of, shape, size, at, turn, color, finish: 'matte' }); // a red hat with a brim, a beard, a scarf, boots, a bag; asked to change: a blue hat
    const hat = /蓝/.test(text || '') ? '#2f6fd0' : '#c8402f'; return json({ person: { found: !/没有人/.test(text || ''), skin: '#e9b98f', hair: 'none', hair_color: '#2a2426', wear: 'hoodie', top: '#3f6b52', bottom: '#33363d', shoes: '#8a5a3c', glasses: true, parts: [
      part('head', 'ball', [0.42, 0.36, 0.4], [0, 1.0, -0.045], '#2a2426'), part('head', 'cylinder', [0.56, 0.02, 0.56], [0, 1.09, 0], hat), part('head', 'cylinder', [0.38, 0.2, 0.38], [0, 1.19, 0], hat), part('head', 'ball', [0.2, 0.13, 0.1], [0, 0.825, 0.13], '#2a2426'),
      part('body', 'cylinder', [0.26, 0.07, 0.24], [0, 0.755, 0], '#f0c65a'), part('body', 'box', [0.2, 0.18, 0.08], [0.2, 0.42, 0.05], '#a8794f'), ...[-1, 1].map((k) => part('legs', 'cylinder', [0.15, 0.16, 0.16], [k * 0.07, 0.13, 0], '#8a5a3c')), ...[-1, 1].map((k) => part('arms', 'cylinder', [0.12, 0.04, 0.12], [k * 0.17, 0.46, 0], '#f0c65a'))] } }); }
  if (step === 'thing') {
    if (images?.length > 3 || !['item', 'pet'].includes(what)) return json({ error: 'bad_request' }, 400);
    const p = (of, shape, size, at, color) => ({ of, shape, size, at, turn: [0, 0, 0], color, finish: 'matte' });
    if (thingFails) return json({ thing: { found: false, name: '', animal: 'other', place: 'table', w: 0, h: 0, d: 0, parts: [] } });
    return json({ thing: what === 'pet'
      ? { found: true, name: '', animal: 'dog', place: 'floor', w: 0.24, h: 0.5, d: 0.6, parts: [p('body', 'ball', [0.22, 0.2, 0.42], [0, 0.25, -0.02], '#d9a05b'), ...[[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([a, b]) => p('body', 'cylinder', [0.05, 0.18, 0.05], [a * 0.07, 0.09, b * 0.13], '#f3e7d2')),
        p('head', 'ball', [0.18, 0.17, 0.18], [0, 0.4, 0.2], '#d9a05b'), p('head', 'ball', [0.02, 0.02, 0.02], [0.04, 0.42, 0.285], '#222222'), p('head', 'ball', [0.02, 0.02, 0.02], [-0.04, 0.42, 0.285], '#222222'), p('tail', 'cylinder', [0.04, 0.18, 0.04], [0, 0.36, -0.24], '#f3e7d2')] }
      : { found: true, name: '蓝色水杯', animal: 'other', place: 'table', w: 0.12, h: 0.1, d: 0.09, parts: [p('body', 'cylinder', [0.08, 0.1, 0.08], [-0.02, 0.05, 0], '#3f7fc4'), p('body', 'box', [0.015, 0.06, 0.012], [0.05, 0.05, 0], '#3f7fc4'), p('body', 'box', [9, 9, 9], [40, 0, 0], 'red')] } });
  }
  if (step === 'room') return json({ plan: { ...(await Bun.file(import.meta.dir + '/photo-plan.json').json()), ...(place === 'outdoor' ? { place, sides: { north: 'wall', east: 'rail', south: 'rail', west: 'fence' }, around: 'city' } : {}),
    ...(/阁楼/.test(text || '') ? { h: 3.2, lofts: [{ height: 1.9, style: 'white', areas: [{ x0: 0, x1: 2.4, z0: 0, z1: 1.4 }], stairs: { way: 'right', x: 2, z: 1.4 } }], inner_walls: [{ from: [2.8, 0], to: [2.8, 1.5], half: true, openings: [] }], floor_areas: [{ x0: 2, x1: 4.1, z0: 2, z1: 3.6, kind: 'tiles', color: '#c8d3cf' }] } : {}) } });
  if (items.some((i) => i.type === 'plant')) return json({ error: 'api' }, 502); // one group fails: simple shapes stay
  return json({ pieces: items.map((it, index) => ({ index, parts: [
    { shape: 'box', size: [it.w, it.h * 0.6, it.d], at: [0, it.h * 0.3, 0], turn: [0, 0, 0], color: it.color, finish: 'matte' },
    { shape: 'cylinder', size: [it.w * 0.4, it.h * 0.4, it.d * 0.4], at: [0, it.h * 0.8, 0], turn: [0, 0, 0], color: '#d05a3a', finish: 'shiny' },
    { shape: 'box', size: [9, 9, 9], at: [50, 0, 0], turn: [0, 0, 0], color: 'red', finish: '?' }] })) });
}
// Supabase Realtime, as far as js/live.js uses it: private channels with presence and broadcast (protocol 2.0.0), under the real rules.
const may = async (uid, topic, extension) => { const t = topic.replace('realtime:', ''); return !(extension ? (await as(uid, `insert into realtime.messages (topic, extension) values ('x', '${extension}')`, [], t)).err : (await as(uid, 'select live_open(realtime.topic()) v', [], t)).rows?.[0].v !== true); };
const topics = new Map(); // topic → Map(socket → { key, meta })
const tell = (topic, event, payload, but = null) => { for (const ws of topics.get(topic)?.keys() || []) if (ws !== but) ws.send(JSON.stringify([null, null, topic, event, payload])); };
const metas = (l) => ({ metas: [{ phx_ref: l.ref, ...l.meta }] });
function part(ws, topic) { const l = topics.get(topic)?.get(ws); topics.get(topic)?.delete(ws); if (l?.meta) tell(topic, 'presence_diff', { joins: {}, leaves: { [l.key]: metas(l) } }); }
const websocket = {
  close(ws) { for (const t of topics.keys()) part(ws, t); },
  message(ws, raw) { return (ws.line = (ws.line || Promise.resolve()).then(() => heard.message(ws, raw)).catch((e) => console.error('live', e.message))); }, // one after the other
};
const heard = {
  async message(ws, raw) {
    if (typeof raw !== 'string') { // a broadcast: kind 3, five lengths, how the content is written, then the parts
      const b = Buffer.from(raw), at = [1, 2, 3, 4, 5].map((i) => b[i]); let p = 7; const [, , topic, event] = at.map((n) => b.subarray(p, (p += n)).toString());
      if (!topics.get(topic)?.get(ws)?.speaks) return;
      return tell(topic, 'broadcast', { type: 'broadcast', event, payload: JSON.parse(b.subarray(p).toString()) }, ws);
    }
    const [join, ref, topic, event, payload] = JSON.parse(raw), reply = (response = {}) => ws.send(JSON.stringify([join, ref, topic, 'phx_reply', { status: 'ok', response }]));
    if (event === 'phx_join') {
      const uid = userOf(new Request('http://x', { headers: { authorization: 'Bearer ' + (payload.access_token || '') } }));
      if (!payload.config.private || !(await may(uid, topic))) return ws.send(JSON.stringify([join, ref, topic, 'phx_reply', { status: 'error', response: { reason: 'Unauthorized' } }]));
      if (!topics.has(topic)) topics.set(topic, new Map());
      const here = topics.get(topic), all = Object.fromEntries([...here.values()].filter((l) => l.meta).map((l) => [l.key, metas(l)]));
      here.set(ws, { key: payload.config.presence?.key || crypto.randomUUID(), meta: null, speaks: await may(uid, topic, 'broadcast'), shows: await may(uid, topic, 'presence') }); reply({ postgres_changes: [] });
      return ws.send(JSON.stringify([join, null, topic, 'presence_state', all]));
    }
    if (event === 'presence') {
      if (!topics.get(topic)?.get(ws)?.shows) return;
      const l = topics.get(topic).get(ws), leaves = l.meta ? { [l.key]: metas(l) } : {};
      l.meta = payload.event === 'track' ? payload.payload : null; l.ref = Math.random().toString(36).slice(2); reply();
      return tell(topic, 'presence_diff', { joins: l.meta ? { [l.key]: metas(l) } : {}, leaves });
    }
    if (event === 'broadcast' && topics.get(topic)?.get(ws)?.speaks) tell(topic, 'broadcast', payload, ws);
    if (event === 'phx_leave') part(ws, topic);
    reply();
  },
};
Bun.serve({ port, hostname: 'localhost', websocket, async fetch(req, server) {
  const { pathname, searchParams: q } = new URL(req.url);
  if (pathname === '/realtime/v1/websocket' && server.upgrade(req)) return;
  try {
    if (pathname === '/test/invite') return json(await one('select code from invites'));
    if (pathname === '/test/mail') return json((mailer = q.get('on') === '1'));
    if (pathname === '/test/confirm') return json(waiting.delete(q.get('email')));
    if (pathname === '/test/asked') return json(asked);
    if (pathname === '/test/thing') return json((thingFails = q.get('fails') === '1'));
    if (pathname === '/test/translate') return json(q.has('on') ? (translate = q.get('on') === '1') : translated); // without on: how often it was asked
    if (pathname === '/test/price') return json((aiPrice = +q.get('micro')));
    if (pathname === '/test/ai') return json((ai = q.get('on') === '1'));
    if (pathname === '/functions/v1/read-room') return req.method === 'OPTIONS' ? new Response('ok') : await functions(req);
    for (const [at, run] of [['/auth/v1/', auth], ['/rest/v1/', rest], ['/storage/v1/', storage]]) if (pathname.startsWith(at)) return await run(req, decodeURIComponent(pathname.slice(at.length)), q);
  } catch (e) { console.error(req.method, req.url, e.message); return json({ message: e.message }, 500); }
  const file = (pathname.endsWith('/') ? pathname + 'index.html' : pathname).replace(/^\/trial\/v\d+\//, '/'), f = Bun.file(root + file);
  if (!(await f.exists())) return new Response('', { status: 404 });
  const headers = { 'content-type': TYPES[file.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-store' };
  if (file.endsWith('/js/config.js')) return new Response((await f.text()).replace(/url: '[^']*',\s*anonKey: '[^']*'/, `url: '${origin}',\n  anonKey: 'test'`).replace(/AI_TRANSLATE = \w+/, 'AI_TRANSLATE = ' + translate), { headers });
  return new Response(f, { headers: { ...headers, date: new Date().toUTCString() } }); // as the real host: content.js, emptyBin
} });
console.log('ready ' + origin);
