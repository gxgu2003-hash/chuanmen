// Checks supabase/schema.sql in a throwaway Postgres (PGlite), with small stand-ins for Supabase's auth and storage.
//   bun test/rules.js      (needs @electric-sql/pglite; pass its folder as the first argument if it is not here)
import { pathToFileURL } from 'url';
const { PGlite } = await import(process.argv[2] ? pathToFileURL(process.argv[2] + '/node_modules/@electric-sql/pglite/dist/index.js').href : '@electric-sql/pglite');
const db = new PGlite(), schema = await Bun.file(import.meta.dir + '/../supabase/schema.sql').text();
await db.exec(`create role anon; create role authenticated; create schema auth; create schema storage;
 create table auth.users (id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
 create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
 create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
 create function storage.foldername(n text) returns text[] language sql immutable as $$ select (string_to_array(n, '/'))[1:array_length(string_to_array(n, '/'), 1) - 1] $$;
 alter table storage.objects enable row level security; grant usage on schema auth, storage, public to anon, authenticated; grant all on storage.objects to anon, authenticated;
 alter default privileges in schema public grant all on tables to anon, authenticated;`);
await db.exec(schema); await db.exec(schema); // must be safe to run twice
const [A, C, X] = [1, 2, 3].map((n) => `00000000-0000-4000-8000-00000000000${n}`), P = '00000000-0000-4000-8000-0000000000a1', I = '00000000-0000-4000-8000-0000000000b1';
await db.exec(`insert into auth.users values ('${A}'), ('${C}'), ('${X}')`);
const as = async (uid, sql, role = 'authenticated') => { await db.exec(`reset role; select set_config('app.uid', '${uid || ''}', false); set role ${role}`); try { const r = await db.query(sql); return { rows: r.rows, n: r.affectedRows }; } catch (e) { return { err: e.message }; } finally { await db.exec('reset role'); } };
let bad = 0; const check = (name, ok, extra) => { console.log((ok ? 'PASS ' : 'FAIL ') + name, ok ? '' : JSON.stringify(extra)); if (!ok) bad++; };
const code = (await db.query('select code from invites')).rows[0].code; let r;
r = await as(A, `select join_village('WRONG', 'a')`); check('wrong code is refused', /bad code/.test(r.err), r);
r = await as(A, `select join_village('${code.toLowerCase()}', '香') w`); const WA = r.rows?.[0].w; check('first person joins', !!WA, r);
r = await as(C, `select join_village('${code}', '友') w`); const WC = r.rows?.[0].w; check('friend joins', !!WC, r);
r = await as(C, `select join_village('${code}', '友') w`); check('joining twice gives the same world', r.rows?.[0].w === WC, r);
r = await db.query('select name, is_admin from members order by name'); check('only the first is admin', r.rows.filter((m) => m.is_admin).length === 1 && r.rows.find((m) => m.is_admin).name === '香', r.rows);
r = await as(A, `insert into places (id, world, data) values ('${P}', '${WA}', '{"name":"家"}')`); check('I add a place', !r.err, r);
r = await as(A, `insert into items (id, world, place, data) values ('${I}', '${WA}', '${P}', '{}') on conflict (id) do update set data = excluded.data`); check('I add an item', !r.err, r);
r = await as(C, 'select * from items'); check('friend sees my item', r.rows?.length === 1, r);
r = await as(C, `update items set data = '{"x":1}' where id = '${I}'`); check('friend cannot change it', r.n === 0 || r.err, r);
r = await as(C, `insert into items (id, world, place, data) values ('${I}', '${WC}', '${P}', '{}') on conflict (id) do update set data = excluded.data, world = excluded.world`); check('friend cannot take it over', !!r.err, r);
r = await as(C, `delete from places where id = '${P}'`); check('friend cannot delete my place', r.n === 0 || r.err, r);
r = await as(C, `insert into items (id, world, place, data) values (gen_random_uuid(), '${WC}', '${P}', '{}')`); check('friend cannot put things in my place', !!r.err, r);
r = await as(C, `update worlds set data = '{}' where id = '${WA}'`); check('friend cannot rename my world', r.n === 0 || r.err, r);
r = await as(C, `update members set is_admin = true where user_id = '${C}'`); check('friend cannot become admin', !!r.err, r);
r = await as(C, 'select * from invites'); check('friend cannot read the invite code', r.rows?.length === 0, r);
r = await as(C, 'select new_invite()'); check('friend cannot make codes', !!r.err, r);
r = await as(C, `insert into notes (world, text) values ('${WA}', 'hi')`); check('friend leaves a note', !r.err, r);
r = await as(C, `insert into notes (world, author, text) values ('${WA}', '${A}', 'fake')`); check('notes cannot be faked as someone else', !!r.err, r);
r = await as(A, 'delete from notes'); check('I can delete notes in my world', r.n === 1, r);
r = await as(C, `insert into storage.objects (bucket_id, name) values ('photos', '${C}/a.jpg')`); check('friend adds own photo', !r.err, r);
r = await as(C, `insert into storage.objects (bucket_id, name) values ('photos', '${A}/a.jpg')`); check('not into my folder', !!r.err, r);
for (const t of ['members', 'worlds', 'places', 'items', 'notes', 'invites']) { r = await as(X, `select * from ${t}`); check(`account without a code sees no ${t}`, r.rows?.length === 0, r); r = await as('', `select * from ${t}`, 'anon'); check(`stranger sees no ${t}`, !!r.err || r.rows.length === 0, r); }
r = await as(X, `select * from storage.objects`); check('account without a code sees no photos', r.rows?.length === 0, r);
r = await as('', `select * from storage.objects`, 'anon'); check('stranger sees no photos', !!r.err || r.rows.length === 0, r);
await db.exec(`insert into storage.objects (bucket_id, name) select 'photos', '${C}/' || g || '.jpg' from generate_series(1, 399) g`);
r = await as(C, `insert into storage.objects (bucket_id, name) values ('photos', '${C}/last.jpg')`); check('photo 401 is refused', !!r.err, r);
r = await as(A, 'select new_invite() c'); check('admin makes a new code', r.rows?.[0].c && r.rows[0].c !== code, r);
r = await as(X, `select join_village('${code}', 'x')`); check('old code stopped working', !!r.err, r);
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
