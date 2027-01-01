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
for (const id of ['site', 'house', 'room', 'room-open', 'house:s0pen', 'room:s0pen', 'house:sshut', 'room:sshut', 'room:bin-post-x', 'scenes-private']) await site(id);
for (const [id, object] of [['p-home', 'books'], ['p-garden', 'garden'], ['p-gpiece', 'item-garden-bed-1'], ['p-studio', 'sewing'], ['p-open', 's0pen:books'], ['p-shut', 'sshut:item-ph-1'], ['p-none', null]]) await as(A, `insert into posts (world, id, data) values ('${WA}', '${id}', $1)`, [JSON.stringify({ object })]);
for (const [id, parent] of [['t-1', 'books/2'], ['t-2', 't-1'], ['t-3', 'sshut:books/1'], ['t-4', 't-3'], ['t-5', 't-4'], ['t-6', 's0pen:bins/1'], ['t-7', 'garden']]) await as(A, `insert into things (world, id, parent, data) values ('${WA}', '${id}', '${parent}', '{}')`);
for (const [id, scene] of [['m-home', 'home'], ['m-shut', 'sshut'], ['m-open', 's0pen'], ['m-garden', 'garden'], ['m-idea', 'idea|x']]) await db.query(`insert into notes (id, world, author, text, scene, published) values ($1, $2, $3, 'x', $4, true)`, [id, WA, C, scene]);
r = await sees(C, 'site'); check('no list yet: the house is open, added scenes are not', r === 'house room room-open site', r);
await site('scenes', { garden: false, hidden: ['garden'], list: [{ id: 's0pen', name: '开' }] });
r = await sees(C, 'site'); check('site: open rows only', r === 'house house:s0pen room-open room:s0pen scenes site', r);
r = await sees(C, 'posts'); check('posts: open scenes only', r === 'p-home p-none p-open p-studio', r);
r = await sees(C, 'things'); check('things: open scenes only, however deep', r === 't-1 t-2 t-6', r);
r = await sees(D, 'notes'); check('notes: open scenes only', r === 'm-home m-idea m-open', r); r = await sees(C, 'notes'); check('my own notes stay mine', r.split(' ').length === 5, r);
r = await sees(A, 'site'); check('owner sees all rows', r.split(' ').length === 11, r); r = await sees(A, 'posts') + ' ' + await sees(A, 'things'); check('owner sees all posts and things', r.split(' ').length === 14, r);
await site('scenes', { hidden: ['home'], list: [] });
r = await sees(C, 'site'); check('the house itself private', r === 'room-open scenes site', r); r = await sees(C, 'posts'); check('its posts too', r === 'p-garden p-gpiece p-studio', r);
await site('scenes', { hidden: 'home', list: null }); r = await sees(C, 'site'); check('a broken list hides nothing it should not and breaks nothing', /site/.test(r), r);
// three circles: everybody, friends, only me
{
  const L = (...ids) => ids.map((id) => ({ id, name: id })), was = (await db.query('select user_id, invited_by from members')).rows;
  await db.query('update members set invited_by = null'); await db.query('update members set invited_by = $1 where user_id = $2', [A, C]); // C is a friend: A brought them; D is not
  for (const id of ['room:for-friends', 'room:my-friends', 'house:sfrnd', 'room:sfrnd']) await site(id);
  await as(A, `insert into posts (world, id, data) values ('${WA}', 'p-friend', '{"object":"sfrnd:books"}')`);
  await site('scenes', { hidden: ['garden'], list: L('s0pen'), shut: ['books', 'calendar', 's0pen:bins'] });
  r = await sees(C, 'site'); check('friends: nothing for them yet, so what everybody sees', !/sfrnd|sshut/.test(r) && !/(^| )room( |$)/.test(r), r);
  await site('room:for-friends', { scenes: { hidden: [], list: L('s0pen', 'sfrnd'), shut: ['s0pen:bins'] }, room: {} });
  r = await sees(C, 'site'); check('friends see their scenes', /house:sfrnd/.test(r) && /room:for-friends/.test(r) && !/sshut|my-friends|private|bin-/.test(r), r);
  r = await sees(D, 'site'); check('others see nothing of them, not even that there are any', !/frnd|friends|sshut/.test(r), r);
  r = await sees(C, 'posts'); check('friends: posts', r === 'p-friend p-garden p-gpiece p-home p-none p-open p-studio', r); r = await sees(D, 'posts'); check('others: posts, without the shut bookcase', r === 'p-none p-open p-studio', r);
  r = await sees(C, 'things'); check('friends: things', r === 't-1 t-2 t-7', r); r = await sees(D, 'things'); check('others: things', r === '', r);
  r = await sees(D, 'notes'); check('others: notes on the wall', !/garden/.test(r), r); r = await sees(A, 'posts'); check('the owner sees everything', /p-shut/.test(r) && /p-friend/.test(r), r);
  await as(A, `insert into availability (world, slot) values ('${WA}', '2030-01-01T10')`);
  const book = (who, id) => as(who, `insert into bookings (id, world, slot, name, contact) values ('${id}', '${WA}', '2030-01-01T10', 'x', 'y')`), hours = async (who) => (await as(who, `select slot from availability where world = '${WA}'`)).rows.length;
  check('the calendar is for friends', await hours(C) === 1 && await hours(D) === 0 && await hours(A) === 1); check('others cannot book', !!(await book(D, 'bk-d')).err); check('friends can', !(await book(C, 'bk-c')).err);
  check('others do not see what is taken', !(await as(D, `select * from taken_slots('${WA}')`)).rows.length && (await as(C, `select * from taken_slots('${WA}')`)).rows.length === 1);
  let g = (await as(null, 'select visit($1, null) v', [WA])).rows[0].v; check('without an account: like others', !g.avail.length && !g.taken.length && !JSON.stringify(g).includes('frnd') && !g.posts.some((p) => p.id === 'p-home'), g);
  const live = async (who, t) => (await as(who, 'select live_open($1) v', [`place:${WA}:${t}`])).rows?.[0]?.v; check('who is there: friends only', await live(C, 'sfrnd') === true && await live(D, 'sfrnd') === false && await live(null, 'sfrnd') === false && await live(A, 'sfrnd') === true);
  await site('room:my-friends', { yes: [D], no: [C] }); r = [await sees(C, 'site'), await sees(D, 'site')]; check('the owner chooses who is a friend', !/frnd/.test(r[0]) && /house:sfrnd/.test(r[1]), r);
  check('nobody makes themselves a friend', !!(await as(C, `insert into site (world, id, data) values ('${WA}', 'room:my-friends', '{"yes":["${C}"]}') on conflict (world, id) do update set data = excluded.data`)).err);
  await site('room:my-friends', { yes: 'x', no: 5 }); check('a broken list breaks nothing', /house:sfrnd/.test(await sees(C, 'site')));
  await site('room:for-friends', {}); r = await sees(C, 'site'); check('nothing for friends any more', !/house:sfrnd/.test(r), r);
  await db.query('delete from bookings'); await db.query('delete from availability'); await as(A, `delete from posts where id = 'p-friend'`); for (const m of was) await db.query('update members set invited_by = $2 where user_id = $1', [m.user_id, m.invited_by]);
}
await as(A, 'delete from site'); await db.query('delete from notes');

// comments under posts, and what somebody without an account sees with a link (function visit)
await site('scenes', { hidden: ['garden'], list: [{ id: 's0pen', name: '开' }] }); for (const id of ['site', 'house', 'room', 'room-open', 'house:s0pen', 'house:sshut', 'house:old-s0pen', 'room:bin-post-x', 'scenes-private']) await site(id, { mark: id, pic: `media://${A}/${id.replace(':', '-')}.jpg` });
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
// waves carry a name, feedback goes to the admin, visits are only counted
await as(C, `select bump_counter('${WA}', 'waves')`); await as(C, `select bump_counter('${WA}', 'waves')`); await as(A, `select bump_counter('${WA}', 'waves')`);
r = (await inbox(A)).filter((m) => m.kind === 'wave'); check('a wave with a name, once a day, not my own', r.length === 1 && r[0].who === '小友' && r[0].here && r[0].world === WA, r); check('waves: only for that house', no(await as(D, 'select * from waves')) && !(await inbox(D)).some((m) => m.kind === 'wave'));
check('no fake wave', !!(await as(C, `insert into waves (world, person, day) values ('${WA}', '${D}', '2026-01-01')`)).err);
const fb = (who, text, more = '') => as(who, `insert into feedback (kind, text${more ? ', author' : ''}) values ('idea', '${text}'${more})`);
check('feedback', !(await fb(C, '加一个天窗')).err); check('feedback: no fake author', !!(await fb(C, 'x', `, '${D}'`)).err); check('feedback: not a member', !!(await fb(X, 'x')).err && !!(await fb(null, 'x')).err); check('feedback: not empty', !!(await fb(C, '  ')).err);
check('feedback: others do not see it', no(await as(D, 'select * from feedback'))); check('feedback: the writer does', (await as(C, 'select * from feedback')).rows.length === 1); check('feedback: only the admin answers', no(await as(C, `update feedback set answer = 'x'`)) && no(await as(D, `update feedback set status = 'done'`))); check('feedback: nobody changes the words', !!(await as(A, `update feedback set text = 'x'`)).err);
r = (await inbox(A)).find((m) => m.kind === 'feedback'); check('feedback reaches the admin', r?.here && r.text === '加一个天窗' && !r.answered, r); check('feedback: not other owners', !(await inbox(D)).some((m) => m.kind === 'feedback') && !(await inbox(C)).some((m) => m.kind === 'feedback'));
check('feedback: answered', (await as(A, `update feedback set status = 'planned', answer = '好主意', answered_at = now()`)).n === 1); r = (await inbox(C)).find((m) => m.kind === 'feedback'); check('feedback: the answer comes back', r && !r.here && r.text === '好主意' && r.about === '加一个天窗' && r.status === 'planned', r);
for (const w of [WA, WA, WC]) await as(C, `select came('${w}')`); check('came: nowhere', !(await as(C, `select came('${D}')`)).err); await as(X, `select came('${WA}')`); check('came: no account', !!(await as(null, `select came('${WA}')`)).err);
for (const u of [A, C, X, null]) check('visits are nobody\'s table', !!(await as(u, 'select * from visits')).err && !!(await as(u, 'select * from settings')).err);
await as(C, `insert into wants (what) values ('subscribe')`); check('wants: only mine', no(await as(A, 'select * from wants')) && !!(await as(C, `insert into wants (what, person) values ('hire', '${D}')`)).err);
for (const u of [C, D, X, null]) check('numbers: admin only', !!(await as(u, 'select numbers()')).err);
await db.query(`insert into visits (world, person, day) select $1, $2, (now() at time zone 'utc')::date + d from unnest(array[7, 25]) d`, [WA, D]);
r = (await as(A, 'select numbers() v')).rows?.[0].v; const line = (n) => r?.people.find((p) => p.name === n);
check('numbers: visits', line('小友')?.houses === 1 && line('小友').visits === 1 && line('小友').days === 1 && line('小友').subscribe && !line('小友').back1, line('小友')); check('numbers: came back', line('丁')?.back1 && line('丁').back4 && !line('丁').subscribe, line('丁'));
check('numbers: the rest', r.people.length === 3 && r.people[0].admin && r.people[0].brought === 2 && r.people[0].guests === 3 && r.days.length === 28 && r.days[0].joined === 3 && r.days[0].visits === 1, r); check('numbers: no words, no mail', !JSON.stringify(r).includes('天窗') && !JSON.stringify(r).includes('@'));
// which buttons are used
const tap = (who, list) => as(who, 'select tapped($1)', [JSON.stringify(list)]);
await tap(C, [{ area: '主人栏', name: '预约', taps: 0 }, { area: '主人栏', name: '发布台', taps: 3 }]); await tap(C, [{ area: '主人栏', name: '发布台', taps: 2 }]); await tap(D, [{ area: '主人栏', name: '预约', taps: 0 }]); await tap(A, [{ area: '主人栏', name: '预约', taps: 9 }]); await tap(X, [{ area: '主人栏', name: '预约', taps: 9 }]);
await tap(C, [{ area: 'x'.repeat(21), name: 'y', taps: 1 }, { area: 'x', name: 'z'.repeat(61), taps: 1 }]); await tap(C, { area: 'x' }); check('taps: no account', !!(await tap(null, [])).err);
for (const u of [A, C, X, null]) check('taps are nobody\'s table', !!(await as(u, 'select * from taps')).err); for (const u of [C, D, X, null]) check('taps: admin only', !!(await as(u, 'select taps_report()')).err);
await db.query(`insert into taps (person, day, area, name, taps) select $1, (now() at time zone 'utc')::date - d, '主人栏', '发布台', 1 from unnest(array[8, 200]) d`, [C]);
r = (await as(A, 'select taps_report() v')).rows?.[0].v; { const f = (l, n) => l.find((b) => b.name === n), b = f(r.month, '发布台'), y = f(r.month, '预约');
  check('taps: counts', b.saw === 1 && b.used === 1 && b.again === 1 && b.taps === 6 && y.saw === 2 && y.used === 0 && r.month.length === 2, r); check('taps: weeks', f(r.week, '发布台').taps === 5 && f(r.before, '发布台').taps === 1 && r.people_week === 2 && r.people_month === 2, r); check('taps: no names', !JSON.stringify(r).includes(C) && !JSON.stringify(r).includes('小友')); }
check('taps: old ones go', (await db.query('select count(*)::int n from taps where day < current_date - 183')).rows[0].n === 0);
check('water', Number((await as(C, `select bump_counter('${WA}', 'water') v`)).rows?.[0].v) === 1); check('other key', !!(await as(C, `select bump_counter('${WA}', 'x')`)).err); check('counter not writable', !!(await as(C, `update counters set value = 99`)).err);

const put = (who, folder, size = 1) => as(who, `insert into storage.objects (bucket_id, name, metadata) values ('media', '${folder}/f', '{"size":${size}}')`);
check('own photo', !(await put(C, C, 200e6)).err); check('full', !!(await put(C, C)).err); check('not into my folder', !!(await put(C, A)).err); check('friend sees photo', (await as(A, 'select * from storage.objects')).rows.length === 1); check('friend cannot delete it', no(await as(A, 'delete from storage.objects')));

for (const t of ['members', 'worlds', 'invites', 'posts', 'ideas', 'site', 'things', 'notes', 'availability', 'bookings', 'counters', 'waves', 'feedback', 'wants', 'storage.objects']) {
  check('no code, no ' + t, no(await as(X, `select * from ${t}`))); check('stranger, no ' + t, no(await as(null, `select * from ${t}`)));
}
check('no code: taken', no(await as(X, `select taken_slots('${WA}')`))); check('no code: water', !!(await as(X, `select bump_counter('${WA}', 'water')`)).err);
check('no code: note', !!(await as(X, `insert into notes (id, world, text) values ('x', '${WA}', 'hi')`)).err); check('no code: photo', !!(await put(X, X)).err);
// AI allowance: only the server function takes from it, and never past the limit
const S = 'service_role', left = async (u) => (await as(u, 'select ai_left() v')).rows?.[0].v, take = async (u, n) => (await as(S, 'select ai_take($1, $2) v', [u, n])).rows?.[0].v;
r = await left(C); check('full allowance', r.cap === 1000000 && r.used === 0, r);
const m1 = await take(C, 700000); check('take', !!m1); check('not past the limit', !(await take(C, 400000))); check('the rest fits', !!(await take(C, 300000))); check('then nothing', !(await take(C, 1)));
check('everybody has their own', !!(await take(D, 100)) && (await left(D)).used === 100);
await as(S, 'select ai_settle($1, $2, $3)', [C, m1, -900000]); r = await left(C); check('settled', r.used === 100000, r);
await as(S, 'select ai_settle($1, $2, $3)', [C, m1, -9e6]); check('never below zero', (await left(C)).used === 0);
await db.query(`insert into ai_usage values ($1, '2020-01-01', 2000000)`, [C]); check('a new month is full again', (await left(C)).used === 0);
check('no negative take', !!(await as(S, 'select ai_take($1, -5)', [C])).err);
for (const u of [A, C, X, null]) check('members cannot touch the books', !!(await as(u, `select ai_take('${C}', 1)`)).err && !!(await as(u, `select ai_settle('${C}', '${new Date().toISOString().slice(0, 10)}', -1)`)).err && !!(await as(u, 'select * from ai_usage')).err && !!(await as(u, `update ai_usage set used = 0`)).err);
check('no code: no allowance', !(await left(X)));
for (const u of [C, D, X, null]) check('limits: admin only', !!(await as(u, `select set_ai_cap('${C}', 50)`)).err && !!(await as(u, `select ai_cap_of('${C}')`)).err && !!(await as(u, 'select * from ai_caps')).err && !!(await as(u, `insert into ai_caps values ('${C}', 9)`)).err);
check('limits: more for one', (await as(A, `select set_ai_cap('${C}', 5) v`)).rows?.[0].v === 5000000 && (await left(C)).cap === 5000000 && (await left(D)).cap === 1000000); check('limits: they can use it', !!(await take(C, 4900000)) && !(await take(C, 200000)));
r = (await as(A, 'select numbers() v')).rows[0].v.people.find((p) => p.id === C); check('limits: the admin sees it', r.cap === 5000000 && r.ai_now === 4900000, r);
await as(A, `select set_ai_cap('${C}', 0.5)`); check('limits: less stops at once', !(await take(C, 1)) && (await left(C)).cap === 500000); await as(A, `select set_ai_cap('${C}', null)`); check('limits: the usual one again', (await left(C)).cap === 1000000);
await as(A, `select set_ai_cap('${C}', 1e9)`); check('limits: never above 100', (await left(C)).cap === 100000000); await as(A, `select set_ai_cap('${C}', null)`); await db.query('delete from ai_usage where member = $1 and used > 4000000', [C]);
const next = (await as(A, 'select new_invite() c')).rows?.[0].c; check('new code', next && next !== code); check('old code dead', !!(await as(X, `select join_village('${code}', 'x')`)).err);
// members bring friends only when the admin allows it
const mine = async (u) => (await as(u, 'select my_invite() v')).rows?.[0].v, E = '00000000-0000-4000-8000-000000000005'; await db.query(`insert into auth.users (id, email) values ($1, '5@x.test')`, [E]);
check('at first only the admin', !(await mine(C)) && (await mine(A))?.code === next && !(await mine(X))); check('only the admin allows it', !!(await as(C, 'select set_member_invites(3)')).err && !!(await as(null, 'select set_member_invites(3)')).err);
await as(A, 'select set_member_invites(1)'); r = await mine(C); check('a code of their own', r?.uses_left === 1 && r.code !== next && (await mine(C)).code === r.code, r); check('others do not see it', no(await as(D, 'select * from invites')));
check('it leads to their house', (await visit(null, null, r.code))?.id === WC); check('a friend joins', !(await as(X, `select join_village('${r.code}', '新')`)).err && (await db.query('select invited_by from members where user_id = $1', [X])).rows[0].invited_by === C);
check('used up', (await mine(C)).uses_left === 0 && !!(await as(E, `select join_village('${r.code}', 'x')`)).err); const last = (await as(A, 'select new_invite() c')).rows[0].c; check('the admin\'s new code leaves theirs', (await mine(C)).code === r.code && (await mine(A)).code === last);
await as(A, 'select set_member_invites(2)'); r = await mine(C); check('one more', r.uses_left === 1, r); await as(A, 'select set_member_invites(0)'); check('switched off: dead', !(await mine(C)) && !!(await as(E, `select join_village('${r.code}', 'x')`)).err);
// features: the admin publishes one thing at a time, everybody may ask which
{ const on = async (u) => (await as(u, 'select features() v')).rows?.[0].v, set = (u, f, v) => as(u, 'select set_feature($1, $2) v', [f, v]);
  check('features: none at first', JSON.stringify([await on(null), await on(C)]) === '[[],[]]'); check('features: only the admin', !!(await set(C, 'map', true)).err && !!(await set(null, 'map', true)).err && !(await on(A)).length);
  r = await set(A, 'map', true); check('features: published', r.rows?.[0].v.join() === 'map' && (await on(null)).join() === 'map', r); await set(A, 'design', true); check('features: two', (await on(C)).join() === 'design,map');
  await set(A, 'map', false); check('features: taken back', (await on(null)).join() === 'design'); check('features: only a plain name', !!(await set(A, 'member_invites', true)).err && !!(await set(A, "x'; drop", true)).err); check('features: the table stays shut', no(await as(C, 'select * from settings')));
  await set(A, 'design', false); }
// presents: only through the functions, only the owner of the house gets them
{ const give = (u, w = WA, d = { name: '杯子' }, c = '给你') => as(u, 'select give($1, $2, $3)', [w, d, c]), mine = async (u) => (await as(u, 'select my_gifts() v')).rows?.[0].v, bad = (r) => !!r.err;
  check('gift: guests cannot give', bad(await give(null))); check('gift: not to myself', bad(await give(A)));
  check('gift: a friend gives', !bad(await give(C))); r = await mine(A); check('gift: the owner gets it, with a name', r?.length === 1 && r[0].card === '给你' && r[0].data.name === '杯子' && !!r[0].giver, r);
  check('gift: nobody else sees it', (await mine(C))?.length === 0 && no(await as(C, 'select * from gifts')) && no(await as(C, `insert into gifts (world, giver, data) values ('${WA}', '${C}', '{}')`)));
  await as(C, 'select take_gift($1)', [r[0].id]); check('gift: only the owner takes it', (await mine(A)).length === 1);
  await as(A, 'select take_gift($1)', [r[0].id]); check('gift: taken', (await mine(A)).length === 0);
  check('gift: not too large', bad(await give(C, WA, { x: 'y'.repeat(400001) }))); for (let i = 0; i < 9; i++) await give(C); check('gift: more than ten a day', !bad(await give(C)) && (await mine(A)).length === 10);
  await db.query('delete from gifts'); }
// the owner's day: visitors learn what holds now, never the list
{ const put = (d) => db.query(`insert into site (world, id, data) values ($1, 'room:my-days', $2) on conflict (world, id) do update set data = excluded.data`, [WA, d]), now = async (u) => (await as(u, `select day_now('${WA}') v`)).rows?.[0].v;
  check('day: never set', (await now(C)) === null);
  const all = ['00:00'].map((at) => ({ at, act: 'office', text: '开会' })); await put({ week: all, weekend: all, now: null });
  for (const u of [C, null]) { r = await now(u); check('day: what holds now', r?.act === 'office' && r.text === '开会', r); check('day: the list is private', no(await as(u, `select * from site where id = 'room:my-days'`))); }
  check('day: the owner has it', (await as(A, `select * from site where id = 'room:my-days'`)).rows?.length === 1);
  await put({ week: all, weekend: all, now: { act: 'sleep', text: '', until: Date.now() + 60000 } }); check('day: said by hand', (await now(C)).act === 'sleep');
  await put({ week: all, weekend: all, now: { act: 'sleep', text: '', until: Date.now() - 60000 } }); check('day: over again', (await now(C)).act === 'office');
  await put({ week: all, weekend: all, now: { act: 'out', text: '在外婆家', until: null } }); check('day: until taken back', (await now(C)).text === '在外婆家');
  const late = [{ at: '23:59', act: 'desk' }, { at: '23:58', act: 'garden' }]; await put({ week: late, weekend: late }); r = await now(C); check('day: before the first line the last one holds', ['desk', 'garden'].includes(r.act), r);
  await db.query(`delete from site where id = 'room:my-days'`); }
// 免费版 and Pro 版: asked for by a member, given by the admin
{ const v = async (u, sql) => { const q = await as(u, `select ${sql} v`); return q.err || q.rows[0].v; }, WC = (await db.query('select id from worlds where owner = $1', [C])).rows[0].id, cap = async () => (await v(C, 'ai_left()')).cap;
  const rooms = (n, off = 0) => as(C, `insert into site (world, id, data) values ('${WC}', 'scenes-private', $1) on conflict (world, id) do update set data = excluded.data`, [{ list: [...Array(n + off)].map((_, i) => ({ id: 'room' + i, ...(i >= n ? { off: true } : {}) })) }]);
  const kept = (await db.query(`select data from site where world = $1 and id = 'scenes-private'`, [WC])).rows[0]?.data;
  await db.query('delete from ai_caps where member = $1', [C]);
  r = await v(C, 'my_plan()'); check('plan: free at first', r.pro === false && r.asked === false, r); check('plan: the admin has Pro', (await v(A, 'my_plan()')).pro === true); check('plan: nobody', !(await v(null, 'my_plan()'))?.pro);
  check('plan: 6 rooms', !(await rooms(6, 5)).err); check('plan: not 7', /too many rooms/.test((await rooms(7)).err)); check('plan: 1 dollar', (await cap()) === 1000000);
  check('plan: not for oneself', /admin only/.test(await v(C, `set_plan('${C}', true)`)) && !!(await as(C, `insert into plans values ('${C}', true)`)).err && /admin only/.test(await v(C, 'plan_list()')) && !!(await as(C, `select is_pro('${C}')`)).err);
  r = await v(C, `ask_pro('我想搭一条街')`); check('plan: asked', r.asked === true && r.pro === false, r); await v(C, `ask_pro('x')`);
  r = (await as(A, `select text from feedback where page = 'pro'`)).rows; check('plan: one message for the admin', r.length === 1 && r[0].text.endsWith('搭一条街'), r); check('plan: the admin sees who', (await v(A, 'plan_list()'))[C].asked === true); check('plan: asking gives nothing', !!(await rooms(7)).err);
  check('plan: given', (await v(A, `set_plan('${C}', true)`)) === true); r = await v(C, 'my_plan()'); check('plan: has it', r.pro === true && r.asked === false, r);
  check('plan: 20 rooms', !(await rooms(20)).err && !!(await rooms(21)).err); check('plan: 5 dollars', (await cap()) === 5000000);
  r = await v(C, 'inbox()'); check('plan: told', JSON.stringify(r).includes('Pro 版开通了'), r);
  await v(A, `set_plan('${C}', false)`); check('plan: taken back, the rooms stay', (await v(C, 'my_plan()')).pro === false && !(await rooms(20)).err && !(await rooms(19)).err && !!(await rooms(20)).err);
  await db.query(`delete from site where world = $1 and id = 'scenes-private'`, [WC]); if (kept) await db.query(`insert into site (world, id, data) values ($1, 'scenes-private', $2)`, [WC, kept]); await db.query(`delete from feedback where page = 'pro'`); }
// live channels: who may listen, be here, speak
{ const hear = async (u, t) => (await as(u, `select live_open(realtime.topic()) v`, [], t)).rows?.[0].v === true && !(await as(u, 'select * from realtime.messages', [], t)).err;
  const put = async (u, t, e) => !(await as(u, `insert into realtime.messages (topic, extension) values ('x', '${e}')`, [], t)).err;
  const here = `place:${WA}:home`, by = (u, s = 'home') => `by:${WA}:${s}:${u}`;
  for (const u of [A, C, null]) check('live: listens and is here', await hear(u, here) && await hear(u, by(C)) && await put(u, here, 'presence') && !(await put(u, here, 'broadcast')));
  check('live: speaks as oneself', await put(C, by(C), 'broadcast')); check('live: not as another', !(await put(C, by(A), 'broadcast')) && !(await put(A, by(C), 'broadcast')) && !(await put(null, by(C), 'broadcast')) && !(await put(E, by(E), 'broadcast')));
  check('live: no presence on a voice', !(await put(C, by(C), 'presence')));
  for (const t of ['', 'x', 'place:x:home', `place:${E}:home`, `place:${WA}:nowhere`, `${here}:more`, by(C, 'nowhere'), by('x')]) check('live: closed ' + t, !(await hear(A, t)) && !(await put(A, t, 'presence')) && !(await put(C, t, 'broadcast')));
  const old = (await db.query(`select data from site where world = $1 and id = 'scenes'`, [WA])).rows[0]?.data;
  await db.query(`insert into site (world, id, data) values ($1, 'scenes', '{"hidden":["garden"]}') on conflict (world, id) do update set data = excluded.data`, [WA]);
  check('live: private scene', !(await hear(C, `place:${WA}:garden`)) && !(await put(C, by(C, 'garden'), 'broadcast')) && await hear(C, here));
  if (old) await db.query(`update site set data = $2 where world = $1 and id = 'scenes'`, [WA, old]); else await db.query(`delete from site where world = $1 and id = 'scenes'`, [WA]);
  r = await as(null, `select person_name('${C}') v`); check('live: a name', !!r.rows?.[0].v, r); }
{ // the plaza
  const q = async (u, f, ...p) => { const x = await as(u, `select ${f}(${p.map((_, i) => '$' + (i + 1)).join(', ')}) v`, p); return x.err ? 'ERR ' + x.err : x.rows[0].v; }, put = (u, t) => q(u, 'plaza_put', JSON.stringify({ place: 'square', x: 3, z: 6, piece: { kind: 'lamp' }, ...t })), err = (v, e) => typeof v === 'string' && v.startsWith('ERR') && v.includes(e);
  const hear = async (u, t) => (await as(u, 'select live_open($1) v', [t])).rows?.[0]?.v === true, say = async (u, t) => !(await as(u, `insert into realtime.messages (topic, extension) values ('x', 'broadcast')`, [], t)).err;
  for (const [f, p] of [['plaza_me', []], ['plaza_all', []], ['plaza_enter', [true]], ['plaza_put', ['{}']], ['plaza_say', [A, 'x', null]]]) check('plaza: closed to strangers ' + f, err(await q(null, f, ...p), 'permission denied'));
  for (const t of ['plaza_people', 'plaza_things', 'plaza_lines', 'plaza_talks', 'plaza_blocks']) check('plaza: table closed ' + t, !!(await as(A, `select * from ${t}`)).err && !!(await as(C, `delete from ${t}`)).err);
  check('plaza: not in yet', (await q(C, 'plaza_me')).in === false && err(await q(C, 'plaza_all'), 'not_in') && err(await put(C, {}), 'not_in') && !(await hear(C, 'place:plaza:square')));
  check('plaza: grown-ups only', err(await q(C, 'plaza_enter', false), 'grown_ups')); check('plaza: members only', err(await q('00000000-0000-4000-8000-0000000000ff', 'plaza_enter', true), 'members'));
  for (const u of [A, C, D]) check('plaza: comes in', (await q(u, 'plaza_enter', true)).in === true);
  check('plaza: live', await hear(C, 'place:plaza:square') && await say(C, `by:plaza:square:${C}`) && !(await say(C, `by:plaza:square:${D}`)) && !(await hear(null, 'place:plaza:square')) && !(await hear(C, 'place:plaza:other')));
  const m0 = (await q(D, 'plaza_me')).mark, a = await put(C, { title: '周日喝茶', kind: 'event', text: '下午三点', link: 'https://x.test/a' }), b = await put(C, {});
  check('plaza: put', /^[0-9a-f-]{36}$/.test(a) && /^[0-9a-f-]{36}$/.test(b) && (await q(D, 'plaza_me')).mark !== m0, [a, b]);
  for (let i = 0; i < 7; i++) check('plaza: one more ' + i, !err(await put(C, {}), 'ERR')); const two = await Promise.all([put(C, {}), put(C, {})]); check('plaza: ten each', two.filter((v) => err(v, 'full')).length === 1, two); check('plaza: change when full', await put(C, { id: a, title: '周日喝茶', kind: 'event', x: 4 }) === a);
  check('plaza: not theirs', err(await put(D, { id: a }), 'not_allowed') && err(await q(D, 'plaza_gone', a, true), 'not_allowed'));
  for (const [t, e] of [[{ x: 40 }, 'bad_place'], [{ x: 'NaN' }, 'bad_place'], [{ x: 0, z: -9 }, 'bad_place'], [{ link: 'javascript:alert(1)' }, 'check'], [{ kind: 'x' }, 'check'], [{ piece: { a: 'x'.repeat(130000) } }, 'check'], [{ place: 'center', title: 'x' }, 'not_allowed'], [{ place: 'give' }, 'empty']]) check('plaza: refused ' + JSON.stringify(t).slice(0, 50), err(await put(D, t), e), await put(D, t));
  check('plaza: notice', /^[0-9a-f-]/.test(await put(A, { place: 'center', title: '开张了' })) && /^[0-9a-f-]/.test(await put(A, { x: 0, z: -9 })));
  const third = two.find((v) => !err(v, 'full')); await q(C, 'plaza_gone', third, true); let all = await q(C, 'plaza_all');
  check('plaza: gone, seen by its owner', all.things.find((t) => t.id === third)?.gone === true && !(await q(D, 'plaza_all')).things.some((t) => t.id === third));
  const d3 = await put(C, {}); check('plaza: no room to come back', err(await q(C, 'plaza_gone', third, false), 'full')); await q(C, 'plaza_gone', d3, true); check('plaza: back', await q(C, 'plaza_gone', third, false) !== undefined && (await q(D, 'plaza_all')).things.some((t) => t.id === third));
  await q(A, 'plaza_gone', third, true); check('plaza: taken by the admin stays away', err(await q(C, 'plaza_gone', third, false), 'not_allowed') && !(await q(C, 'plaza_all')).things.some((t) => t.id === third));
  const g = await put(C, { place: 'give', title: '会修自行车', text: '想学做饭' }); all = await q(D, 'plaza_all'); check('plaza: card for 30 days', Math.abs(new Date(all.things.find((t) => t.id === g).until) - Date.now() - 30 * 864e5) < 36e5 * 2);
  await db.query(`update plaza_things set until = now() - interval '1 hour' where id = $1`, [g]); check('plaza: card over', !(await q(D, 'plaza_all')).things.some((t) => t.id === g) && (await q(C, 'plaza_all')).things.find((t) => t.id === g)?.old === true);
  check('plaza: renewed', await put(C, { place: 'give', id: g, title: '会修自行车' }) === g && (await q(D, 'plaza_all')).things.some((t) => t.id === g)); for (let i = 0; i < 4; i++) await put(C, { place: 'give', title: 'x' + i }); check('plaza: five cards', err(await put(C, { place: 'give', title: 'x' }), 'full'));
  const w = await put(D, { kind: 'board', title: '留言板' }); check('plaza: writes on a board', !err(await q(C, 'plaza_line', w, '你好'), '')); check('plaza: comments on other things', !err(await q(D, 'plaza_line', a, 'x'), '') && (await q(C, 'plaza_all')).things.find((t) => t.id === a).lines.length === 1);
  const line = async () => (await q(C, 'plaza_all')).things.find((t) => t.id === w).lines; const l = (await line())[0].id; await q(A, 'plaza_line', w, 'hi'); const l2 = (await line())[1].id; await q(C, 'plaza_line_drop', l2); check('plaza: cannot wipe others', (await line()).length === 2); await q(D, 'plaza_line_drop', l2); await q(C, 'plaza_line_drop', l); check('plaza: wiped', (await line()).length === 0);
  check('plaza: talk', !err(await q(C, 'plaza_say', D, '在吗', a), '') && (await q(D, 'plaza_me')).unread === 1); r = await q(D, 'plaza_talks_mine'); check('plaza: talk arrives', r.length === 1 && r[0].text === '在吗' && r[0].about === '周日喝茶' && r[0].mine === false && (await q(A, 'plaza_talks_mine')).length === 0, r);
  await q(D, 'plaza_seen', C); check('plaza: seen', (await q(D, 'plaza_me')).unread === 0); check('plaza: not to oneself or nowhere', err(await q(C, 'plaza_say', C, 'x', null), 'not_there') && err(await q(C, 'plaza_say', X, 'x', null), 'not_there') && err(await q(C, 'plaza_say', D, ' ', null), 'check'));
  await q(D, 'plaza_report', C, '骗人', null, true); r = (await as(A, `select author, text from feedback where page = 'report'`)).rows; check('plaza: report', r.length === 1 && r[0].text.includes('骗人') && r[0].text.includes('在吗') && (await as(C, `select * from feedback where page = 'report'`)).rows.length === 0, r);
  await q(D, 'plaza_block', C, true); all = await q(D, 'plaza_all'); check('plaza: blocked', !all.things.some((t) => t.by === C) && all.blocked[0] === C && !(await q(C, 'plaza_all')).things.some((t) => t.by === D) && err(await q(C, 'plaza_say', D, 'x', null), 'not_there') && err(await q(C, 'plaza_line', w, 'x'), 'not_allowed') && (await q(C, 'plaza_talks_mine')).length === 0 && !(await q(C, 'plaza_all')).blocked.length);
  await q(D, 'plaza_block', C, false); check('plaza: again', (await q(D, 'plaza_talks_mine')).length === 1);
  check('plaza: only the admin sends away', err(await q(C, 'plaza_bar', D, true), 'admin')); await q(A, 'plaza_bar', C, true); check('plaza: sent away', (await q(C, 'plaza_me')).barred === true && err(await q(C, 'plaza_all'), 'not_in') && (await q(C, 'plaza_enter', true)).in === false && !(await hear(C, 'place:plaza:square')) && !(await q(D, 'plaza_all')).things.some((t) => t.by === C) && (await q(A, 'plaza_all')).barred[0] === C && (await q(D, 'plaza_all')).barred.length === 0);
  await q(A, 'plaza_bar', C, false); check('plaza: back in', (await q(C, 'plaza_me')).in === true);
  { // the big tree, events, 以物换物
    const J = JSON.stringify, pic = 'data:image/jpeg;base64,AAAA', of = async (u, id) => (await q(u, 'plaza_all')).things.find((t) => t.id === id), soon = (h) => new Date(Date.now() + h * 36e5).toISOString();
    for (const [f, p] of [['plaza_go', [A, true]], ['plaza_out', [A, A, true]], ['plaza_trades', []], ['plaza_offer', ['{}']], ['plaza_bid', [A, '{}']], ['plaza_answer', [A, true]], ['plaza_fetch', [A, false]], ['plaza_offer_gone', [A, true]], ['plaza_bid_drop', [A]]]) check('plaza: closed to strangers ' + f, err(await q(null, f, ...p), 'permission denied'));
    for (const t of ['plaza_events', 'plaza_goers', 'plaza_offers', 'plaza_bids']) check('plaza: table closed ' + t, !!(await as(A, `select * from ${t}`)).err);
    const tree = await put(D, { place: 'tree', text: '你好', piece: { photo: pic, x: 1 } }); check('tree: a card', J((await of(C, tree))?.piece) === J({ photo: pic })); check('tree: only a photo', !err(await put(D, { place: 'tree', piece: { photo: pic } }), ''));
    check('tree: refused', err(await put(D, { place: 'tree' }), 'empty') && err(await put(D, { place: 'tree', piece: { photo: 'https://x.test/a.jpg' } }), 'bad_photo') && err(await put(D, { place: 'tree', piece: { photo: pic + 'A'.repeat(60000) } }), 'bad_photo'));
    await put(D, { place: 'tree', text: 'x' }); check('tree: three each', err(await put(D, { place: 'tree', text: 'x' }), 'full'));

    for (const t of ['plaza_things']) await db.query(`delete from ${t} where member = $1 and place = 'square'`, [D]);
    const ev = { title: '周日喝茶', kind: 'event', tz: 'America/Los_Angeles' }, e = await put(D, { ...ev, starts: soon(5) }); let x = await of(C, e);
    check('event: time', Math.abs(new Date(x.event.starts) - Date.now() - 5 * 36e5) < 6e4 && x.event.left === 10 && x.event.code === null && !!(await of(D, e)).event.code, x);
    check('event: refused', err(await put(D, { ...ev, starts: soon(-9) }), 'bad_time') && err(await put(D, { ...ev, starts: soon(9999) }), 'bad_time') && err(await put(D, { ...ev, starts: soon(5), tz: 'Mars/One' }), 'time zone'));
    check('event: not the host', err(await q(D, 'plaza_go', e, true), 'not_allowed')); await q(C, 'plaza_go', e, true); x = await of(C, e); check('event: coming', x.event.going[0] === C && !!x.event.code && (await q(C, 'plaza_me')).soon[0]?.id === e && (await q(D, 'plaza_me')).soon.length === 1 && (await q(A, 'plaza_me')).soon.length === 0, x);
    const code = x.event.code; let card = await q(null, 'event_card', code.toLowerCase()); check('event: anybody with the link', card.title === '周日喝茶' && card.id === null && card.going === 1 && card.room === true && (await q(C, 'event_card', code)).id === e && (await q(null, 'event_card', 'NOPE')) === null, card);
    check('event: only the host sends away', err(await q(C, 'plaza_out', e, A, true), 'not_allowed') && err(await q(A, 'plaza_out', e, D, true), 'not_allowed')); await q(D, 'plaza_out', e, C, true); x = await of(C, e); check('event: sent away', x.event.out[0] === C && !x.event.going.length && x.event.code === null && err(await q(C, 'plaza_go', e, true), 'not_allowed') && !(await q(C, 'plaza_me')).soon.length);
    await q(D, 'plaza_out', e, C, false); check('event: welcome again', !err(await q(C, 'plaza_go', e, true), ''));
    const N = '00000000-0000-4000-8000-0000000000e1', M = '00000000-0000-4000-8000-0000000000e2'; for (const u of [N, M]) await db.query(`insert into auth.users (id) values ($1) on conflict do nothing`, [u]);
    const w1 = await q(N, 'join_village', code, '新人'); r = (await db.query(`select invited_by from members where user_id = $1`, [N])).rows[0]; x = await of(D, e); check('event: the link lets new people in', /^[0-9a-f-]{36}$/.test(w1) && r.invited_by === D && x.event.left === 9 && x.event.going.includes(N) && (await q(N, 'plaza_me')).soon.length === 1, [w1, r, x]);
    await db.query('update plaza_events set uses_left = 0 where thing = $1', [e]); check('event: ten and no more', err(await q(M, 'join_village', code, 'M'), 'bad code') && (await q(null, 'event_card', code)).room === false); await db.query('update plaza_events set uses_left = 5 where thing = $1', [e]);
    await q(D, 'plaza_gone', e, true); check('event: called off, the link is over', err(await q(M, 'join_village', code, 'M'), 'bad code') && (await q(null, 'event_card', code)) === null && !(await q(C, 'plaza_me')).soon.length); await q(D, 'plaza_gone', e, false);
    await db.query(`insert into auth.users (id) select ('00000000-0000-4000-9000-0000000000' || (n + 10))::uuid from generate_series(0, 29) n on conflict do nothing`); await db.query(`insert into members (user_id, name, invited_by) select ('00000000-0000-4000-9000-0000000000' || (n + 10))::uuid, 'n', $1 from generate_series(0, 29) n`, [D]);
    check('event: thirty a month', err(await q(M, 'join_village', code, 'M'), 'bad code')); await db.query(`delete from members where user_id::text like '00000000-0000-4000-9000-%'`);
    await put(D, { ...ev, id: e, starts: soon(5), weekly: true }); await db.query(`update plaza_events set starts = now() - interval '15 days' where thing = $1`, [e]); x = await of(C, e); const inDays = (new Date(x.event.starts) - Date.now()) / 864e5; check('event: every week', x.event.weekly && inDays > 5.8 && inDays < 6.2 && x.until === null, x);
    check('event: changed, the time stays', await put(D, { ...ev, id: e, title: '喝茶', starts: x.event.starts, weekly: true }) === e && (await of(D, e)).event.code === code); await put(D, { id: e, kind: 'words', title: 'x' }); check('event: no longer one', (await of(D, e)).event === null);

    const thing = (more) => J({ kind: 'thing', name: '蘑菇灯', want: '一张桌子', pic, data: { secret: 1 }, ...more }), o = await q(D, 'plaza_offer', thing()); let t = await q(C, 'plaza_trades'); check('swap: offered', t.offers[0]?.name === '蘑菇灯' && !J(t).includes('secret') && (await q(C, 'plaza_all')).offers[0] === '蘑菇灯', t);
    check('swap: refused', err(await q(D, 'plaza_bid', o, thing()), 'not_allowed') && err(await q(D, 'plaza_offer', thing({ pic: 'https://x' })), 'check') && err(await q(D, 'plaza_offer', thing({ name: ' ' })), 'check') && err(await q(C, 'plaza_offer', thing({ id: o })), 'not_allowed') && err(await q(D, 'plaza_offer', thing({ kind: 'x' })), 'check'));
    let b1 = await q(C, 'plaza_bid', o, thing({ kind: 'room', name: '书房', data: { mine: 2 } })); const b0 = b1; b1 = await q(C, 'plaza_bid', o, thing({ kind: 'room', name: '书房', data: { mine: 3 } })); t = await q(D, 'plaza_trades'); check('swap: one bid at a time', t.bids.length === 1 && t.bids[0].id === b1 && b0 !== b1 && !J(t).includes('mine"') && (await q(D, 'plaza_me')).trade === 1 && (await q(A, 'plaza_trades')).bids.length === 0, t);
    check('swap: not before it is agreed', err(await q(D, 'plaza_fetch', b1, false), 'not_allowed') && err(await q(C, 'plaza_fetch', b1, false), 'not_allowed') && err(await q(C, 'plaza_answer', b1, true), 'not_allowed') && err(await q(A, 'plaza_answer', b1, true), 'not_allowed'));
    await q(D, 'plaza_answer', b1, true); check('swap: both get the other', (await q(D, 'plaza_fetch', b1, false)).data.mine === 3 && (await q(C, 'plaza_fetch', b1, false)).data.secret === 1 && err(await q(A, 'plaza_fetch', b1, false), 'not_allowed') && (await q(C, 'plaza_me')).trade === 1);
    await q(C, 'plaza_fetch', b1, true); check('swap: fetched', (await q(C, 'plaza_me')).trade === 0 && (await q(D, 'plaza_me')).trade === 1 && (await q(C, 'plaza_trades')).bids[0].got === true); check('swap: answered once', err(await q(D, 'plaza_answer', b1, false), 'not_allowed'));
    const b2 = await q(C, 'plaza_bid', o, thing()); await q(D, 'plaza_answer', b2, false); check('swap: no', (await q(C, 'plaza_trades')).bids.find((b) => b.id === b2).state === 'no' && !(await q(D, 'plaza_trades')).bids.some((b) => b.id === b2) && err(await q(C, 'plaza_fetch', b2, false), 'not_allowed'));
    const b3 = await q(C, 'plaza_bid', o, thing()); await q(A, 'plaza_bid_drop', b3); check('swap: only mine', (await q(D, 'plaza_trades')).bids.some((b) => b.id === b3)); await q(C, 'plaza_bid_drop', b3); check('swap: taken back', !(await q(D, 'plaza_trades')).bids.some((b) => b.id === b3));
    check('swap: not theirs', err(await q(C, 'plaza_offer_gone', o, true), 'not_allowed')); await q(D, 'plaza_offer_gone', o, true); await db.query(`update plaza_offers set gone_at = now() - interval '9 days' where id = $1`, [o]); for (let i = 0; i < 6; i++) await q(D, 'plaza_offer', thing()); check('swap: six each', err(await q(D, 'plaza_offer', thing()), 'full'));
    check('swap: what was agreed can still be fetched', (await q(C, 'plaza_fetch', b1, false)).data?.secret === 1 && err(await q(C, 'plaza_bid', o, thing()), 'not_allowed'));
    await q(D, 'plaza_block', C, true); t = await q(C, 'plaza_trades'); check('swap: blocked', !t.offers.some((k) => k.by === D) && !t.bids.length); await q(D, 'plaza_block', C, false);
  }
  { // presents: many a day, but not without end
    const door = async (u) => (await db.query('select id from worlds where owner = $1', [u])).rows[0].id, d = await door(D), c = await door(C), gift = { name: 'x', model: {} };
    await db.query('delete from gifts'); await db.query('delete from gifts_given'); for (let i = 0; i < 60; i++) await q(C, 'give', d, gift, ''); check('presents: sixty wait at a door, no more', err(await q(C, 'give', d, gift, ''), 'door_full') && (await q(D, 'my_gifts')).length === 60);
    await db.query('delete from gifts'); await db.query('update gifts_given set n = 99'); await q(C, 'give', d, gift, ''); check('presents: a hundred a day, no more', err(await q(C, 'give', d, gift, ''), 'too_many') && (await q(D, 'my_gifts')).length === 1); check('presents: not to myself', err(await q(C, 'give', c, gift, ''), 'not_allowed')); await db.query('delete from gifts');
  }
  for (let i = 0; i < 59; i++) await db.query(`insert into plaza_talks (sender, reader, body) values ($1, $2, 'x')`, [C, D]); check('plaza: not too much', err(await q(C, 'plaza_say', D, 'x', null), 'too_many'));
}
{ // likes, and comments under things and photos
  const call = async (u, f, ...p) => { const x = await as(u, `select ${f}(${p.map((_, i) => '$' + (i + 1)).join(', ')}) v`, p); return x.err ? 'ERR ' + x.err : x.rows[0].v; }, like = (u, i, yes = true, w = WA) => call(u, 'like_it', w, i, yes), of = (u, list, w = WA) => call(u, 'likes_of', w, list), no2 = (v) => typeof v === 'string' && v.startsWith('ERR');
  await db.query(`delete from site where world = $1`, [WA]); await db.query(`delete from posts where world = $1`, [WA]); await db.query(`delete from things where world = $1`, [WA]); await db.query(`delete from notes`); await db.query(`delete from plaza_blocks`);
  const ph = { id: 'add-p1', kind: 'own', photo: { src: 'x' } }, put = (t, id, data, more = ['', '']) => db.query(`insert into ${t} (world, id, data${more[0]}) values ($1, $2, $3${more[1]})`, [WA, id, JSON.stringify(data)]);
  await put('site', 'scenes', { hidden: ['garden'], list: [{ id: 's0pen' }] }); await put('site', 'room', { added: [ph, { id: 'add-x', kind: 'own' }], garden: { added: [{ ...ph, id: 'garden-add-p' }] } }); await put('site', 'room:s0pen', { added: [ph] }); await put('site', 'room:sshut', { added: [ph] });
  await put('posts', 'k1', { title: '面包', object: 'books' }); await put('posts', 'k2', { title: '草稿', object: 'books', draft: true }); await put('posts', 'k3', { object: 'garden' }); await put('ideas', 'k4', { text: '想法' }); await put('things', 't-k', { name: '话筒' }, [', parent', `, 'books/1'`]); await put('things', 't-h', { hidden: true }, [', parent', `, 'books/1'`]);
  for (const i of ['post|k1', 'idea|k4', 'thing|t-k', 'photo|item-add-p1', 'photo|s0pen:item-add-p1']) { const v = await like(C, i); check('like: ' + i, v.n === 1 && v.me === true && v.who.length === 1, v); }
  for (const i of ['post|k2', 'post|k3', 'post|none', 'thing|t-h', 'photo|item-add-x', 'photo|item-garden-add-p', 'photo|sshut:item-add-p1', 'photo|books', 'x|1', 'post|k1|2', '', 'card|x']) check('like: refused ' + i, no2(await like(C, i)));
  check('like: the owner sees their own hidden things', (await like(A, 'photo|sshut:item-add-p1')).n === 1 && (await like(A, 'post|k2')).n === 1 && !(await of(C, ['post|k2', 'photo|sshut:item-add-p1']))['post|k2']);
  await like(C, 'post|k1'); await like(D, 'post|k1'); let v = (await of(A, ['post|k1', 'idea|k4']))['post|k1']; check('like: once each', v.n === 2 && v.me === false && v.who.length === 2, v);
  v = (await of(null, ['post|k1']))['post|k1']; check('like: visitors see how many, not who', v.n === 2 && v.me === false && !v.who.length, v); check('like: not without an account', no2(await like(null, 'post|k1'))); check('like: no table', !!(await as(A, 'select * from likes')).err && !!(await as(C, 'delete from likes')).err);
  v = await like(D, 'post|k1', false); check('like: taken back', v.n === 1 && v.me === false && (await like(D, 'idea|none', false)).n === 0, v);
  const say = (u, id, scene) => as(u, `insert into notes (id, world, text, scene) values ('${id}', '${WA}', '好看', '${scene}')`), ids = async (u) => (await as(u, 'select id from notes order by id')).rows.map((x) => x.id).join(' ');
  for (const [id, s] of [['n1', 'photo|item-add-p1'], ['n2', 'thing|t-k'], ['n3', 'photo|sshut:item-add-p1'], ['n4', 'post|k1'], ['n5', 'photo|item-add-p1|n1']]) check('comment ' + s, !(await say(C, id, s)).err);
  check('comments: read by who sees it', (await ids(D)) === 'n1 n2 n4 n5' && (await ids(A)) === 'n1 n2 n3 n4 n5', await ids(D)); const g = await call(null, 'visit', WA, null); check('comments: visitors', g.comments?.map((c) => c.id).sort().join(' ') === 'n1 n2 n4 n5', g.comments);
  check('like: a comment', (await like(D, 'note|n1')).n === 1 && no2(await like(D, 'note|n3')));
  const box = await call(A, 'inbox'); check('inbox: comments under photos and things', box.some((m) => m.kind === 'photo' && m.ref === 'item-add-p1') && box.some((m) => m.kind === 'thing' && m.about === '话筒' && !m.gone), box); await say(A, 'n6', 'photo|item-add-p1|n1'); check('inbox: answered there', (await call(C, 'inbox')).some((m) => m.id === 'n6'));
  const card = await call(C, 'plaza_put', JSON.stringify({ place: 'tree', text: '你好树' })); check('like: a card', (await like(D, 'card|' + card, true, null)).n === 1 && no2(await like(D, 'card|' + card)) && !(await of(null, ['card|' + card], null))['card|' + card]);
  await call(D, 'plaza_line', card, '真好'); const line = (await call(C, 'plaza_all')).things.find((t) => t.id === card).lines[0].id; check('like: a line', (await like(C, 'line|' + line, true, null)).n === 1);
  let news = await call(C, 'news_mine'); news = news.filter((m) => m.card === card || !m.card); check('news: mine only', news.length === 3 && news.some((m) => m.kind === 'line' && m.here && m.text === '真好' && m.about === '你好树') && news.some((m) => m.item === 'card|' + card && m.card === card) && news.some((m) => m.item === 'note|n1' && m.scene === 'photo|item-add-p1' && m.about === '好看'), news);
  news = await call(A, 'news_mine'); check('news: the house', news.some((m) => m.item === 'post|k1' && m.about === '面包' && m.n === 1 && m.object === 'books') && !news.some((m) => m.item === 'note|n1') && !news.some((m) => m.item === 'post|k2'), news); check('news: of a line', (await call(D, 'news_mine')).some((m) => m.item === 'line|' + line && m.card === card)); check('news: nobody', no2(await call(null, 'news_mine')));
  await as(D, `select plaza_block('${C}', true)`); check('like: blocked', !(await of(C, ['card|' + card], null))['card|' + card] && no2(await like(D, 'card|' + card, true, null)) && !(await call(C, 'news_mine')).some((m) => m.card));
  await as(C, `delete from notes where id = 'n1'`); check('like: goes with its comment', (await db.query(`select 1 from likes where item = 'note|n1'`)).rows.length === 0);
}
console.log(bad ? `${bad} of ${n} failed` : `all ${n} passed`); process.exit(bad ? 1 : 0);
