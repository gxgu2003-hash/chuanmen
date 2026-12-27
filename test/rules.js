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
check('guest cannot accept', no(await as(C, `update bookings set status = 'accepted'`))); check('owner declines', (await as(A, `update bookings set status = 'declined'`)).n === 1); check('free again', !(await as(D, book('b3'))).err);
check('water', Number((await as(C, `select bump_counter('${WA}', 'water') v`)).rows?.[0].v) === 1); check('other key', !!(await as(C, `select bump_counter('${WA}', 'x')`)).err); check('counter not writable', !!(await as(C, `update counters set value = 99`)).err);

const put = (who, folder, size = 1) => as(who, `insert into storage.objects (bucket_id, name, metadata) values ('media', '${folder}/f', '{"size":${size}}')`);
check('own photo', !(await put(C, C, 200e6)).err); check('full', !!(await put(C, C)).err); check('not into my folder', !!(await put(C, A)).err); check('friend sees photo', (await as(A, 'select * from storage.objects')).rows.length === 1); check('friend cannot delete it', no(await as(A, 'delete from storage.objects')));

for (const t of ['members', 'worlds', 'invites', 'posts', 'ideas', 'site', 'things', 'notes', 'availability', 'bookings', 'counters', 'storage.objects']) {
  check('no code, no ' + t, no(await as(X, `select * from ${t}`))); check('stranger, no ' + t, no(await as(null, `select * from ${t}`)));
}
check('no code: taken', no(await as(X, `select taken_slots('${WA}')`))); check('no code: water', !!(await as(X, `select bump_counter('${WA}', 'water')`)).err);
check('no code: note', !!(await as(X, `insert into notes (id, world, text) values ('x', '${WA}', 'hi')`)).err); check('no code: photo', !!(await put(X, X)).err);
const next = (await as(A, 'select new_invite() c')).rows?.[0].c; check('new code', next && next !== code); check('old code dead', !!(await as(X, `select join_village('${code}', 'x')`)).err);
console.log(bad ? `${bad} of ${n} failed` : `all ${n} passed`); process.exit(bad ? 1 : 0);
