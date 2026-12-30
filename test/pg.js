// A throwaway Postgres (PGlite) with small stand-ins for Supabase's auth and storage, and supabase/schema.sql in it.
import { pathToFileURL } from 'url';
const at = process.env.PGLITE; // folder that holds node_modules/@electric-sql/pglite
const { PGlite } = await import(at ? pathToFileURL(at + '/node_modules/@electric-sql/pglite/dist/index.js').href : '@electric-sql/pglite');
export const db = new PGlite();
const schema = await Bun.file(import.meta.dir + '/../supabase/schema.sql').text();
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create schema storage;
 create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, pw text);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
 create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
 create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, metadata jsonb);
 create function storage.foldername(n text) returns text[] language sql immutable as $$ select (string_to_array(n, '/'))[1:array_length(string_to_array(n, '/'), 1) - 1] $$;
 create schema realtime; create table realtime.messages (topic text, extension text); alter table realtime.messages enable row level security;
 create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true), '') $$;
 grant usage on schema realtime to anon, authenticated; grant all on realtime.messages to anon, authenticated;
 alter table storage.objects enable row level security; grant usage on schema auth, storage, public to anon, authenticated; grant all on storage.objects to anon, authenticated;
 alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`);
await db.exec(schema); await db.exec(schema); // must be safe to run twice
let queue = Promise.resolve();
// Run one statement as a person (null = nobody, 'service_role' = the server function). One at a time: they share a connection.
export const as = (uid, sql, params = [], operation = '') => (queue = queue.then(async () => {
  await db.exec(`reset role; select set_config('app.uid', '${uid === 'service_role' ? '' : uid || ''}', false); select set_config('storage.operation', '${operation}', false); select set_config('realtime.topic', '${operation}', false); set role ${uid === 'service_role' ? uid : uid ? 'authenticated' : 'anon'}`);
  try { const r = await db.query(sql, params); return { rows: r.rows, n: r.affectedRows }; }
  catch (e) { return { err: e.message, code: e.code }; }
  finally { await db.exec('reset role'); }
}));
