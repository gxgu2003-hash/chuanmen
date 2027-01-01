-- 串门: houses of a small group of friends.
-- Paste all of this into Supabase → SQL Editor → Run. Safe to run again. The last line prints the invite code.
-- Checked by test/rules.js.
--
-- Rules
--   not a member (no invite code used)   sees nothing, except the open part of one house whose link they have (function visit)
--   member                               sees every house (not drafts, hidden things, notes that are still private, or private scenes
--                                        with what is filed there);
--                                        may leave notes and replies, ask for a time, water the garden, wave
--   owner of a house                     changes everything in that house, and only there
--   admin (the first person to join)     also makes invite codes, answers feedback, and sees how it all goes in numbers (never what
--                                        is private: counts only)

-- ---------- people, houses, invitations ----------
create table if not exists public.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 24),
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.worlds (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null unique references public.members (user_id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.invites (
  code text primary key,
  uses_left int not null default 10,
  created_at timestamptz not null default now()
);

-- An invitation belongs to whoever made it (null: made before that was kept, by the admin); a new member remembers who brought them.
alter table public.invites add column if not exists by uuid references public.members (user_id) on delete cascade;
alter table public.members add column if not exists invited_by uuid references public.members (user_id) on delete set null;
-- How many friends every member may bring; 0: only the admin invites. Changed by the admin only (set_member_invites).
create table if not exists public.settings (key text primary key, value int not null);
insert into public.settings values ('member_invites', 0) on conflict do nothing;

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

-- Joining with an invite code makes the member and their house. Joining twice gives the same house.
create or replace function public.join_village(p_code text, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare w uuid; first boolean; host uuid; event uuid;
begin
  if auth.uid() is null then raise exception 'not logged in'; end if;
  select id into w from public.worlds where owner = auth.uid();
  if w is not null then return w; end if;
  update public.invites set uses_left = uses_left - 1 where code = upper(btrim(p_code)) and uses_left > 0 returning by into host;
  if not found then -- the link of an event in the plaza (plaza_events): 10 new people each, and no more than 30 in a month for one host
    update public.plaza_events e set uses_left = e.uses_left - 1 from public.plaza_things t where t.id = e.thing and e.code = upper(btrim(p_code)) and e.uses_left > 0 and public.plaza_open(t)
      and (select count(*) from public.members m where m.invited_by = t.member and m.created_at > now() - interval '30 days') < 30 returning t.member, t.id into host, event;
    if event is null then raise exception 'bad code'; end if;
  end if;
  lock table public.members in share row exclusive mode;
  first := not exists (select 1 from public.members);
  insert into public.members (user_id, name, is_admin, invited_by) values (auth.uid(), btrim(p_name), first, coalesce(host, (select user_id from public.members where is_admin limit 1)));
  insert into public.worlds (owner) values (auth.uid()) returning id into w;
  if event is not null then insert into public.plaza_goers (event, member) values (event, auth.uid()); end if;
  return w;
end $$;

-- The admin makes a fresh code; the admin's older codes stop working.
create or replace function public.new_invite(p_uses int default 10) returns text
language plpgsql security definer set search_path = '' as $$
declare c text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  delete from public.invites where by is null or by = auth.uid();
  insert into public.invites (code, uses_left, by) values (c, least(greatest(p_uses, 1), 50), auth.uid());
  return c;
end $$;
-- My own code: the admin's, or a member's as long as members may bring friends (null when they may not).
create or replace function public.my_invite() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare may int; r public.invites;
begin
  if not public.is_member() then return null; end if;
  if public.is_admin() then select * into r from public.invites where by is null or by = auth.uid() order by created_at desc limit 1;
  else
    select value into may from public.settings where key = 'member_invites';
    if coalesce(may, 0) = 0 then return null; end if;
    may := greatest(may - (select count(*) from public.members where invited_by = auth.uid()), 0);
    lock table public.invites in share row exclusive mode;
    update public.invites set uses_left = may where by = auth.uid() returning * into r;
    if not found then insert into public.invites (code, uses_left, by) values (upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)), may, auth.uid()) returning * into r; end if;
  end if;
  return case when r.code is null then null else jsonb_build_object('code', r.code, 'uses_left', r.uses_left) end;
end $$;
-- What of the trial version is on for everybody (js/features.js): the admin publishes one thing at a time.
create or replace function public.features() returns jsonb
language sql stable security definer set search_path = '' as $$ select coalesce(jsonb_agg(substr(key, 9) order by key), '[]') from public.settings where key like 'feature:%' and value = 1 $$;
create or replace function public.set_feature(f text, live boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not the admin'; end if;
  if f !~ '^[a-z]{2,20}$' then raise exception 'what'; end if;
  insert into public.settings values ('feature:' || f, live::int) on conflict (key) do update set value = excluded.value;
  return public.features();
end $$;
revoke execute on function public.features(), public.set_feature(text, boolean) from public, anon;
grant execute on function public.features() to anon, authenticated;
grant execute on function public.set_feature(text, boolean) to authenticated;
create or replace function public.set_member_invites(n int) returns int
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  update public.settings set value = least(greatest(n, 0), 20) where key = 'member_invites';
  delete from public.invites where by in (select user_id from public.members where not is_admin); -- made again by my_invite, with the new number
  return least(greatest(n, 0), 20);
end $$;

-- ---------- what is in a house (JSON documents, so new fields need no migration) ----------
-- site holds one row per topic: 'site' (name, links …), 'room' (how the house is arranged), 'house' (which house it is),
-- 'room:<scene>' and 'house:<scene>' (the same for every added scene), 'scenes' (what visitors may know about the scenes:
-- { garden, hidden: [ids], list: [{ id, name }] }), 'inbox' (up to when I have seen my messages), 'scenes-private' (all of them) and 'room-open' (js/content.js: publicRoom).
create table if not exists public.posts (
  world uuid not null references public.worlds (id) on delete cascade, id text not null,
  data jsonb not null check (pg_column_size(data) < 1000000), updated_at timestamptz not null default now(), primary key (world, id));
create table if not exists public.ideas (
  world uuid not null references public.worlds (id) on delete cascade, id text not null,
  data jsonb not null check (pg_column_size(data) < 100000), updated_at timestamptz not null default now(), primary key (world, id));
create table if not exists public.site (
  world uuid not null references public.worlds (id) on delete cascade, id text not null,
  data jsonb not null check (pg_column_size(data) < 1000000), updated_at timestamptz not null default now(), primary key (world, id));
create table if not exists public.things (
  world uuid not null references public.worlds (id) on delete cascade, id text not null,
  parent text not null,                                  -- where it is: 'books/2', 'map', or another thing's id
  data jsonb not null check (pg_column_size(data) < 200000),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), primary key (world, id));

-- ---------- public and private scenes ----------
-- The house, garden, studio and office are open unless the row 'scenes' hides them; an added scene is open only if it is listed there.
-- Three circles: everybody, friends, only me. What friends may know as well is in the row 'room:for-friends' ({ scenes, room }), which only they get;
-- 'scenes' says nothing about it. Friends of a house: whom its owner invited, who invited them, and whoever the owner ticked ('room:my-friends': { yes, no }).
create or replace function public.is_friend(w uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.worlds h join public.members o on o.user_id = h.owner join public.members me on me.user_id = auth.uid()
    left join public.site f on f.world = h.id and f.id = 'room:my-friends'
    where h.id = w and case when h.owner = me.user_id then true
      when coalesce(f.data -> 'yes' @> to_jsonb(me.user_id::text), false) then true
      when coalesce(f.data -> 'no' @> to_jsonb(me.user_id::text), false) then false
      else coalesce(me.invited_by = o.user_id, false) or coalesce(o.invited_by = me.user_id, false) end)
$$;
-- The scenes as whoever asks may know them.
create or replace function public.scenes_seen(w uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select data -> 'scenes' from public.site where world = w and id = 'room:for-friends' and jsonb_typeof(data -> 'scenes') = 'object' and public.is_friend(w)),
    (select data from public.site where world = w and id = 'scenes'), '{}'::jsonb)
$$;
create or replace function public.scene_open(w uuid, s text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when s in ('home', 'garden', 'studio', 'office')
    then not coalesce(public.scenes_seen(w) -> 'hidden' @> to_jsonb(s), false)
    else coalesce(public.scenes_seen(w) -> 'list' @> jsonb_build_array(jsonb_build_object('id', s)), false) end
$$;
-- Which scene a piece of furniture is in: 'books' the house, '<scene>:books' an added scene (js/content.js: placeOf does the same).
create or replace function public.scene_of(o text) returns text
language sql immutable set search_path = '' as $$
  select case when o ~ '^[a-z0-9]{4,16}:' then split_part(o, ':', 1)
    when split_part(o, '/', 1) in ('sewing', 'gallery', 'model', 'seal', 'jewelry', 'collection') or o like 'item-studio-%' then 'studio'
    when split_part(o, '/', 1) = 'office' or o like 'item-office-%' then 'office'
    when split_part(o, '/', 1) = 'garden' or o like 'item-garden-%' then 'garden'
    else 'home' end
$$;
-- A single piece may be for friends or only for its owner too ('shut' in the scenes): the bookcase with all its shelves, the calendar.
create or replace function public.object_open(w uuid, o text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.scene_open(w, public.scene_of(o)) and not coalesce(public.scenes_seen(w) -> 'shut' @> to_jsonb(split_part(o, '/', 1)), false)
$$;
create or replace function public.calendar_open(w uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select not coalesce(public.scenes_seen(w) -> 'shut' @> '"calendar"'::jsonb, false) $$;
-- A thing may lie in another thing, as deep as its owner likes: the outermost place counts.
create or replace function public.thing_open(w uuid, p text) returns boolean
language sql stable security definer set search_path = '' as $$
  with recursive up (at, n) as (
    select p, 0 union all select t.parent, up.n + 1 from up join public.things t on t.world = w and t.id = up.at where up.at like 't-%' and up.n < 30)
  select coalesce((select public.object_open(w, at) from up order by n desc limit 1), true)
$$;
create or replace function public.site_open(w uuid, topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when topic in ('scenes-private', 'inbox') then false
    when topic = 'room:for-friends' then public.is_friend(w)
    when topic = 'house' then public.scene_open(w, 'home')
    when topic = 'room' then public.scene_open(w, 'home') and public.scene_open(w, 'garden') and public.scene_open(w, 'studio') and public.scene_open(w, 'office')
      and coalesce(public.scenes_seen(w) -> 'shut', '[]'::jsonb) = '[]'::jsonb
    when topic like 'house:%' or topic like 'room:%' then public.scene_open(w, split_part(topic, ':', 2))
    else true end
$$;

-- A post visitors may read. Comments under a post are notes with scene 'post|<post id>' (or 'post|<post id>|<comment it answers>').
create or replace function public.post_open(w uuid, p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.posts where world = w and id = p and data -> 'draft' is distinct from 'true'::jsonb
    and public.object_open(w, coalesce(data ->> 'object', '')))
$$;

-- ---------- sticky notes, replies to ideas, comments under posts ----------
create table if not exists public.notes (
  id text primary key,
  world uuid not null references public.worlds (id) on delete cascade,
  author uuid not null default auth.uid() references public.members (user_id) on delete cascade,
  text text not null check (char_length(text) between 1 and 280),
  color text check (char_length(color) <= 20), scene text check (char_length(scene) <= 200),
  pos jsonb check (pg_column_size(pos) < 500), normal jsonb check (pg_column_size(normal) < 500),
  created_at timestamptz not null default now(),
  found boolean not null default false, read boolean not null default false, published boolean not null default false
);
create index if not exists notes_world on public.notes (world, created_at);
create index if not exists notes_author on public.notes (author);
-- Answers to a sticky note are notes with scene 'note|<note id>'. They are read by whoever may read that note.
create or replace function public.note_open(w uuid, p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.notes where world = w and id = p and coalesce(scene, '') not like '%|%'
    and (author = auth.uid() or (published and (scene is null or public.scene_open(w, scene)))))
$$;

-- ---------- likes ----------
-- item: 'post|<id>', 'idea|<id>', 'note|<id>' (sticky notes, and every reply and comment, which are notes too), 'thing|<id>', 'photo|<piece>' (a photo on show in the
-- house, as its piece is called elsewhere: 'item-…' or '<scene>:item-…'); in the plaza, without a house: 'card|<id>', 'line|<id>', 'offer|<id>'. One for each person.
create table if not exists public.likes (
  world uuid references public.worlds (id) on delete cascade, item text not null check (char_length(item) between 3 and 200),
  member uuid not null references public.members (user_id) on delete cascade, created_at timestamptz not null default now());
create unique index if not exists likes_once on public.likes (item, member, coalesce(world, '00000000-0000-0000-0000-000000000000'::uuid));
create index if not exists likes_member on public.likes (member, created_at);
alter table public.likes enable row level security; revoke all on public.likes from anon, authenticated; -- only through the functions
-- May whoever asks see it? Then they may like it and read what is written under it.
create or replace function public.item_open(w uuid, i text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare k text := split_part(i, '|', 1); ref text := split_part(i, '|', 2); me uuid := auth.uid(); own boolean; n public.notes; s text; pid text;
begin
  if w is null then
    if not public.in_plaza() then return false; end if;
    if k = 'card' then return exists (select 1 from public.plaza_things t where t.id::text = ref and public.plaza_open(t) and not public.plaza_apart(t.member, me)); end if;
    if k = 'line' then return exists (select 1 from public.plaza_lines l join public.plaza_things t on t.id = l.thing where l.id::text = ref and public.plaza_open(t) and not public.plaza_apart(t.member, me) and not public.plaza_apart(l.member, me)); end if;
    return k = 'offer' and exists (select 1 from public.plaza_offers o join public.plaza_people p on p.member = o.member and not p.barred where o.id::text = ref and o.gone_at is null and not public.plaza_apart(o.member, me));
  end if;
  own := exists (select 1 from public.worlds where id = w and owner = me);
  if k = 'post' then return public.post_open(w, ref) or (own and exists (select 1 from public.posts where world = w and id = ref)); end if;
  if k = 'idea' then return exists (select 1 from public.ideas where world = w and id = ref) and (own or public.scene_open(w, 'home')); end if;
  if k = 'thing' then return exists (select 1 from public.things where world = w and id = ref and (own or (data -> 'hidden' is distinct from 'true'::jsonb and public.thing_open(w, parent)))); end if;
  if k = 'photo' then
    if ref !~ '^([a-z0-9]{4,16}:)?item-' then return false; end if;
    s := case when ref like '%:%' then 'room:' || split_part(ref, ':', 1) else 'room' end; pid := regexp_replace(ref, '^([a-z0-9]{4,16}:)?item-', '');
    return (own or public.object_open(w, ref)) and exists (select 1 from public.site t, lateral (values (t.data -> 'added'), (t.data -> 'garden' -> 'added'), (t.data -> 'studio' -> 'added'), (t.data -> 'office' -> 'added')) a (list),
      lateral jsonb_array_elements(case when jsonb_typeof(a.list) = 'array' then a.list else '[]' end) e where t.world = w and t.id = s and e ->> 'id' = pid and jsonb_typeof(e -> 'photo') = 'object');
  end if;
  if k <> 'note' then return false; end if;
  select * into n from public.notes where world = w and id = ref;
  if n.id is null then return false; end if;
  if own or n.author = me then return true; end if;
  if coalesce(n.scene, '') not like '%|%' then return n.published and (n.scene is null or public.scene_open(w, n.scene)); end if;
  if n.scene like 'idea|%' then return n.published; end if;
  if n.scene like 'note|%' then return public.note_open(w, split_part(n.scene, '|', 2)); end if;
  return public.item_open(w, split_part(n.scene, '|', 1) || '|' || split_part(n.scene, '|', 2)); -- under a post, a thing, a photo
end $$;
-- { item: { n, me, who: the newest names, for members } } for those that have any; items one may not see are left out.
create or replace function public.likes_of(w uuid, items text[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin return (select coalesce(jsonb_object_agg(x.item, x.v), '{}') from (
    select l.item, jsonb_build_object('n', count(*), 'me', coalesce(bool_or(l.member = auth.uid()), false), 'who', case when public.is_member() then to_jsonb((array_agg(m.name order by l.created_at desc))[1:5]) else '[]'::jsonb end) as v
    from public.likes l join public.members m on m.user_id = l.member
    where l.world is not distinct from w and l.item = any (items[1:300]) and (w is not null or not public.plaza_apart(l.member, auth.uid())) group by l.item) x
  where public.item_open(w, x.item));
end $$;
create or replace function public.like_it(w uuid, i text, yes boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member() then raise exception 'members only'; end if;
  if yes then
    if not public.item_open(w, i) or i !~ '^[a-z]+\|[^|]+$' then raise exception 'not_allowed'; end if;
    if (select count(*) from public.likes where member = auth.uid() and created_at > now() - interval '1 hour') >= 300 then raise exception 'too_many'; end if;
    insert into public.likes (world, item, member) values (w, i, auth.uid()) on conflict do nothing;
  else delete from public.likes where world is not distinct from w and item = i and member = auth.uid(); end if;
  return coalesce(public.likes_of(w, array[i]) -> i, '{"n": 0, "me": false, "who": []}');
end $$;
-- What is gone for good takes its likes along.
create or replace function public.likes_gone() returns trigger
language plpgsql security definer set search_path = '' as $$ begin delete from public.likes where item = tg_argv[0] || '|' || old.id::text; return null; end $$;
drop trigger if exists likes_gone on public.notes;
create trigger likes_gone after delete on public.notes for each row execute function public.likes_gone('note');

-- ---------- calendar ----------
create table if not exists public.availability (
  world uuid not null references public.worlds (id) on delete cascade, slot text not null check (char_length(slot) <= 20), primary key (world, slot));
create table if not exists public.bookings (
  id text primary key,
  world uuid not null references public.worlds (id) on delete cascade,
  person uuid not null default auth.uid() references public.members (user_id) on delete cascade,
  slot text not null,
  name text not null check (char_length(name) between 1 and 60),
  contact text not null check (char_length(contact) between 1 and 120),
  topic text check (char_length(topic) <= 500),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now()
);
alter table public.bookings add column if not exists answer text check (char_length(answer) <= 280); -- a few words with the yes or no
alter table public.bookings add column if not exists answered_at timestamptz;
create unique index if not exists bookings_slot on public.bookings (world, slot) where status <> 'declined'; -- one per hour

-- Everyone sees which hours are taken, never by whom.
create or replace function public.taken_slots(w uuid) returns setof text
language sql stable security definer set search_path = '' as $$
  select slot from public.bookings where world = w and status <> 'declined' and public.is_member() and public.calendar_open(w)
$$;

-- ---------- shared counters: garden water, waves ----------
create table if not exists public.counters (
  world uuid not null references public.worlds (id) on delete cascade, key text not null,
  value bigint not null default 0, primary key (world, key));
-- Who waved, once a day at most: the owner of the house reads it in the messages.
create table if not exists public.waves (
  world uuid not null references public.worlds (id) on delete cascade,
  person uuid not null references public.members (user_id) on delete cascade,
  day date not null, at timestamptz not null default now(), primary key (world, person, day));
create or replace function public.bump_counter(w uuid, k text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  if not public.is_member() then raise exception 'members only'; end if;
  if k not in ('water', 'waves') then raise exception 'unknown counter'; end if;
  if k = 'waves' then
    if public.owns_world(w) then return coalesce((select value from public.counters where world = w and key = k), 0); end if; -- waving at myself
    insert into public.waves (world, person, day) values (w, auth.uid(), (now() at time zone 'utc')::date) on conflict (world, person, day) do update set at = now();
  end if;
  insert into public.counters as c (world, key, value) values (w, k, 1)
    on conflict (world, key) do update set value = c.value + 1 returning value into v;
  return v;
end $$;

-- ---------- feedback about 串门 itself: members write, the admin answers ----------
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  author uuid not null default auth.uid() references public.members (user_id) on delete cascade,
  kind text not null check (kind in ('idea', 'bug', 'praise', 'other')),
  text text not null check (char_length(btrim(text)) between 1 and 1000),
  page text check (char_length(page) <= 200),            -- where they were, and on what kind of device
  created_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new', 'planned', 'done', 'no')),
  answer text check (char_length(answer) <= 500), answered_at timestamptz
);

-- ---------- how it all goes: only days and counts, never what somebody wrote or looked at inside a house ----------
-- One row for every person, house and day. times: how often, with at least half an hour between two visits.
create table if not exists public.visits (
  world uuid not null references public.worlds (id) on delete cascade,
  person uuid not null references public.members (user_id) on delete cascade,
  day date not null, times int not null default 1, last_at timestamptz not null default now(), primary key (world, person, day));
create index if not exists visits_person on public.visits (person, day);
create or replace function public.came(w uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member() or not exists (select 1 from public.worlds where id = w) then return; end if;
  insert into public.visits as v (world, person, day) values (w, auth.uid(), (now() at time zone 'utc')::date)
    on conflict (world, person, day) do update set times = v.times + 1, last_at = now() where v.last_at < now() - interval '30 minutes';
end $$;
-- Buttons for things that do not exist yet: who would like them.
create table if not exists public.wants (
  person uuid not null default auth.uid() references public.members (user_id) on delete cascade,
  what text not null check (what in ('subscribe', 'hire')), at timestamptz not null default now(), primary key (person, what));

-- Which buttons are used (js/clicks.js): per member and day, was it on the screen and how often was it tapped. Only the interface's own words, never
-- what somebody wrote or which thing they opened. Nobody reads the rows; the admin gets counts without names (taps_report). Gone after half a year.
create table if not exists public.taps (
  person uuid not null references public.members (user_id) on delete cascade, day date not null,
  area text not null check (char_length(area) between 1 and 20), name text not null check (char_length(name) between 1 and 60),
  taps int not null default 0, primary key (person, day, area, name));
create index if not exists taps_day on public.taps (day);
create or replace function public.tapped(list jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare d date := (now() at time zone 'utc')::date;
begin
  if not public.is_member() or jsonb_typeof(list) is distinct from 'array' or jsonb_array_length(list) > 100 then return; end if;
  if (select count(*) from public.taps where person = auth.uid() and day = d) > 600 then return; end if;
  insert into public.taps as t (person, day, area, name, taps)
    select auth.uid(), d, x.area, x.name, least(sum(greatest(x.taps, 0)), 500) from jsonb_to_recordset(list) as x (area text, name text, taps int)
    where char_length(x.area) between 1 and 20 and char_length(x.name) between 1 and 60 group by x.area, x.name
    on conflict (person, day, area, name) do update set taps = least(t.taps + excluded.taps, 5000);
end $$;
-- saw, used: how many members; again: how many tapped it on two days or more. week: the last 7 days, before: the 7 days before, month: the last 28. Without the admin.
create or replace function public.taps_report() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare d date := (now() at time zone 'utc')::date; r jsonb;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  delete from public.taps where day < d - 182;
  select jsonb_object_agg(s.k, coalesce((select jsonb_agg(to_jsonb(q)) from (
      select p.area, p.name, count(*) as saw, count(*) filter (where p.taps > 0) as used, count(*) filter (where p.days > 1) as again, sum(p.taps) as taps from (
        select t.person, t.area, t.name, sum(t.taps) as taps, count(*) filter (where t.taps > 0) as days from public.taps t join public.members m on m.user_id = t.person and not m.is_admin
        where t.day > d - s.a and t.day <= d - s.b group by t.person, t.area, t.name) p group by p.area, p.name) q), '[]')) into r
    from (values ('week', 7, 0), ('before', 14, 7), ('month', 28, 0)) s (k, a, b);
  return r || jsonb_build_object('today', d,
    'people_week', (select count(distinct t.person) from public.taps t join public.members m on m.user_id = t.person and not m.is_admin where t.day > d - 7),
    'people_month', (select count(distinct t.person) from public.taps t join public.members m on m.user_id = t.person and not m.is_admin where t.day > d - 28));
end $$;

-- For the admin: one line per member, the last weeks day by day, and what the AI cost (js/admin/numbers.js makes the page of it).
-- back1, back4: came back in the days 7 to 13, and 22 to 28, after joining. AI in millionths of a dollar.
create or replace function public.numbers() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return jsonb_build_object('today', (now() at time zone 'utc')::date, 'cap', public.ai_cap(), 'member_invites', (select value from public.settings where key = 'member_invites'),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', m.user_id, 'name', m.name, 'admin', m.is_admin, 'joined', j.d, 'cap', public.ai_cap_of(m.user_id),
        'ai_now', (select coalesce(sum(a.used), 0) from public.ai_usage a where a.member = m.user_id and a.month = date_trunc('month', now() at time zone 'utc')::date),
        'house', m.is_admin or exists (select 1 from public.site s where s.world = w.id and s.id = 'house'),
        'stories', (select count(*) from public.posts p where p.world = w.id and p.data -> 'draft' is distinct from 'true'::jsonb) + (select count(*) from public.things t where t.world = w.id and coalesce(t.data ->> 'text', '') <> ''),
        'houses', (select count(distinct v.world) from public.visits v where v.person = m.user_id and v.world <> w.id),
        'visits', (select coalesce(sum(v.times), 0) from public.visits v where v.person = m.user_id and v.world <> w.id),
        'guests', (select coalesce(sum(v.times), 0) from public.visits v where v.world = w.id and v.person <> m.user_id),
        'days', (select count(distinct v.day) from public.visits v where v.person = m.user_id),
        'last', (select max(v.day) from public.visits v where v.person = m.user_id),
        'back1', exists (select 1 from public.visits v where v.person = m.user_id and v.day - j.d between 7 and 13),
        'back4', exists (select 1 from public.visits v where v.person = m.user_id and v.day - j.d between 22 and 28),
        'left', (select count(*) from public.notes n where n.author = m.user_id and n.world <> w.id),
        'brought', (select count(*) from public.members b where b.invited_by = m.user_id and b.user_id <> m.user_id),
        'subscribe', exists (select 1 from public.wants x where x.person = m.user_id and x.what = 'subscribe'),
        'ai', (select coalesce(sum(a.used), 0) from public.ai_usage a where a.member = m.user_id)) order by m.created_at), '[]')
      from public.members m join public.worlds w on w.owner = m.user_id cross join lateral (select (m.created_at at time zone 'utc')::date as d) j),
    'days', (select jsonb_agg(jsonb_build_object('day', g.d::date,
        'people', (select count(distinct v.person) from public.visits v where v.day = g.d::date),
        'visits', (select coalesce(sum(v.times), 0) from public.visits v join public.worlds w on w.id = v.world where v.day = g.d::date and w.owner <> v.person),
        'joined', (select count(*) from public.members m where (m.created_at at time zone 'utc')::date = g.d::date)) order by g.d desc)
      from generate_series((now() at time zone 'utc')::date - 27, (now() at time zone 'utc')::date, interval '1 day') g (d)),
    'ai', (select coalesce(jsonb_object_agg(to_char(x.month, 'YYYY-MM'), x.used), '{}') from (select month, sum(used) as used from public.ai_usage group by month) x));
end $$;

-- ---------- messages: everything somebody left in my house, and every answer to what I left anywhere ----------
-- Runs with the rights of whoever asks, so it never shows more than the rules below allow.
create or replace function public.inbox() returns jsonb
language sql stable security invoker set search_path = '' as $$
  with me as (select auth.uid() as id),
  said as (
    select n.id, case when n.scene like '%|%' then split_part(n.scene, '|', 1) else 'wall' end as kind, n.world, w.owner = me.id as here, o.name as house, a.name as who, n.text, n.created_at as at,
      n.scene, case when n.scene like '%|%' then split_part(n.scene, '|', 2) else n.id end as ref, n.found, null::text as slot, null::text as status,
      exists (select 1 from public.notes r where r.world = n.world and r.author = w.owner and r.created_at > n.created_at and (r.scene = 'note|' || n.id
        or (n.scene like 'note|%' and r.scene = n.scene)
        or (n.scene like '%|%' and split_part(r.scene, '|', 2) = split_part(n.scene, '|', 2) and split_part(r.scene, '|', 3) in (n.id, nullif(split_part(n.scene, '|', 3), ''))))) as answered
    from me, public.notes n join public.worlds w on w.id = n.world join public.members a on a.user_id = n.author join public.members o on o.user_id = w.owner
    where n.author <> me.id and (w.owner = me.id or exists (select 1 from public.notes m where m.author = me.id and m.world = n.world and m.created_at < n.created_at and (
      n.scene = 'note|' || m.id or (n.scene like 'note|%' and m.scene = n.scene)
      or (split_part(n.scene, '|', 1) in ('post', 'idea', 'thing', 'photo') and m.scene like split_part(n.scene, '|', 1) || '|%' and split_part(m.scene, '|', 2) = split_part(n.scene, '|', 2)
        and (n.author = w.owner or split_part(n.scene, '|', 3) in (m.id, nullif(split_part(m.scene, '|', 3), '')))))))
    union all
    select b.id, 'booking', b.world, w.owner = me.id, o.name, case when w.owner = me.id then b.name else o.name end, case when w.owner = me.id then b.topic else b.answer end,
      case when w.owner = me.id then b.created_at else b.answered_at end, null, b.id, true, b.slot, b.status, b.status <> 'pending'
    from me, public.bookings b join public.worlds w on w.id = b.world join public.members o on o.user_id = w.owner
    where (w.owner = me.id and b.person <> me.id) or (b.person = me.id and w.owner <> me.id and b.status <> 'pending' and b.answered_at is not null)
    union all
    select 'wave-' || v.person || '-' || v.day, 'wave', v.world, true, null, a.name, null, v.at, null, null, true, null, null, true
    from me, public.waves v join public.worlds w on w.id = v.world join public.members a on a.user_id = v.person where w.owner = me.id
    union all
    select f.id::text, 'feedback', null, f.author <> me.id, null, a.name, case when f.author = me.id then f.answer else f.text end,
      case when f.author = me.id then f.answered_at else f.created_at end, null, f.id::text, true, null, f.status, f.answered_at is not null
    from me, public.feedback f join public.members a on a.user_id = f.author
    where (f.author <> me.id and public.is_admin()) or (f.author = me.id and f.answered_at is not null)
    order by at desc limit 200)
  select coalesce(jsonb_agg(to_jsonb(s) || jsonb_build_object(
    'object', p.data ->> 'object', 'gone', s.kind = 'post' and p.id is null or s.kind = 'idea' and i.id is null or s.kind = 'thing' and g.id is null,
    'about', left(coalesce(nullif(p.data ->> 'title', ''), p.data ->> 'text', p.data ->> 'summary', i.data ->> 'text', q.text, b.text, g.data ->> 'name'), 80)) order by s.at desc), '[]')
  from said s
    left join public.posts p on s.kind = 'post' and p.world = s.world and p.id = s.ref
    left join public.ideas i on s.kind = 'idea' and i.world = s.world and i.id = s.ref
    left join public.notes q on s.kind = 'note' and q.world = s.world and q.id = s.ref
    left join public.feedback b on s.kind = 'feedback' and b.id::text = s.ref
    left join public.things g on s.kind = 'thing' and g.world = s.world and g.id = s.ref
  where public.is_member()
$$;

-- ---------- who may use what ----------
do $$ declare t text; begin
  foreach t in array array['members','worlds','invites','posts','ideas','site','things','notes','availability','bookings','counters','waves','feedback','wants'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
grant insert, update, delete on public.posts, public.ideas, public.site, public.things, public.availability to authenticated;
grant update (name) on public.members to authenticated;                                                   -- never is_admin
grant insert (id, world, text, color, scene, pos, normal) on public.notes to authenticated;               -- author and time come from the database
grant update (color, pos, normal, found, read, published) on public.notes to authenticated;               -- never what somebody wrote
grant delete on public.notes, public.bookings to authenticated;
grant insert (id, world, slot, name, contact, topic) on public.bookings to authenticated;
grant update (status, answer, answered_at) on public.bookings to authenticated;
grant insert (kind, text, page) on public.feedback to authenticated;
grant update (status, answer, answered_at) on public.feedback to authenticated;
grant delete on public.feedback to authenticated;
grant insert (what) on public.wants to authenticated;
alter table public.taps enable row level security; revoke all on public.taps from anon, authenticated;
alter table public.visits enable row level security; alter table public.settings enable row level security; -- no table for anybody, only through functions
revoke all on public.visits, public.settings from anon, authenticated;

do $$ declare f text; begin
  foreach f in array array['is_member()','is_admin()','owns_world(uuid)','is_friend(uuid)','scenes_seen(uuid)','object_open(uuid, text)','calendar_open(uuid)','scene_open(uuid, text)','scene_of(text)','thing_open(uuid, text)','site_open(uuid, text)','post_open(uuid, text)','note_open(uuid, text)','inbox()','join_village(text, text)','new_invite(int)','my_invite()','set_member_invites(int)','came(uuid)','numbers()','tapped(jsonb)','taps_report()','taken_slots(uuid)','bump_counter(uuid, text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

drop policy if exists "read" on public.members;
create policy "read" on public.members for select to authenticated using (public.is_member());
drop policy if exists "rename" on public.members;
create policy "rename" on public.members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "read" on public.worlds;
create policy "read" on public.worlds for select to authenticated using (public.is_member());
drop policy if exists "read" on public.invites;
create policy "read" on public.invites for select to authenticated using (public.is_admin());

drop policy if exists "read" on public.posts;
create policy "read" on public.posts for select to authenticated
  using (public.owns_world(world) or (public.is_member() and data -> 'draft' is distinct from 'true'::jsonb and public.object_open(world, coalesce(data ->> 'object', ''))));
drop policy if exists "read" on public.things;
create policy "read" on public.things for select to authenticated
  using (public.owns_world(world) or (public.is_member() and data -> 'hidden' is distinct from 'true'::jsonb and public.thing_open(world, parent)));
drop policy if exists "read" on public.site;
create policy "read" on public.site for select to authenticated using (public.owns_world(world) or (public.is_member() and public.site_open(world, id)));
do $$ declare t text; begin
  foreach t in array array['ideas','counters'] loop
    execute format('drop policy if exists "read" on public.%I', t);
    execute format('create policy "read" on public.%I for select to authenticated using (public.is_member())', t);
  end loop;
  foreach t in array array['posts','ideas','site','things','availability'] loop
    execute format('drop policy if exists "write" on public.%I', t);
    execute format('create policy "write" on public.%I for all to authenticated using (public.owns_world(world)) with check (public.owns_world(world))', t);
  end loop;
end $$;

drop policy if exists "read" on public.availability;
create policy "read" on public.availability for select to authenticated using (public.owns_world(world) or (public.is_member() and public.calendar_open(world)));

drop policy if exists "read" on public.notes;
create policy "read" on public.notes for select to authenticated
  using (public.owns_world(world) or author = auth.uid()
    or (published and public.is_member() and scene not like 'post|%' and scene not like 'note|%' and (scene like 'idea|%' or public.scene_open(world, scene)))
    or (published and public.is_member() and scene is null)
    or (scene like 'note|%' and public.is_member() and public.note_open(world, split_part(scene, '|', 2)))
    or (scene like 'post|%' and public.is_member() and public.post_open(world, split_part(scene, '|', 2)))
    or (scene ~ '^(thing|photo)[|]' and public.is_member() and public.item_open(world, split_part(scene, '|', 1) || '|' || split_part(scene, '|', 2))));
drop policy if exists "add" on public.notes;
create policy "add" on public.notes for insert to authenticated with check (public.is_member() and author = auth.uid());
drop policy if exists "manage" on public.notes;
create policy "manage" on public.notes for update to authenticated using (public.owns_world(world)) with check (public.owns_world(world));
drop policy if exists "delete" on public.notes;
create policy "delete" on public.notes for delete to authenticated using (public.owns_world(world) or author = auth.uid());

drop policy if exists "read" on public.waves;
create policy "read" on public.waves for select to authenticated using (public.owns_world(world) or person = auth.uid());
drop policy if exists "read" on public.wants;
create policy "read" on public.wants for select to authenticated using (person = auth.uid());
drop policy if exists "add" on public.wants;
create policy "add" on public.wants for insert to authenticated with check (public.is_member() and person = auth.uid());
drop policy if exists "read" on public.feedback;
create policy "read" on public.feedback for select to authenticated using (public.is_member() and (author = auth.uid() or public.is_admin()));
drop policy if exists "add" on public.feedback;
create policy "add" on public.feedback for insert to authenticated with check (public.is_member() and author = auth.uid());
drop policy if exists "answer" on public.feedback;
create policy "answer" on public.feedback for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "delete" on public.feedback;
create policy "delete" on public.feedback for delete to authenticated using (author = auth.uid() or public.is_admin());

drop policy if exists "read" on public.bookings;
create policy "read" on public.bookings for select to authenticated using (public.owns_world(world) or person = auth.uid());
drop policy if exists "add" on public.bookings;
create policy "add" on public.bookings for insert to authenticated with check (public.is_member() and person = auth.uid()
  and exists (select 1 from public.availability a where a.world = bookings.world and a.slot = bookings.slot) and public.calendar_open(world));
drop policy if exists "manage" on public.bookings;
create policy "manage" on public.bookings for update to authenticated using (public.owns_world(world)) with check (public.owns_world(world));
drop policy if exists "delete" on public.bookings;
create policy "delete" on public.bookings for delete to authenticated using (public.owns_world(world));

-- ---------- photos, audio, video: private; members, and visitors for what is open ("media visit" below) ----------
-- Each person has a folder named after their user id. 150 MB per person keeps six people inside the free 1 GB.
create or replace function public.my_media_bytes() returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum((metadata ->> 'size')::bigint), 0)::bigint from storage.objects where bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text
$$;
revoke execute on function public.my_media_bytes() from public, anon;
grant execute on function public.my_media_bytes() to authenticated;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('media', 'media', false, 26214400, array['image/*', 'audio/*', 'video/*'])
  on conflict (id) do update set public = false, file_size_limit = 26214400, allowed_mime_types = array['image/*', 'audio/*', 'video/*'];
drop policy if exists "media read" on storage.objects;
create policy "media read" on storage.objects for select to authenticated using (bucket_id = 'media' and public.is_member());
drop policy if exists "media add" on storage.objects;
create policy "media add" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_member() and (storage.foldername(name))[1] = auth.uid()::text and public.my_media_bytes() < 157286400);
drop policy if exists "media delete" on storage.objects;
create policy "media delete" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- visitors without an account ----------
-- They get no table at all, only what this function hands out: the open part of one house, and only to somebody who has its link
-- (house ids cannot be guessed or listed) or a valid invite code, which leads to the house of whoever sent it. Private scenes, drafts, sticky
-- notes, replies to ideas, bookings and the list of members are never in it. It writes nothing.
create or replace function public.visit(p_world uuid, p_code text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  with here as (
    select w.id, w.owner, m.name, m.is_admin from public.worlds w join public.members m on m.user_id = w.owner
    where w.id = p_world or (p_world is null and exists (select 1 from public.invites i where i.code = upper(btrim(p_code)) and i.uses_left > 0 and (i.by = w.owner or (i.by is null and m.is_admin))))
    order by w.created_at limit 1)
  select jsonb_build_object('id', h.id, 'owner', h.owner, 'name', h.name, 'admin', h.is_admin,
    'posts', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'data', p.data) order by p.id), '[]') from public.posts p where p.world = h.id and public.post_open(h.id, p.id)),
    'ideas', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'data', i.data) order by i.id), '[]') from public.ideas i where i.world = h.id and public.scene_open(h.id, 'home')),
    'things', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'parent', t.parent, 'data', t.data, 'created_at', t.created_at)), '[]') from public.things t
      where t.world = h.id and t.data -> 'hidden' is distinct from 'true'::jsonb and public.thing_open(h.id, t.parent)),
    'site', (select coalesce(jsonb_object_agg(s.id, s.data), '{}') from public.site s where s.world = h.id and public.site_open(h.id, s.id)
      and (s.id in ('site', 'scenes', 'room', 'room-open', 'house') or s.id like 'room:%' or s.id like 'house:%')),
    'comments', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'text', n.text, 'scene', n.scene, 'author', a.name, 'byOwner', n.author = h.owner, 'created_at', n.created_at) order by n.created_at), '[]')
      from public.notes n join public.members a on a.user_id = n.author where n.world = h.id and n.scene ~ '^(post|thing|photo)[|]' and public.item_open(h.id, split_part(n.scene, '|', 1) || '|' || split_part(n.scene, '|', 2))),
    'avail', (select coalesce(jsonb_agg(v.slot), '[]') from public.availability v where v.world = h.id and public.calendar_open(h.id)),
    'taken', (select coalesce(jsonb_agg(b.slot), '[]') from public.bookings b where b.world = h.id and b.status <> 'declined' and public.calendar_open(h.id)),
    'counters', (select coalesce(jsonb_object_agg(c.key, c.value), '{}') from public.counters c where c.world = h.id))
  from here h
$$;
revoke execute on function public.visit(uuid, text) from public;
grant execute on function public.visit(uuid, text) to anon, authenticated;

-- A file such a visitor may see: one that is used in something open. They can ask for a link to a file they know of, never for a list.
create or replace function public.media_open(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.worlds w where w.owner::text = split_part(p_name, '/', 1) and (
    exists (select 1 from public.posts p where p.world = w.id and case when strpos(p.data::text, p_name) > 0 then public.post_open(w.id, p.id) else false end)
    or exists (select 1 from public.site s where s.world = w.id and case when strpos(s.data::text, p_name) > 0
      then public.site_open(w.id, s.id) and (s.id in ('site', 'scenes', 'room', 'room-open', 'house') or s.id like 'room:%' or s.id like 'house:%') else false end)
    or exists (select 1 from public.things t where t.world = w.id and case when strpos(t.data::text, p_name) > 0
      then t.data -> 'hidden' is distinct from 'true'::jsonb and public.thing_open(w.id, t.parent) else false end)
    or exists (select 1 from public.ideas i where i.world = w.id and case when strpos(i.data::text, p_name) > 0 then public.scene_open(w.id, 'home') else false end)))
$$;
revoke execute on function public.media_open(text) from public;
grant execute on function public.media_open(text) to anon;
drop policy if exists "media visit" on storage.objects;
create policy "media visit" on storage.objects for select to anon
  using (bucket_id = 'media' and coalesce(current_setting('storage.operation', true), '') like '%sign%' and public.media_open(name));

-- ---------- 免费版 and Pro 版 (js/plan.js) ----------
-- Nothing is paid for yet: a member asks, the admin says yes. Everybody without a row is on the free plan; the admin is always Pro.
-- What each plan holds is in js/plan.js; the number of rooms and the AI allowance are enforced here too.
create table if not exists public.plans (
  member uuid primary key references public.members (user_id) on delete cascade,
  pro boolean not null default false, asked_at timestamptz, changed_at timestamptz not null default now());
alter table public.plans enable row level security;
revoke all on public.plans from anon, authenticated;
create or replace function public.is_pro(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where user_id = p and is_admin) or exists (select 1 from public.plans where member = p and pro)
$$;
create or replace function public.my_plan() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('pro', public.is_pro(auth.uid()), 'asked', exists (select 1 from public.plans where member = auth.uid() and not pro and asked_at is not null)) where public.is_member()
$$;
-- The request reaches the admin as a message (feedback), and so does the answer reach the member.
create or replace function public.ask_pro(why text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member() then raise exception 'members only'; end if;
  if public.is_pro(auth.uid()) then return public.my_plan(); end if;
  insert into public.plans as p (member, asked_at) values (auth.uid(), now()) on conflict (member) do update set asked_at = now() where p.asked_at is null;
  if found then
    insert into public.feedback (author, kind, text, page) values (auth.uid(), 'other', btrim('申请 Pro 版 · Asks for Pro' || E'\n' || left(coalesce(why, ''), 300), E' \n'), 'pro');
    insert into public.wants (person, what) values (auth.uid(), 'subscribe') on conflict do nothing;
  end if;
  return public.my_plan();
end $$;
create or replace function public.set_plan(p uuid, live boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  insert into public.plans (member, pro) values (p, live) on conflict (member) do update set pro = excluded.pro, asked_at = null, changed_at = now();
  update public.feedback set status = case when live then 'done' else 'no' end, answered_at = now(),
    answer = case when live then 'Pro 版开通了，刷新一下就能用。 · Your Pro plan is on. Reload the page.' else '这次先不开通，免费版照常用。 · Not this time. The free plan stays as it is.' end
    where author = p and page = 'pro' and answered_at is null;
  return public.is_pro(p);
end $$;
create or replace function public.plan_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return (select coalesce(jsonb_object_agg(m.user_id, jsonb_build_object('pro', public.is_pro(m.user_id), 'asked', p.asked_at is not null and not p.pro)), '{}') from public.members m left join public.plans p on p.member = m.user_id);
end $$;
-- Rooms besides the first home: 6, or 20 with Pro. Only one more than allowed is refused; a house that has more already keeps them and can still be changed.
create or replace function public.rooms_in(d jsonb) returns int
language sql immutable set search_path = '' as $$
  select count(*)::int from jsonb_array_elements(case when jsonb_typeof(d -> 'list') = 'array' then d -> 'list' else '[]' end) x where x -> 'off' is distinct from 'true'::jsonb
$$;
create or replace function public.rooms_fit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int := public.rooms_in(new.data); had int := 0;
begin
  if n <= 6 then return new; end if;
  select public.rooms_in(data) into had from public.site where world = new.world and id = new.id;
  if n > coalesce(had, 0) and n > (case when public.is_pro((select owner from public.worlds where id = new.world)) then 20 else 6 end) then raise exception 'too many rooms'; end if;
  return new;
end $$;
drop trigger if exists rooms_fit on public.site;
create trigger rooms_fit before insert or update on public.site for each row when (new.id = 'scenes-private') execute function public.rooms_fit();
revoke execute on function public.is_pro(uuid), public.my_plan(), public.ask_pro(text), public.set_plan(uuid, boolean), public.plan_list(), public.rooms_in(jsonb), public.rooms_fit() from public, anon, authenticated;
grant execute on function public.my_plan(), public.ask_pro(text), public.set_plan(uuid, boolean), public.plan_list() to authenticated;

-- ---------- AI allowance: what every member may spend of the admin's Anthropic credit in a month ----------
-- In millionths of a US dollar; months start on the 1st, UTC. Only the server function (read-room) writes it: it takes an estimate
-- before it asks the AI (ai_take: null when there is not enough left) and corrects it to the real cost afterwards (ai_settle).
create table if not exists public.ai_usage (
  member uuid not null references public.members (user_id) on delete cascade, month date not null,
  used bigint not null default 0 check (used >= 0), primary key (member, month));
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;
create or replace function public.ai_cap() returns bigint language sql immutable set search_path = '' as $$ select 1000000::bigint $$; -- 1 dollar, for everybody the admin gave no other limit
create table if not exists public.ai_caps (member uuid primary key references public.members (user_id) on delete cascade, cap bigint not null check (cap between 0 and 100000000));
alter table public.ai_caps enable row level security;
revoke all on public.ai_caps from anon, authenticated;
create or replace function public.ai_cap_of(p uuid) returns bigint
language sql stable security definer set search_path = '' as $$ select coalesce((select cap from public.ai_caps where member = p), case when public.is_pro(p) then 5000000 else public.ai_cap() end) $$; -- 5 dollars with Pro
-- The admin sets the limit of one person, in dollars a month; null: the usual one again.
create or replace function public.set_ai_cap(p uuid, dollars numeric) returns bigint
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  if dollars is null then delete from public.ai_caps where member = p;
  else insert into public.ai_caps values (p, round(least(greatest(dollars, 0), 100) * 1000000)) on conflict (member) do update set cap = excluded.cap; end if;
  return public.ai_cap_of(p);
end $$;
create or replace function public.ai_left() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('cap', public.ai_cap_of(auth.uid()), 'used', coalesce((select used from public.ai_usage where member = auth.uid() and month = date_trunc('month', now() at time zone 'utc')::date), 0))
  where public.is_member()
$$;
create or replace function public.ai_take(p_member uuid, p_amount bigint) returns date
language plpgsql security definer set search_path = '' as $$
declare m date := date_trunc('month', now() at time zone 'utc')::date; got date;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'bad amount'; end if;
  insert into public.ai_usage (member, month) values (p_member, m) on conflict do nothing;
  update public.ai_usage set used = used + p_amount where member = p_member and month = m and used + p_amount <= public.ai_cap_of(p_member) returning month into got;
  return got;
end $$;
create or replace function public.ai_settle(p_member uuid, p_month date, p_change bigint) returns void
language sql security definer set search_path = '' as $$
  update public.ai_usage set used = greatest(used + p_change, 0) where member = p_member and month = p_month
$$;
revoke execute on function public.ai_cap(), public.ai_cap_of(uuid), public.set_ai_cap(uuid, numeric), public.ai_left(), public.ai_take(uuid, bigint), public.ai_settle(uuid, date, bigint) from public, anon, authenticated;
grant execute on function public.ai_left(), public.set_ai_cap(uuid, numeric) to authenticated;
grant execute on function public.ai_take(uuid, bigint), public.ai_settle(uuid, date, bigint) to service_role;

-- ---------- the plaza (js/plaza.js): one place for all members who say they are 18 or older ----------
-- Nobody reads or writes these tables themselves, only through the functions here and further down. barred: the admin asked them to leave.
create table if not exists public.plaza_people (member uuid primary key references public.members (user_id) on delete cascade, since timestamptz not null default now(), barred boolean not null default false);
alter table public.plaza_people enable row level security;
revoke all on public.plaza_people from anon, authenticated;
create or replace function public.in_plaza() returns boolean
language sql stable security definer set search_path = '' as $$ select public.is_member() and exists (select 1 from public.plaza_people where member = auth.uid() and not barred) $$;
revoke execute on function public.in_plaza() from public, anon;
grant execute on function public.in_plaza() to authenticated;

-- ---------- people who are here at the same time (js/live.js) ----------
-- Two kinds of private live channels, for open scenes only; nothing that is said is kept in a table:
--   place:<house>:<scene>          who is here (presence); everybody who may see the scene
--   by:<house>:<scene>:<person>    what this person does and says; only they can send on it, so nobody can speak as somebody else
-- The plaza has the same two, with 'plaza' in the place of the house, for whoever is in it.
create or replace function public.live_open(t text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when t ~ '^(place:[0-9a-f-]{36}:[a-z0-9]{1,16}|by:[0-9a-f-]{36}:[a-z0-9]{1,16}:[0-9a-f-]{36})$'
    then exists (select 1 from public.worlds where id::text = split_part(t, ':', 2) and public.scene_open(id, split_part(t, ':', 3)))
    when t ~ '^(place:plaza:square|by:plaza:square:[0-9a-f-]{36})$' then public.in_plaza() else false end
$$;
create or replace function public.live_mine(t text) returns boolean
language sql stable security definer set search_path = '' as $$
  select t like 'by:%' and split_part(t, ':', 4) = auth.uid()::text and public.is_member() and public.live_open(t)
$$;
-- The name of somebody whose id one has met in a channel.
create or replace function public.person_name(p uuid) returns text
language sql stable security definer set search_path = '' as $$ select name from public.members where user_id = p $$;
revoke execute on function public.live_open(text), public.live_mine(text), public.person_name(uuid) from public;
grant execute on function public.live_open(text), public.live_mine(text), public.person_name(uuid) to anon, authenticated;
drop policy if exists "live listen" on realtime.messages;
create policy "live listen" on realtime.messages for select to anon, authenticated using (public.live_open(realtime.topic()));
drop policy if exists "live here" on realtime.messages;
create policy "live here" on realtime.messages for insert to anon, authenticated
  with check (extension = 'presence' and realtime.topic() like 'place:%' and public.live_open(realtime.topic()));
drop policy if exists "live speak" on realtime.messages;
create policy "live speak" on realtime.messages for insert to authenticated
  with check (extension = 'broadcast' and public.live_mine(realtime.topic()));

-- ---------- presents (js/gift.js) ----------
-- Nobody reads or writes the table itself. give: a member, to the house of somebody else; at most 100 a day, and no more than 60 may wait at one
-- door. my_gifts: what waits at mine. take_gift: unwrapped, so it is gone from here; what is in it lives in my own room or album from then on.
create table if not exists public.gifts (
  id uuid primary key default gen_random_uuid(), world uuid not null references public.worlds (id) on delete cascade, giver uuid not null references public.members (user_id) on delete cascade,
  data jsonb not null check (octet_length(data::text) < 400000), card text not null default '' check (char_length(card) <= 200), created_at timestamptz not null default now());
create index if not exists gifts_world on public.gifts (world);
create index if not exists gifts_giver on public.gifts (giver, created_at);
-- How many somebody gave today, also when they were taken already.
create table if not exists public.gifts_given (giver uuid not null references public.members (user_id) on delete cascade, day date not null, n int not null default 0, primary key (giver, day));
alter table public.gifts enable row level security;
alter table public.gifts_given enable row level security;
revoke all on public.gifts, public.gifts_given from anon, authenticated;
create or replace function public.give(w uuid, d jsonb, c text) returns void
language plpgsql security definer set search_path = '' as $$
declare today int;
begin
  if not public.is_member() or public.owns_world(w) or not exists (select 1 from public.worlds where id = w) then raise exception 'not_allowed'; end if;
  if jsonb_typeof(d) is distinct from 'object' then raise exception 'bad_gift'; end if;
  insert into public.gifts_given as g (giver, day, n) values (auth.uid(), (now() at time zone 'utc')::date, 1) on conflict (giver, day) do update set n = g.n + 1 returning n into today;
  if today > 100 then raise exception 'too_many'; end if;
  perform pg_advisory_xact_lock(hashtext('gifts' || w::text));
  if (select count(*) from public.gifts where world = w) >= 60 then raise exception 'door_full'; end if;
  insert into public.gifts (world, giver, data, card) values (w, auth.uid(), d, left(coalesce(c, ''), 200));
end $$;
create or replace function public.my_gifts() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'data', g.data, 'card', g.card, 'giver', m.name, 'at', g.created_at) order by g.created_at), '[]')
  from public.gifts g join public.worlds w on w.id = g.world and w.owner = auth.uid() join public.members m on m.user_id = g.giver
$$;
create or replace function public.take_gift(g uuid) returns void
language sql security definer set search_path = '' as $$ delete from public.gifts where id = g and public.owns_world(world) $$;
revoke execute on function public.give(uuid, jsonb, text), public.my_gifts(), public.take_gift(uuid) from public, anon;
grant execute on function public.give(uuid, jsonb, text), public.my_gifts(), public.take_gift(uuid) to authenticated;

-- ---------- the owner's day (js/schedule.js) ----------
-- Their whole timetable is the topic 'room:my-days', which site_open gives to nobody else. Whoever visits learns only what holds now:
-- { act, text }, or { hidden: true } when that is in a private place; null: they never changed it, the usual day holds.
create or replace function public.day_now(w uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d jsonb; z text; n timestamp; l jsonb; x jsonb; a text;
begin
  select data into d from public.site where world = w and id = 'room:my-days';
  if d is null then return null; end if;
  if d -> 'now' ->> 'act' is not null and (coalesce(jsonb_typeof(d -> 'now' -> 'until'), 'null') <> 'number' or (d -> 'now' ->> 'until')::numeric > extract(epoch from now()) * 1000) then
    x := d -> 'now';
  else
    select data ->> 'timezone' into z from public.site where world = w and id = 'site';
    begin n := now() at time zone coalesce(z, 'America/Los_Angeles'); exception when others then n := now() at time zone 'America/Los_Angeles'; end;
    l := case when extract(isodow from n) > 5 then d -> 'weekend' else d -> 'week' end;
    if jsonb_typeof(l) is distinct from 'array' then return null; end if;
    select e into x from jsonb_array_elements(l) e order by (e ->> 'at' <= to_char(n, 'HH24:MI')) desc, e ->> 'at' desc limit 1;
  end if;
  a := x ->> 'act'; if a is null then return null; end if;
  if not public.scene_open(w, case when a in ('garden', 'studio', 'office') then a else 'home' end) then return '{"hidden": true}'; end if;
  return jsonb_build_object('act', a, 'text', left(coalesce(x ->> 'text', ''), 24));
end $$;
revoke execute on function public.day_now(uuid) from public;
grant execute on function public.day_now(uuid) to anon, authenticated;

-- ---------- what stands in the plaza, and private talks there ----------
-- place: 'square', a thing somebody put up, 3 for each member · 'give', a card on the Give & Gain board (title: can give, text: looking for), 5 each,
-- gone after 30 days unless renewed · 'center', a notice in the community center, only the admin · 'tree', a card on the big tree, 3 each: words (body), a photo (piece.photo). Taken away: kept 7 days (gone_at), so it can come back.
create table if not exists public.plaza_things (
  id uuid primary key default gen_random_uuid(), member uuid not null references public.members (user_id) on delete cascade,
  place text not null check (place in ('square', 'give', 'center', 'tree')), x real not null default 0, z real not null default 0, r real not null default 0,
  piece jsonb not null default '{}' check (jsonb_typeof(piece) = 'object' and octet_length(piece::text) <= 120000),
  kind text check (kind in ('event', 'shop', 'words', 'board')), title text not null default '' check (char_length(title) <= 200),
  body text not null default '' check (char_length(body) <= 600), link text not null default '' check (link = '' or (char_length(link) <= 300 and link ~* '^https?://[^\s<>"]+$')),
  created_at timestamptz not null default now(), changed_at timestamptz not null default now(), until timestamptz, gone_at timestamptz, gone_by uuid);
create index if not exists plaza_things_member on public.plaza_things (member);
alter table public.plaza_things drop constraint if exists plaza_things_place_check;
alter table public.plaza_things add constraint plaza_things_place_check check (place in ('square', 'give', 'center', 'tree'));
-- What anybody writes on a board somebody put up (kind 'board'), and comments under everything else that is put up.
create table if not exists public.plaza_lines (id uuid primary key default gen_random_uuid(), thing uuid not null references public.plaza_things (id) on delete cascade,
  member uuid not null references public.members (user_id) on delete cascade, body text not null check (char_length(btrim(body)) between 1 and 200), created_at timestamptz not null default now());
create index if not exists plaza_lines_thing on public.plaza_lines (thing);
create table if not exists public.plaza_talks (id uuid primary key default gen_random_uuid(), sender uuid not null references public.members (user_id) on delete cascade, reader uuid not null references public.members (user_id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000), about text not null default '' check (char_length(about) <= 80), created_at timestamptz not null default now(), seen boolean not null default false);
create index if not exists plaza_talks_reader on public.plaza_talks (reader, created_at);
create index if not exists plaza_talks_sender on public.plaza_talks (sender, created_at);
create table if not exists public.plaza_blocks (member uuid not null references public.members (user_id) on delete cascade, other uuid not null references public.members (user_id) on delete cascade, primary key (member, other));
alter table public.plaza_things enable row level security; alter table public.plaza_lines enable row level security; alter table public.plaza_talks enable row level security; alter table public.plaza_blocks enable row level security;
revoke all on public.plaza_things, public.plaza_lines, public.plaza_talks, public.plaza_blocks from anon, authenticated;

-- An event is a thing of kind 'event' with a time (tz: where its host is, so that every week means the same hour there). code: its link also lets new people sign up (join_village), uses_left of them.
create table if not exists public.plaza_events (thing uuid primary key references public.plaza_things (id) on delete cascade, starts timestamptz not null, tz text not null default 'UTC', weekly boolean not null default false,
  code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)), uses_left int not null default 10);
-- Who is coming; out: the host asked them to leave this event.
create table if not exists public.plaza_goers (event uuid not null references public.plaza_events (thing) on delete cascade, member uuid not null references public.members (user_id) on delete cascade, out boolean not null default false,
  since timestamptz not null default now(), primary key (event, member));
-- 以物换物: a copy of a thing or a room that its owner would swap (data: seen by nobody until a swap is agreed), and what others offer for it. Both keep their own and get a copy of the other's.
create table if not exists public.plaza_offers (id uuid primary key default gen_random_uuid(), member uuid not null references public.members (user_id) on delete cascade, kind text not null check (kind in ('thing', 'room')),
  name text not null check (char_length(btrim(name)) between 1 and 40), want text not null default '' check (char_length(want) <= 200), pic text not null check (octet_length(pic) <= 90000 and pic like 'data:image/jpeg;base64,%'),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 900000), created_at timestamptz not null default now(), changed_at timestamptz not null default now(), gone_at timestamptz, gone_by uuid);
create table if not exists public.plaza_bids (id uuid primary key default gen_random_uuid(), offer uuid not null references public.plaza_offers (id) on delete cascade, member uuid not null references public.members (user_id) on delete cascade,
  kind text not null check (kind in ('thing', 'room')), name text not null check (char_length(btrim(name)) between 1 and 40), words text not null default '' check (char_length(words) <= 200),
  pic text not null check (octet_length(pic) <= 90000 and pic like 'data:image/jpeg;base64,%'), data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 900000),
  state text not null default 'wait' check (state in ('wait', 'yes', 'no')), created_at timestamptz not null default now(), done_at timestamptz, owner_got boolean not null default false, bidder_got boolean not null default false);
create index if not exists plaza_offers_member on public.plaza_offers (member);
create index if not exists plaza_bids_offer on public.plaza_bids (offer);
create index if not exists plaza_bids_member on public.plaza_bids (member);
alter table public.plaza_events enable row level security; alter table public.plaza_goers enable row level security; alter table public.plaza_offers enable row level security; alter table public.plaza_bids enable row level security;
revoke all on public.plaza_events, public.plaza_goers, public.plaza_offers, public.plaza_bids from anon, authenticated;

-- When it is next: a weekly event moves on three hours after it began.
create or replace function public.plaza_next(starts timestamptz, tz text, weekly boolean) returns timestamptz
language sql stable set search_path = '' as $$
  select case when not weekly or starts + interval '3 hours' > now() then starts
    else ((starts at time zone tz) + interval '7 days' * ceil(extract(epoch from now() - interval '3 hours' - starts) / 604800)) at time zone tz end
$$;
-- Is it still up, and its owner in the plaza?
create or replace function public.plaza_open(t public.plaza_things) returns boolean
language sql stable security definer set search_path = '' as $$
  select t.id is not null and t.gone_at is null and (t.until is null or t.until > now()) and exists (select 1 from public.plaza_people where member = t.member and not barred)
$$;

-- Has one of the two blocked the other? Then neither sees or reaches the other.
create or replace function public.plaza_apart(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.plaza_blocks where (member = a and other = b) or (member = b and other = a)) $$;
-- { in, barred, unread: how many people wrote, mark: changes whenever something in the plaza did, soon: events I am coming to within a day, trade: swaps that wait for me }
create or replace function public.plaza_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('in', public.in_plaza(), 'barred', exists (select 1 from public.plaza_people where member = auth.uid() and barred),
    'unread', case when public.in_plaza() then (select count(distinct sender) from public.plaza_talks where reader = auth.uid() and not seen and not public.plaza_apart(sender, reader)) else 0 end,
    'mark', case when public.in_plaza() then (select md5(concat((select concat(count(*), max(changed_at), count(*) filter (where gone_at is null and (until is null or until > now()))) from public.plaza_things),
      (select concat(count(*), max(created_at)) from public.plaza_lines), (select count(*) from public.plaza_people where not barred), (select count(*) from public.plaza_blocks where auth.uid() in (member, other)),
      (select concat(count(*), max(since), count(*) filter (where out)) from public.plaza_goers), (select concat(count(*), max(changed_at)) from public.plaza_offers)))) end,
    'soon', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'starts', n.at) order by n.at), '[]') from public.plaza_events e join public.plaza_things t on t.id = e.thing, lateral (select public.plaza_next(e.starts, e.tz, e.weekly) as at) n
      where n.at between now() - interval '1 hour' and now() + interval '1 day' and public.plaza_open(t) and public.is_member() and not public.plaza_apart(t.member, auth.uid())
        and (t.member = auth.uid() or exists (select 1 from public.plaza_goers g where g.event = e.thing and g.member = auth.uid() and not g.out))),
    'trade', case when public.in_plaza() then (select count(*) from public.plaza_bids b join public.plaza_offers o on o.id = b.offer where not public.plaza_apart(b.member, o.member)
      and ((o.member = auth.uid() and ((b.state = 'wait' and o.gone_at is null) or (b.state = 'yes' and not b.owner_got))) or (b.member = auth.uid() and b.state = 'yes' and not b.bidder_got))) else 0 end)
$$;
create or replace function public.plaza_enter(grown boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member() then raise exception 'members only'; end if;
  if grown is not true then raise exception 'grown_ups_only'; end if;
  insert into public.plaza_people (member) values (auth.uid()) on conflict do nothing;
  return public.plaza_me();
end $$;
create or replace function public.plaza_all() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if not public.in_plaza() then raise exception 'not_in'; end if;
  return jsonb_build_object(
    'offers', (select coalesce(jsonb_agg(o.name order by o.created_at desc), '[]') from public.plaza_offers o where o.gone_at is null and not public.plaza_apart(o.member, me) and exists (select 1 from public.plaza_people p where p.member = o.member and not p.barred)),
    'people', (select coalesce(jsonb_agg(member), '[]') from public.plaza_people where not barred and not public.plaza_apart(member, me)),
    'blocked', (select coalesce(jsonb_agg(other), '[]') from public.plaza_blocks where member = me),
    'barred', (select coalesce(jsonb_agg(member), '[]') from public.plaza_people where barred and public.is_admin()),
    'things', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'by', t.member, 'place', t.place, 'x', t.x, 'z', t.z, 'r', t.r, 'piece', t.piece, 'kind', t.kind, 'title', t.title, 'text', t.body, 'link', t.link, 'at', t.created_at, 'until', t.until,
        'gone', t.gone_at is not null, 'old', t.gone_at is null and t.until is not null and t.until < now(),
        'lines', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'by', l.member, 'text', l.body, 'at', l.created_at) order by l.created_at), '[]') from public.plaza_lines l where l.thing = t.id and not public.plaza_apart(l.member, me)),
        'event', (select jsonb_build_object('starts', public.plaza_next(e.starts, e.tz, e.weekly), 'weekly', e.weekly, 'left', e.uses_left,
            'code', case when t.member = me or exists (select 1 from public.plaza_goers g where g.event = e.thing and g.member = me and not g.out) then e.code end,
            'going', (select coalesce(jsonb_agg(g.member order by g.since), '[]') from public.plaza_goers g where g.event = e.thing and not g.out and not public.plaza_apart(g.member, me)),
            'out', (select coalesce(jsonb_agg(g.member), '[]') from public.plaza_goers g where g.event = e.thing and g.out)) from public.plaza_events e where e.thing = t.id)) order by t.created_at), '[]')
      from public.plaza_things t where not public.plaza_apart(t.member, me) and not exists (select 1 from public.plaza_people p where p.member = t.member and p.barred)
        and ((t.gone_at is null and (t.until is null or t.until > now())) or (t.member = me and t.gone_at is null) or (t.member = me and t.gone_by = me and t.gone_at > now() - interval '7 days'))));
end $$;
create or replace function public.plaza_room(p uuid, w text, but uuid) returns boolean -- may they put up one more of this kind?
language sql stable security definer set search_path = '' as $$
  select w = 'center' or (select count(*) from public.plaza_things where member = p and place = w and gone_at is null and id is distinct from but and (until is null or until > now())) < case w when 'square' then 10 when 'give' then 5 else 3 end
$$;
-- t: { id: only to change one of mine, place, x, z, r, piece, kind, title, text, link, starts, tz, weekly: an event }
create or replace function public.plaza_put(t jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); w text := t ->> 'place'; i uuid := nullif(t ->> 'id', '')::uuid; px real := coalesce((t ->> 'x')::real, 0); pz real := coalesce((t ->> 'z')::real, 0);
  photo text := t -> 'piece' ->> 'photo'; begins timestamptz := nullif(t ->> 'starts', '')::timestamptz; zone text := coalesce(nullif(t ->> 'tz', ''), 'UTC'); every boolean := coalesce((t ->> 'weekly')::boolean, false);
begin
  if not public.in_plaza() then raise exception 'not_in'; end if;
  if w is null or w not in ('square', 'give', 'center', 'tree') or (w = 'center' and not public.is_admin()) then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(hashtextextended('plaza' || me::text, 0));
  delete from public.plaza_things where gone_at < now() - interval '7 days' or until < now() - interval '60 days';
  if i is not null and not exists (select 1 from public.plaza_things where id = i and member = me and place = w and gone_at is null) then raise exception 'not_allowed'; end if;
  if not public.plaza_room(me, w, i) then raise exception 'full'; end if;
  if w = 'square' and (px * px + pz * pz > 280 or (abs(px) < 5.4 and pz < -6.6 and not public.is_admin())) then raise exception 'bad_place'; end if; -- outside, or in the community center
  if w = 'tree' and photo is not null and (octet_length(photo) > 60000 or photo !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$') then raise exception 'bad_photo'; end if;
  if w <> 'square' and char_length(btrim(concat(t ->> 'title', t ->> 'text'))) = 0 and (w <> 'tree' or photo is null) then raise exception 'empty'; end if;
  if w <> 'square' or t ->> 'kind' is distinct from 'event' then begins := null; end if;
  if begins is not null and (begins > now() + interval '1 year' or (begins < now() - interval '1 hour' and not exists (select 1 from public.plaza_events e where e.thing = i and begins in (e.starts, public.plaza_next(e.starts, e.tz, e.weekly))))) then raise exception 'bad_time'; end if;
  if i is null then insert into public.plaza_things (member, place) values (me, w) returning id into i; end if;
  update public.plaza_things set x = px, z = pz, r = coalesce((t ->> 'r')::real, 0), piece = case when w = 'square' then coalesce(t -> 'piece', '{}') when w = 'tree' and photo is not null then jsonb_build_object('photo', photo) else '{}' end, kind = case when w = 'square' then t ->> 'kind' end,
    title = btrim(coalesce(t ->> 'title', '')), body = btrim(coalesce(t ->> 'text', '')), link = btrim(coalesce(t ->> 'link', '')), changed_at = now(), until = case when w = 'give' then now() + interval '30 days' when begins is not null and not every then begins + interval '1 day' end where id = i;
  if begins is null then delete from public.plaza_events where thing = i;
  else insert into public.plaza_events (thing, starts, tz, weekly) values (i, begins, zone, every) on conflict (thing) do update set starts = excluded.starts, tz = excluded.tz, weekly = excluded.weekly; perform public.plaza_next(begins - interval '1 year', zone, true); end if; -- an unknown zone is refused here
  return i;
end $$;
-- Take away (mine, or anybody's for the admin), or put back what I took away myself.
create or replace function public.plaza_gone(i uuid, away boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.plaza_things;
begin
  if not public.in_plaza() then raise exception 'not_in'; end if;
  perform pg_advisory_xact_lock(hashtextextended('plaza' || auth.uid()::text, 0));
  select * into t from public.plaza_things where id = i;
  if t.id is null or not (t.member = auth.uid() or (away and public.is_admin())) or (not away and t.gone_by is distinct from auth.uid()) then raise exception 'not_allowed'; end if;
  if not away and not public.plaza_room(t.member, t.place, i) then raise exception 'full'; end if;
  update public.plaza_things set gone_at = case when away then now() end, gone_by = case when away then auth.uid() end, changed_at = now() where id = i;
end $$;
create or replace function public.plaza_line(i uuid, t text) returns void
language plpgsql security definer set search_path = '' as $$
declare own uuid;
begin
  if not public.in_plaza() then raise exception 'not_in'; end if;
  select member into own from public.plaza_things where id = i and gone_at is null;
  if own is null or public.plaza_apart(own, auth.uid()) then raise exception 'not_allowed'; end if;
  if (select count(*) from public.plaza_lines where member = auth.uid() and created_at > now() - interval '1 hour') >= 20 or (select count(*) from public.plaza_lines where thing = i) >= 200 then raise exception 'too_many'; end if;
  insert into public.plaza_lines (thing, member, body) values (i, auth.uid(), btrim(t));
end $$;
create or replace function public.plaza_line_drop(l uuid) returns void -- who wrote it, whose board it is, the admin
language sql security definer set search_path = '' as $$
  delete from public.plaza_lines n where n.id = l and public.in_plaza() and (n.member = auth.uid() or public.is_admin() or exists (select 1 from public.plaza_things t where t.id = n.thing and t.member = auth.uid()))
$$;
-- A private talk. Only the two of them can read it. about: the thing or card it began with.
create or replace function public.plaza_say(p uuid, t text, about uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if not public.in_plaza() then raise exception 'not_in'; end if;
  if p = me or not exists (select 1 from public.plaza_people where member = p and not barred) or public.plaza_apart(p, me) then raise exception 'not_there'; end if;
  perform pg_advisory_xact_lock(hashtextextended('plaza' || me::text, 0));
  if (select count(*) from public.plaza_talks where sender = me and created_at > now() - interval '1 hour') >= 60 then raise exception 'too_many'; end if;
  if not exists (select 1 from public.plaza_talks where (sender = me and reader = p) or (sender = p and reader = me)) -- at most 15 new people a day
    and (select count(distinct reader) from public.plaza_talks k where sender = me and created_at > now() - interval '1 day' and not exists (select 1 from public.plaza_talks b where b.sender = k.reader and b.reader = me)) >= 15 then raise exception 'too_many'; end if;
  insert into public.plaza_talks (sender, reader, body, about) values (me, p, btrim(t), coalesce((select left(coalesce(nullif(title, ''), body), 80) from public.plaza_things where id = about), ''));
end $$;
create or replace function public.plaza_talks_mine() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('p', case when k.sender = auth.uid() then k.reader else k.sender end, 'mine', k.sender = auth.uid(), 'text', k.body, 'about', k.about, 'at', k.created_at, 'seen', k.seen) order by k.created_at), '[]')
  from (select * from public.plaza_talks where auth.uid() in (sender, reader) and not public.plaza_apart(sender, reader) and public.in_plaza() order by created_at desc limit 600) k
$$;
create or replace function public.plaza_seen(p uuid) returns void
language sql security definer set search_path = '' as $$ update public.plaza_talks set seen = true where reader = auth.uid() and sender = p and not seen $$;
create or replace function public.plaza_block(p uuid, apart boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member() or p = auth.uid() then raise exception 'not_allowed'; end if;
  if apart then insert into public.plaza_blocks values (auth.uid(), p) on conflict do nothing; else delete from public.plaza_blocks where member = auth.uid() and other = p; end if;
end $$;
-- I am coming to this event, or no longer.
create or replace function public.plaza_go(e uuid, coming boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.plaza_things;
begin
  if not public.in_plaza() then raise exception 'not_in'; end if;
  select k.* into t from public.plaza_things k join public.plaza_events v on v.thing = k.id where k.id = e;
  if t.id is null or t.member = auth.uid() or not public.plaza_open(t) or public.plaza_apart(t.member, auth.uid()) or exists (select 1 from public.plaza_goers where event = e and member = auth.uid() and out) then raise exception 'not_allowed'; end if;
  if coming then insert into public.plaza_goers (event, member) values (e, auth.uid()) on conflict do nothing; else delete from public.plaza_goers where event = e and member = auth.uid(); end if;
end $$;
-- The host asks somebody to leave the event, or lets them come again: whoever is at the event no longer hears them there (plaza.js).
create or replace function public.plaza_out(e uuid, p uuid, away boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.in_plaza() or p = auth.uid() or not exists (select 1 from public.plaza_events v join public.plaza_things t on t.id = v.thing where v.thing = e and t.gone_at is null and (t.member = auth.uid() or (public.is_admin() and t.member <> p))) then raise exception 'not_allowed'; end if;
  if away then insert into public.plaza_goers (event, member, out) values (e, p, true) on conflict (event, member) do update set out = true, since = now(); else delete from public.plaza_goers where event = e and member = p and out; end if;
end $$;
-- What the link of an event shows to anybody who opens it, account or not. id: only for members.
create or replace function public.event_card(c text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', case when public.is_member() then t.id end, 'title', t.title, 'text', t.body, 'starts', public.plaza_next(e.starts, e.tz, e.weekly), 'weekly', e.weekly, 'host', public.person_name(t.member),
    'going', (select count(*) from public.plaza_goers g where g.event = e.thing and not g.out), 'room', e.uses_left > 0)
  from public.plaza_events e join public.plaza_things t on t.id = e.thing where e.code = upper(btrim(c)) and public.plaza_open(t)
$$;

-- ---------- 以物换物 ----------
-- { offers: what is up, and what I took down in the last days · bids: those for my things, and mine for others' }. What would be swapped itself is not in here.
create or replace function public.plaza_trades() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if not public.in_plaza() then raise exception 'not_in'; end if;
  return jsonb_build_object(
    'offers', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'by', o.member, 'kind', o.kind, 'name', o.name, 'want', o.want, 'pic', o.pic, 'gone', o.gone_at is not null) order by o.created_at desc), '[]')
      from (select * from public.plaza_offers o where not public.plaza_apart(o.member, me) and ((o.gone_at is null and exists (select 1 from public.plaza_people p where p.member = o.member and not p.barred)) or (o.member = me and o.gone_by = me and o.gone_at > now() - interval '7 days')) order by o.created_at desc limit 80) o),
    'bids', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'offer', o.id, 'owner', o.member, 'by', b.member, 'kind', b.kind, 'name', b.name, 'words', b.words, 'pic', b.pic, 'state', b.state,
        'for', o.name, 'forkind', o.kind, 'forpic', case when b.member = me then o.pic end, 'got', case when b.member = me then b.bidder_got else b.owner_got end) order by b.created_at desc), '[]')
      from public.plaza_bids b join public.plaza_offers o on o.id = b.offer where me in (b.member, o.member) and not public.plaza_apart(b.member, o.member)
        and case b.state when 'wait' then o.gone_at is null when 'no' then b.member = me and b.done_at > now() - interval '7 days' else true end));
end $$;
-- t: { id, name, want } to change the words of mine, or { kind, name, want, pic, data } for a new one. 6 each.
create or replace function public.plaza_offer(t jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); i uuid := nullif(t ->> 'id', '')::uuid;
begin
  if not public.in_plaza() then raise exception 'not_in'; end if;
  perform pg_advisory_xact_lock(hashtextextended('plaza' || me::text, 0));
  delete from public.plaza_bids where done_at < now() - interval '30 days';
  delete from public.plaza_offers o where o.gone_at < now() - interval '7 days' and not exists (select 1 from public.plaza_bids b where b.offer = o.id and b.state = 'yes'); -- what was agreed can still be fetched
  if i is not null then
    update public.plaza_offers set name = btrim(t ->> 'name'), want = btrim(coalesce(t ->> 'want', '')), changed_at = now() where id = i and member = me and gone_at is null;
    if not found then raise exception 'not_allowed'; end if;
    return i;
  end if;
  if (select count(*) from public.plaza_offers where member = me and gone_at is null) >= 6 then raise exception 'full'; end if;
  insert into public.plaza_offers (member, kind, name, want, pic, data) values (me, t ->> 'kind', btrim(t ->> 'name'), btrim(coalesce(t ->> 'want', '')), t ->> 'pic', t -> 'data') returning id into i;
  return i;
end $$;
create or replace function public.plaza_offer_gone(i uuid, away boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.plaza_offers;
begin
  if not public.in_plaza() then raise exception 'not_in'; end if;
  perform pg_advisory_xact_lock(hashtextextended('plaza' || auth.uid()::text, 0));
  select * into o from public.plaza_offers where id = i;
  if o.id is null or not (o.member = auth.uid() or (away and public.is_admin())) or (not away and o.gone_by is distinct from auth.uid()) then raise exception 'not_allowed'; end if;
  if not away and (select count(*) from public.plaza_offers where member = o.member and gone_at is null and id <> i) >= 6 then raise exception 'full'; end if;
  update public.plaza_offers set gone_at = case when away then now() end, gone_by = case when away then auth.uid() end, changed_at = now() where id = i;
end $$;
-- I would give this for it. t: { kind, name, words, pic, data }. One at a time for each thing (a new one takes the place of the last), 10 waiting in all.
create or replace function public.plaza_bid(o uuid, t jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); i uuid; own uuid;
begin
  if not public.in_plaza() then raise exception 'not_in'; end if;
  select member into own from public.plaza_offers where id = o and gone_at is null;
  if own is null or own = me or public.plaza_apart(own, me) or not exists (select 1 from public.plaza_people where member = own and not barred) then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(hashtextextended('plaza' || me::text, 0));
  delete from public.plaza_bids where offer = o and member = me and state = 'wait';
  if (select count(*) from public.plaza_bids b join public.plaza_offers f on f.id = b.offer where b.member = me and b.state = 'wait' and f.gone_at is null) >= 10 then raise exception 'full'; end if;
  insert into public.plaza_bids (offer, member, kind, name, words, pic, data) values (o, me, t ->> 'kind', btrim(t ->> 'name'), btrim(coalesce(t ->> 'words', '')), t ->> 'pic', t -> 'data') returning id into i;
  return i;
end $$;
create or replace function public.plaza_bid_drop(b uuid) returns void
language sql security definer set search_path = '' as $$ delete from public.plaza_bids where id = b and member = auth.uid() and state = 'wait' $$;
create or replace function public.plaza_answer(b uuid, yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.in_plaza() then raise exception 'not_in'; end if;
  update public.plaza_bids k set state = case when yes then 'yes' else 'no' end, done_at = now() from public.plaza_offers o
    where k.id = b and k.state = 'wait' and o.id = k.offer and o.member = auth.uid() and o.gone_at is null and not public.plaza_apart(k.member, o.member);
  if not found then raise exception 'not_allowed'; end if;
end $$;
-- What the other one gave, for the two of an agreed swap only. took: it is in my house now.
create or replace function public.plaza_fetch(b uuid, took boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k public.plaza_bids; o public.plaza_offers;
begin
  select * into k from public.plaza_bids where id = b and state = 'yes'; select * into o from public.plaza_offers where id = k.offer;
  if k.id is null or not public.in_plaza() or auth.uid() not in (k.member, o.member) then raise exception 'not_allowed'; end if;
  if took then update public.plaza_bids set owner_got = owner_got or o.member = auth.uid(), bidder_got = bidder_got or k.member = auth.uid() where id = b; return null; end if;
  return case when o.member = auth.uid() then jsonb_build_object('kind', k.kind, 'name', k.name, 'data', k.data) else jsonb_build_object('kind', o.kind, 'name', o.name, 'data', o.data) end;
end $$;
-- A report reaches the admin as a message (feedback). talk: with the last things this person wrote to me.
create or replace function public.plaza_report(p uuid, why text, thing uuid default null, talk boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare said text;
begin
  if not public.in_plaza() or p = auth.uid() or not exists (select 1 from public.members where user_id = p) then raise exception 'not_allowed'; end if;
  if (select count(*) from public.feedback where author = auth.uid() and page = 'report' and created_at > now() - interval '1 day') >= 10 then raise exception 'too_many'; end if;
  if thing is not null then select concat_ws(' / ', nullif(title, ''), nullif(body, ''), nullif(link, '')) into said from public.plaza_things where id = thing and member = p;
  elsif talk then select string_agg(body, E'\n') into said from (select left(body, 120) as body from public.plaza_talks where sender = p and reader = auth.uid() order by created_at desc limit 4) k; end if;
  insert into public.feedback (author, kind, text, page) values (auth.uid(), 'other', left(concat('举报 · Report: ', public.person_name(p), E'\n', left(btrim(coalesce(why, '')), 300), E'\n', said), 1000), 'report');
end $$;
create or replace function public.plaza_bar(p uuid, shut boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() or p = auth.uid() then raise exception 'admin only'; end if;
  insert into public.plaza_people (member, barred) values (p, shut) on conflict (member) do update set barred = excluded.barred;
end $$;
revoke execute on function public.plaza_apart(uuid, uuid), public.plaza_room(uuid, text, uuid), public.plaza_open(public.plaza_things), public.plaza_next(timestamptz, text, boolean) from public, anon, authenticated;
revoke execute on function public.plaza_go(uuid, boolean), public.plaza_out(uuid, uuid, boolean), public.plaza_trades(), public.plaza_offer(jsonb), public.plaza_offer_gone(uuid, boolean), public.plaza_bid(uuid, jsonb), public.plaza_bid_drop(uuid), public.plaza_answer(uuid, boolean), public.plaza_fetch(uuid, boolean) from public, anon;
grant execute on function public.plaza_go(uuid, boolean), public.plaza_out(uuid, uuid, boolean), public.plaza_trades(), public.plaza_offer(jsonb), public.plaza_offer_gone(uuid, boolean), public.plaza_bid(uuid, jsonb), public.plaza_bid_drop(uuid), public.plaza_answer(uuid, boolean), public.plaza_fetch(uuid, boolean) to authenticated;
revoke execute on function public.event_card(text) from public;
grant execute on function public.event_card(text) to anon, authenticated;
revoke execute on function public.plaza_me(), public.plaza_enter(boolean), public.plaza_all(), public.plaza_put(jsonb), public.plaza_gone(uuid, boolean), public.plaza_line(uuid, text), public.plaza_line_drop(uuid),
  public.plaza_say(uuid, text, uuid), public.plaza_talks_mine(), public.plaza_seen(uuid), public.plaza_block(uuid, boolean), public.plaza_report(uuid, text, uuid, boolean), public.plaza_bar(uuid, boolean) from public, anon;
grant execute on function public.plaza_me(), public.plaza_enter(boolean), public.plaza_all(), public.plaza_put(jsonb), public.plaza_gone(uuid, boolean), public.plaza_line(uuid, text), public.plaza_line_drop(uuid),
  public.plaza_say(uuid, text, uuid), public.plaza_talks_mine(), public.plaza_seen(uuid), public.plaza_block(uuid, boolean), public.plaza_report(uuid, text, uuid, boolean), public.plaza_bar(uuid, boolean) to authenticated;

-- ---------- news about what I put up: who liked it, and comments in the plaza (js/inbox.js, next to inbox()) ----------
create or replace function public.news_mine() returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as id where public.is_member()),
  liked as (
    select l.world, l.item, split_part(l.item, '|', 1) as k, split_part(l.item, '|', 2) as r, count(*) as n, max(l.created_at) as at, to_jsonb((array_agg(m.name order by l.created_at desc))[1:3]) as who
    from me, public.likes l join public.members m on m.user_id = l.member where l.member <> me.id and l.created_at > now() - interval '60 days' and (l.world is not null or not public.plaza_apart(l.member, me.id))
      and (exists (select 1 from public.worlds w where w.id = l.world and w.owner = me.id and l.item not like 'note|%')
        or exists (select 1 from public.notes x where x.world = l.world and l.item = 'note|' || x.id and x.author = me.id)
        or (l.world is null and (exists (select 1 from public.plaza_things x where l.item = 'card|' || x.id and x.member = me.id) or exists (select 1 from public.plaza_lines x where l.item = 'line|' || x.id and x.member = me.id)
          or exists (select 1 from public.plaza_offers x where l.item = 'offer|' || x.id and x.member = me.id))))
    group by l.world, l.item order by at desc limit 60),
  said as (
    select jsonb_build_object('id', concat('like|', l.world, '|', l.item), 'kind', 'like', 'world', l.world, 'here', true, 'who', l.who, 'n', l.n, 'at', l.at, 'item', l.item, 'scene', n.scene, 'object', coalesce(p.data ->> 'object', q.data ->> 'object'),
      'card', case l.k when 'card' then l.r when 'line' then c.thing::text end, 'answered', true, 'gone', case l.k when 'post' then p.id is null when 'idea' then i.id is null when 'thing' then t.id is null when 'card' then y.id is null or y.gone_at is not null else false end,
      'about', left(coalesce(nullif(p.data ->> 'title', ''), p.data ->> 'text', p.data ->> 'summary', i.data ->> 'text', t.data ->> 'name', n.text, nullif(y.title, ''), nullif(y.body, ''), y.piece ->> 'name', c.body, o.name), 80)) as v, l.at
    from liked l left join public.posts p on l.k = 'post' and p.world = l.world and p.id = l.r left join public.ideas i on l.k = 'idea' and i.world = l.world and i.id = l.r
      left join public.things t on l.k = 'thing' and t.world = l.world and t.id = l.r left join public.notes n on l.k = 'note' and n.world = l.world and n.id = l.r
      left join public.posts q on n.scene like 'post|%' and q.world = l.world and q.id = split_part(n.scene, '|', 2) left join public.plaza_things y on l.k = 'card' and y.id::text = l.r
      left join public.plaza_lines c on l.k = 'line' and c.id::text = l.r left join public.plaza_offers o on l.k = 'offer' and o.id::text = l.r
    union all
    select v, at from (select jsonb_build_object('id', 'line|' || l.id, 'kind', 'line', 'here', t.member = me.id, 'who', m.name, 'text', l.body, 'at', l.created_at, 'card', t.id, 'answered', true, 'gone', false,
      'about', left(coalesce(nullif(t.title, ''), nullif(t.body, ''), t.piece ->> 'name'), 80)) as v, l.created_at as at
      from me, public.plaza_lines l join public.plaza_things t on t.id = l.thing join public.members m on m.user_id = l.member
      where public.in_plaza() and l.member <> me.id and public.plaza_open(t) and not public.plaza_apart(l.member, me.id) and not public.plaza_apart(t.member, me.id)
        and (t.member = me.id or (t.kind is distinct from 'board' and exists (select 1 from public.plaza_lines e where e.thing = t.id and e.member = me.id and e.created_at < l.created_at)))
      order by l.created_at desc limit 60) z)
  select coalesce(jsonb_agg(v order by at desc), '[]') from said
$$;
revoke execute on function public.news_mine(), public.item_open(uuid, text), public.likes_of(uuid, text[]), public.like_it(uuid, text, boolean), public.likes_gone() from public, anon, authenticated;
grant execute on function public.news_mine(), public.item_open(uuid, text), public.like_it(uuid, text, boolean) to authenticated;
grant execute on function public.likes_of(uuid, text[]) to anon, authenticated; -- visitors see how many, not who
drop trigger if exists likes_gone on public.plaza_things;
create trigger likes_gone after delete on public.plaza_things for each row execute function public.likes_gone('card');
drop trigger if exists likes_gone on public.plaza_lines;
create trigger likes_gone after delete on public.plaza_lines for each row execute function public.likes_gone('line');
drop trigger if exists likes_gone on public.plaza_offers;
create trigger likes_gone after delete on public.plaza_offers for each row execute function public.likes_gone('offer');

-- ---------- first invite code ----------
insert into public.invites (code) select upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
  where not exists (select 1 from public.invites) and not exists (select 1 from public.members);
select code as "邀请码", uses_left as "还能用几次" from public.invites where by is null or by in (select user_id from public.members where is_admin);
