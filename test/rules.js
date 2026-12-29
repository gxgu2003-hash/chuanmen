// Who may do what, checked against the real schema.   PGLITE=<folder> bun test/rules.js
import { db, as } from './pg.js';
const [A, C, D, X] = [1, 2, 3, 4].map((n) => `00000000-0000-4000-8000-00000000000${n}`);
for (const [i, u] of [A, C, D, X].entries()) await db.query('insert into auth.users (id, email) values ($1, $2)', [u, i + '@x.test']);
let bad = 0, n = 0, r;
const check = (name, ok, extra) => { n++; if (!ok) { bad++; console.log('FAIL ' + name, JSON.stringify(extra)); } };
const no = (r) => !!r.err || r.n === 0 || r.rows?.length === 0;
const code = (await db.query('select code from invites')).rows[0].code;

check('wrong code', /bad code/.test((await as(A, `select join_village('WRONG', 'a')`)).err));
const WA = (await as(A, `select join_village('${code.toLowerCase()}', '香') w`)).rows?.[0].w, WC = (await as(C, `select join_village('${code}', '友') w`)).rows?.[0].w;
await as(D, `select join_village('${code}', '丁')`);
check('both joined', WA && WC && WA !== WC);
r = await as(C, `select join_village('${code}', '友') w`); check('joining twice', r.rows?.[0].w === WC, r);
r = await db.query('select name from members where is_admin'); check('first is admin', r.rows.length === 1 && r.rows[0].name === '香', r.rows);
check('stranger cannot join', !!(await as(null, `select join_village('${code}', 'x')`)).err);

for (const [t, cols, vals] of [['posts', '', ''], ['ideas', '', ''], ['site', '', ''], ['things', ', parent', `, 'map'`]]) {
  const ins = (w, id, data = '{}') => `insert into ${t} (world, id, data${cols}) values ('${w}', '${id}', '${data}'${vals}) on conflict (world, id) do update set data = excluded.data`;
  check(t + ' own write', !(await as(A, ins(WA, 'one'))).err); check(t + ' own rewrite', !(await as(A, ins(WA, 'one', '{"a":1}'))).err);
  check(t + ' friend reads', (await as(C, `select * from ${t}`)).rows?.length === 1);
  check(t + ' friend writes', !!(await as(C, ins(WA, 'one'))).err); check(t + ' friend adds', !!(await as(C, ins(WA, 'two'))).err);
  check(t + ' friend deletes', no(await as(C, `delete from ${t}`))); check(t + ' friend updates', no(await as(C, `update ${t} set data = '{}'`)));
  check(t + ' cannot hand over', !!(await as(A, `update ${t} set world = '${WC}'`)).err);
  check(t + ' same id in another house', !(await as(C, ins(WC, 'one'))).err);
}
await as(A, `insert into posts (world, id, data) values ('${WA}', 'd', '{"draft":true}')`); await as(A, `insert into things (world, id, parent, data) values ('${WA}', 'h', 'map', '{"hidden":true}')`);
for (const [t, id] of [['posts', 'd'], ['things', 'h']]) {
  check(t + ' hidden from friends', no(await as(C, `select * from ${t} where id = '${id}'`))); check(t + ' seen by owner', (await as(A, `select * from ${t} where id = '${id}'`)).rows.length === 1);
}

// public and private scenes
await as(A, 'delete from site'); await as(A, 'delete from posts'); await as(A, 'delete from things');
const site = (id, data = {}) => as(A, `insert into site (world, id, data) values ('${WA}', '${id}', $1) on conflict (world, id) do update set data = excluded.data`, [JSON.stringify(data)]);
const sees = async (who, t) => (await as(who, `select id from ${t} where world = '${WA}' order by id`)).rows.map((x) => x.id).join(' ');
for (const id of ['site', 'house', 'room', 'room-open', 'house:s0pen', 'room:s0pen', 'house:sshut', 'room:sshut', 'scenes-private']) await site(id);
for (const [id, object] of [['p-home', 'books'], ['p-garden', 'garden'], ['p-gpiece', 'item-garden-bed-1'], ['p-studio', 'sewing'], ['p-open', 's0pen:books'], ['p-shut', 'sshut:item-ph-1'], ['p-none', null]]) await as(A, `insert into posts (world, id, data) values ('${WA}', '${id}', $1)`, [JSON.stringify({ object })]);
for (const [id, parent] of [['t-1', 'books/2'], ['t-2', 't-1'], ['t-3', 'sshut:books/1'], ['t-4', 't-3'], ['t-5', 't-4'], ['t-6', 's0pen:bins/1'], ['t-7', 'garden']]) await as(A, `insert into things (world, id, parent, data) values ('${WA}', '${id}', '${parent}', '{}')`);
for (const [id, scene] of [['m-home', 'home'], ['m-shut', 'sshut'], ['m-open', 's0pen'], ['m-garden', 'garden'], ['m-idea', 'idea|x']]) await db.query(`insert into notes (id, world, author, text, scene, published) values ($1, $2, $3, 'x', $4, true)`, [id, WA, C, scene]);
r = await sees(C, 'site'); check('no list yet: the house is open, added scenes are not', r === 'house room room-open site', r);
await site('scenes', { garden: false, hidden: ['garden'], list: [{ id: 's0pen', name: '开' }] });
r = await sees(C, 'site'); check('site: open rows only', r === 'house house:s0pen room-open room:s0pen scenes site', r);
r = await sees(C, 'posts'); check('posts: open scenes only', r === 'p-home p-none p-open p-studio', r);
r = await sees(C, 'things'); check('things: open scenes only, however deep', r === 't-1 t-2 t-6', r);
r = await sees(D, 'notes'); check('notes: open scenes only', r === 'm-home m-idea m-open', r); r = await sees(C, 'notes'); check('my own notes stay mine', r.split(' ').length === 5, r);
r = await sees(A, 'site'); check('owner sees all rows', r.split(' ').length === 10, r); r = await sees(A, 'posts') + ' ' + await sees(A, 'things'); check('owner sees all posts and things', r.split(' ').length === 14, r);
await site('scenes', { hidden: ['home'], list: [] });
r = await sees(C, 'site'); check('the house itself private', r === 'room-open scenes site', r); r = await sees(C, 'posts'); check('its posts too', r === 'p-garden p-gpiece p-studio', r);
await site('scenes', { hidden: 'home', list: null }); r = await sees(C, 'site'); check('a broken list hides nothing it should not and breaks nothing', /site/.test(r), r);
await as(A, 'delete from site'); await db.query('delete from notes');

// comments under posts, and what somebody without an account sees with a link (function visit)
await site('scenes', { hidden: ['garden'], list: [{ id: 's0pen', name: '开' }] }); for (const id of ['site', 'house', 'room', 'room-open', 'house:s0pen', 'house:sshut', 'house:old-s0pen', 'scenes-private']) await site(id, { mark: id, pic: `media://${A}/${id.replace(':', '-')}.jpg` });
await as(A, `insert into posts (world, id, data) values ('${WA}', 'p-draft', '{"object":"books","draft":true}')`); await as(A, `insert into things (world, id, parent, data) values ('${WA}', 't-hid', 'map', '{"hidden":true}')`);
const say = (who, id, scene) => as(who, `insert into notes (id, world, text, scene) values ('${id}', '${WA}', 'hi', '${scene}')`);
check('comment', !(await say(C, 'c1', 'post|p-home')).err && !(await say(C, 'c2', 'post|p-garden')).err && !(await say(C, 'c3', 'post|p-draft')).err && !(await say(A, 'c4', 'post|p-home|c1')).err && !(await say(C, 'c5', 'home')).err && !(await say(C, 'c6', 'idea|x')).err);
r = await sees(D, 'notes'); check('comments show at once, only under open posts', r === 'c1 c4', r); r = await sees(A, 'notes'); check('owner sees all comments', r.split(' ').length === 6, r);
check('others cannot delete a comment', no(await as(D, `delete from notes where id = 'c1'`)));
const visit = async (who, w, c = null) => (await as(who, 'select visit($1, $2) v', [w, c])).rows?.[0]?.v, ids = (l) => l.map((x) => x.id).sort().join(' ');
let v = await visit(null, WA);
check('visit: posts', ids(v.posts) === 'p-home p-none p-open p-studio', ids(v.posts)); check('visit: things', ids(v.things) === 't-1 t-2 t-6', ids(v.things));
r = Object.keys(v.site).sort().join(' '); check('visit: site rows', r === 'house house:s0pen room-open scenes site', r); check('visit: comments', ids(v.comments) === 'c1 c4', v.comments);
check('visit: names only', v.name === '香' && v.admin === true && v.comments[0].author === '友' && !JSON.stringify(v).includes(C) && !JSON.stringify(v).includes('@'), v);
check('visit: unknown house', !(await visit(null, D))); check('visit: no link', !(await visit(null, null)));  check('visit: wrong code', !(await visit(null, null, 'NOPE')));
check('visit: invitation leads to the admin', (await visit(null, null, code.toLowerCase()))?.id === WA); check('visit: a link beats the code', (await visit(null, WC, code))?.id === WC);
const pic = (who, id, op) => as(who, `select name from storage.objects where name = '${A}/${id}.jpg'`, [], op), SIGN = 'storage.object.sign_many';
for (const id of ['house', 'house-sshut', 'house-old-s0pen', 'unused']) await db.query(`insert into storage.objects (bucket_id, name) values ('media', $1)`, [`${A}/${id}.jpg`]);
check('visit: open picture', (await pic(null, 'house', SIGN)).rows?.length === 1); for (const id of ['house-sshut', 'house-old-s0pen', 'unused']) check('visit: closed picture ' + id, no(await pic(null, id, SIGN)));
check('visit: no list of pictures', no(await pic(null, 'house', 'storage.object.list')) && no(await pic(null, 'house')));
check('visit: writes nothing', !!(await as(null, `insert into notes (id, world, text) values ('g', '${WA}', 'hi')`)).err && !!(await as(null, `select bump_counter('${WA}', 'waves')`)).err);
await site('scenes', { hidden: ['home', 'garden', 'studio', 'office'], list: [] }); v = await visit(null, WA); check('visit: everything private', !v.posts.length && !v.ideas.length && !v.things.length && !v.comments.length && Object.keys(v.site).sort().join(' ') === 'room-open scenes site', v);
await as(A, 'delete from site'); await db.query('delete from notes'); await db.query('delete from storage.objects');

// messages: whoever leaves something is heard, and hears back
const inbox = async (who) => (await as(who, 'select inbox() v')).rows?.[0]?.v || [], tell = (l) => l.map((m) => `${m.kind}:${m.id}${m.answered ? '+' : ''}`).sort().join(' ');
const leave = async (who, id, scene, w = WA) => { await db.query('select pg_sleep(0.002)'); return as(who, `insert into notes (id, world, text, scene) values ('${id}', '${w}', 'hi', '${scene}')`); };
await as(A, `insert into ideas (world, id, data) values ('${WA}', 'i1', '{"text":"一个想法"}')`);
await leave(C, 'w1', 'home'); await leave(C, 'c1', 'post|p-home'); await leave(D, 'c2', 'post|p-home'); await leave(C, 'r1', 'idea|i1'); await leave(C, 'cx', 'post|gone');
let box = await inbox(A); check('owner hears of everything', tell(box) === 'idea:r1 post:c1 post:c2 post:cx wall:w1', tell(box));
check('with what it is about', box.find((m) => m.id === 'r1').about === '一个想法' && box.find((m) => m.id === 'c1').object === 'books' && box.find((m) => m.id === 'cx').gone && !box.find((m) => m.id === 'c1').gone && box[0].who === '友' && box[0].here, box);
check('nothing for them yet', !(await inbox(C)).length && !(await inbox(D)).length);
await leave(A, 'a1', 'note|w1'); await leave(A, 'a2', 'post|p-home|c1'); await leave(A, 'a3', 'idea|i1|r1'); await as(A, `update notes set published = true where id in ('r1', 'a3')`);
r = tell(await inbox(A)); check('owner sees what is answered', r === 'idea:r1+ post:c1+ post:c2 post:cx wall:w1+', r);
r = tell(await inbox(C)); check('the friend hears each answer', r === 'idea:a3 note:a1 post:a2', r); box = await inbox(C); check('from whom and where', box.every((m) => m.who === '香' && m.house === '香' && !m.here), box);
await leave(D, 'c3', 'post|p-home|c1'); r = tell(await inbox(C)); check('also from other friends in the same thread', r === 'idea:a3 note:a1 post:a2 post:c3', r); r = tell(await inbox(D)); check('and the third one only what concerns them', r === 'post:a2', r);
check('answer to a private note stays private', !(await as(D, `select id from notes where id = 'a1'`)).rows.length && (await as(C, `select id from notes where id = 'a1'`)).rows.length === 1); await leave(C, 'w2', 'note|w1'); r = tell(await inbox(A)); check('and the friend can go on', /note:w2/.test(r), r);
check('visit: no notes, no answers to them', !JSON.stringify(await visit(null, WA)).includes('"a1"')); check('no account, no messages', !!(await as(null, 'select inbox()')).err && !(await inbox(X)).length);
await site('inbox', { seen: 'x' }); check('when I looked is private', !/inbox/.test(await sees(C, 'site')));
await as(A, 'delete from site'); await db.query('delete from notes'); await as(A, `delete from ideas where id = 'i1'`);

check('cannot become admin', !!(await as(C, `update members set is_admin = true`)).err);
check('rename self', (await as(C, `update members set name = '小友' where user_id = '${C}'`)).n === 1); check('not others', no(await as(C, `update members set name = 'x' where user_id = '${A}'`)));
check('invite hidden', no(await as(C, 'select * from invites'))); check('friend cannot invite', !!(await as(C, 'select new_invite()')).err);
check('cannot make a second house', !!(await as(C, `insert into worlds (owner) values ('${C}')`)).err); check('cannot take a house', no(await as(C, `update worlds set owner = '${C}'`)));

check('leave a note', !(await as(C, `insert into notes (id, world, text) values ('n1', '${WA}', 'hi')`)).err);
check('no fake author', !!(await as(C, `insert into notes (id, world, text, author) values ('n2', '${WA}', 'hi', '${A}')`)).err);
check('no self publishing', !!(await as(C, `insert into notes (id, world, text, published) values ('n2', '${WA}', 'hi', true)`)).err);
check('author sees it', (await as(C, 'select * from notes')).rows.length === 1); check('others do not', no(await as(D, 'select * from notes'))); check('owner does', (await as(A, 'select * from notes')).rows.length === 1);
check('author cannot publish', no(await as(C, `update notes set published = true`))); check('owner cannot rewrite', !!(await as(A, `update notes set text = 'x'`)).err);
check('owner publishes', (await as(A, `update notes set published = true`)).n === 1); check('now others see it', (await as(D, 'select * from notes')).rows.length === 1);
check('others cannot delete', no(await as(D, 'delete from notes'))); check('author deletes own', (await as(C, 'delete from notes')).n === 1);

await as(A, `insert into availability values ('${WA}', '2027-01-02T10')`);
const book = (id, slot = '2027-01-02T10') => `insert into bookings (id, world, slot, name, contact) values ('${id}', '${WA}', '${slot}', 'n', 'c')`;
check('closed hour', !!(await as(C, book('b0', '2027-01-02T11'))).err); check('book', !(await as(C, book('b1'))).err); check('taken hour', !!(await as(D, book('b2'))).err);
check('others do not see who', no(await as(D, 'select * from bookings'))); check('but see taken', (await as(D, `select taken_slots('${WA}')`)).rows.length === 1);
check('guest cannot accept', no(await as(C, `update bookings set status = 'accepted'`))); r = tell(await inbox(A)); check('booking arrives', r === 'booking:b1', r); check('no answer yet', !(await inbox(C)).length); check('owner declines', (await as(A, `update bookings set status = 'declined', answer = '改天', answered_at = now()`)).n === 1); box = await inbox(C); check('the answer arrives', box.length === 1 && box[0].text === '改天' && box[0].status === 'declined', box); check('free again', !(await as(D, book('b3'))).err);
check('water', Number((await as(C, `select bump_counter('${WA}', 'water') v`)).rows?.[0].v) === 1); check('other key', !!(await as(C, `select bump_counter('${WA}', 'x')`)).err); check('counter not writable', !!(await as(C, `update counters set value = 99`)).err);

const put = (who, folder, size = 1) => as(who, `insert into storage.objects (bucket_id, name, metadata) values ('media', '${folder}/f', '{"size":${size}}')`);
check('own photo', !(await put(C, C, 200e6)).err); check('full', !!(await put(C, C)).err); check('not into my folder', !!(await put(C, A)).err); check('friend sees photo', (await as(A, 'select * from storage.objects')).rows.length === 1); check('friend cannot delete it', no(await as(A, 'delete from storage.objects')));

for (const t of ['members', 'worlds', 'invites', 'posts', 'ideas', 'site', 'things', 'notes', 'availability', 'bookings', 'counters', 'storage.objects']) {
  check('no code, no ' + t, no(await as(X, `select * from ${t}`))); check('stranger, no ' + t, no(await as(null, `select * from ${t}`)));
}
check('no code: taken', no(await as(X, `select taken_slots('${WA}')`))); check('no code: water', !!(await as(X, `select bump_counter('${WA}', 'water')`)).err);
check('no code: note', !!(await as(X, `insert into notes (id, world, text) values ('x', '${WA}', 'hi')`)).err); check('no code: photo', !!(await put(X, X)).err);
// AI allowance: only the server function takes from it, and never past the limit
const S = 'service_role', left = async (u) => (await as(u, 'select ai_left() v')).rows?.[0].v, take = async (u, n) => (await as(S, 'select ai_take($1, $2) v', [u, n])).rows?.[0].v;
r = await left(C); check('full allowance', r.cap === 2000000 && r.used === 0, r);
const m1 = await take(C, 1500000); check('take', !!m1); check('not past the limit', !(await take(C, 600000))); check('the rest fits', !!(await take(C, 500000))); check('then nothing', !(await take(C, 1)));
check('everybody has their own', !!(await take(D, 100)) && (await left(D)).used === 100);
await as(S, 'select ai_settle($1, $2, $3)', [C, m1, -1900000]); r = await left(C); check('settled', r.used === 100000, r);
await as(S, 'select ai_settle($1, $2, $3)', [C, m1, -9e6]); check('never below zero', (await left(C)).used === 0);
await db.query(`insert into ai_usage values ($1, '2020-01-01', 2000000)`, [C]); check('a new month is full again', (await left(C)).used === 0);
check('no negative take', !!(await as(S, 'select ai_take($1, -5)', [C])).err);
for (const u of [A, C, X, null]) check('members cannot touch the books', !!(await as(u, `select ai_take('${C}', 1)`)).err && !!(await as(u, `select ai_settle('${C}', '${new Date().toISOString().slice(0, 10)}', -1)`)).err && !!(await as(u, 'select * from ai_usage')).err && !!(await as(u, `update ai_usage set used = 0`)).err);
check('no code: no allowance', !(await left(X)));
const next = (await as(A, 'select new_invite() c')).rows?.[0].c; check('new code', next && next !== code); check('old code dead', !!(await as(X, `select join_village('${code}', 'x')`)).err);
console.log(bad ? `${bad} of ${n} failed` : `all ${n} passed`); process.exit(bad ? 1 : 0);
