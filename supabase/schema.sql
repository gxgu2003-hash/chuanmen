-- 串门: shared worlds for a small group of friends.
-- Paste all of this into Supabase → SQL Editor → Run (a NEW project, not the one of the personal site). Safe to run again.
-- The last line prints the first invite code. The first person to join becomes the admin.
--
-- Rules: not a member → sees nothing. Member → sees every world, changes only their own.

create table if not exists public.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 24),
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.worlds (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null unique references public.members (user_id) on delete cascade,
  data jsonb not null default '{}' check (pg_column_size(data) < 20000),
  created_at timestamptz not null default now()
);
create table if not exists public.places (
  id uuid primary key,
  world uuid not null references public.worlds (id) on delete cascade,
  data jsonb not null check (pg_column_size(data) < 20000),
  created_at timestamptz not null default now(),
  unique (id, world)
);
create table if not exists public.items (
  id uuid primary key,
  world uuid not null,
  place uuid not null,
  data jsonb not null check (pg_column_size(data) < 200000),
  created_at timestamptz not null default now(),
  foreign key (place, world) references public.places (id, world) on delete cascade
);
create index if not exists items_world on public.items (world);
create index if not exists places_world on public.places (world);
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  world uuid not null references public.worlds (id) on delete cascade,
  author uuid not null default auth.uid() references public.members (user_id) on delete cascade,
  text text not null check (char_length(text) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists notes_world on public.notes (world, created_at);
create table if not exists public.invites (
  code text primary key,
  uses_left int not null default 10,
  created_at timestamptz not null default now()
);

-- ---------- who is asking ----------
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where user_id = auth.uid())
$$;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where user_id = auth.uid() and is_admin)
$$;
create or replace function public.owns_world(w uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.worlds where id = w and owner = auth.uid())
$$;
create or replace function public.my_photo_count() returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from storage.objects where bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text
$$;

-- ---------- joining with an invite code: makes the member and their empty world ----------
create or replace function public.join_village(p_code text, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare w uuid; first boolean;
begin
  if auth.uid() is null then raise exception 'not logged in'; end if;
  select id into w from public.worlds where owner = auth.uid();
  if w is not null then return w; end if;
  update public.invites set uses_left = uses_left - 1 where code = upper(trim(p_code)) and uses_left > 0;
  if not found then raise exception 'bad code'; end if;
  lock table public.members in share row exclusive mode;
  first := not exists (select 1 from public.members);
  insert into public.members (user_id, name, is_admin) values (auth.uid(), trim(p_name), first);
  insert into public.worlds (owner, data) values (auth.uid(), jsonb_build_object('name', trim(p_name) || '的家')) returning id into w;
  return w;
end $$;

-- the admin makes a fresh code; older codes stop working
create or replace function public.new_invite(p_uses int default 10) returns text
language plpgsql security definer set search_path = '' as $$
declare c text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  delete from public.invites where true;
  insert into public.invites (code, uses_left) values (c, least(greatest(p_uses, 1), 50));
  return c;
end $$;

-- ---------- table access ----------
alter table public.members enable row level security;
alter table public.worlds  enable row level security;
alter table public.places  enable row level security;
alter table public.items   enable row level security;
alter table public.notes   enable row level security;
alter table public.invites enable row level security;

revoke all on public.members, public.worlds, public.places, public.items, public.notes, public.invites from anon, authenticated;
grant select on public.members, public.worlds, public.invites to authenticated;
grant update (name) on public.members to authenticated;   -- never is_admin
grant update (data) on public.worlds to authenticated;    -- never owner
grant select, insert, update, delete on public.places, public.items to authenticated;
grant select, delete on public.notes to authenticated;
grant insert (world, text) on public.notes to authenticated; -- author and time are filled in by the database

revoke execute on function public.is_member(), public.is_admin(), public.owns_world(uuid), public.my_photo_count(), public.join_village(text, text), public.new_invite(int) from public, anon;
grant  execute on function public.is_member(), public.is_admin(), public.owns_world(uuid), public.my_photo_count(), public.join_village(text, text), public.new_invite(int) to authenticated;

drop policy if exists "members read" on public.members;
create policy "members read" on public.members for select to authenticated using (public.is_member());
drop policy if exists "members rename" on public.members;
create policy "members rename" on public.members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "worlds read" on public.worlds;
create policy "worlds read" on public.worlds for select to authenticated using (public.is_member());
drop policy if exists "worlds change" on public.worlds;
create policy "worlds change" on public.worlds for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
drop policy if exists "places read" on public.places;
create policy "places read" on public.places for select to authenticated using (public.is_member());
drop policy if exists "places write" on public.places;
create policy "places write" on public.places for all to authenticated using (public.owns_world(world)) with check (public.owns_world(world));
drop policy if exists "items read" on public.items;
create policy "items read" on public.items for select to authenticated using (public.is_member());
drop policy if exists "items write" on public.items;
create policy "items write" on public.items for all to authenticated using (public.owns_world(world)) with check (public.owns_world(world));
drop policy if exists "notes read" on public.notes;
create policy "notes read" on public.notes for select to authenticated using (public.is_member());
drop policy if exists "notes add" on public.notes;
create policy "notes add" on public.notes for insert to authenticated with check (public.is_member() and author = auth.uid());
drop policy if exists "notes delete" on public.notes;
create policy "notes delete" on public.notes for delete to authenticated using (author = auth.uid() or public.owns_world(world));
drop policy if exists "invites read" on public.invites;
create policy "invites read" on public.invites for select to authenticated using (public.is_admin());

-- ---------- photos: private bucket, members only, 400 per person (keeps 6 people inside the free 1 GB) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('photos', 'photos', false, 2097152, array['image/jpeg'])
  on conflict (id) do update set public = false, file_size_limit = 2097152, allowed_mime_types = array['image/jpeg'];
drop policy if exists "photos read" on storage.objects;
create policy "photos read" on storage.objects for select to authenticated using (bucket_id = 'photos' and public.is_member());
drop policy if exists "photos add" on storage.objects;
create policy "photos add" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and public.is_member() and (storage.foldername(name))[1] = auth.uid()::text and public.my_photo_count() < 400);
drop policy if exists "photos delete" on storage.objects;
create policy "photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- first invite code ----------
insert into public.invites (code) select upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
  where not exists (select 1 from public.invites) and not exists (select 1 from public.members);
select code as "邀请码", uses_left as "还能用几次" from public.invites;
