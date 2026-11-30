-- Off Day Dating — core schema, privacy rules and server functions.
-- Every privacy rule lives here, in the database. The app never filters for security.
--
-- Design principles
--  * Members can read ONLY their own rows in profiles, stops, likes, passes, blocks.
--  * Everything about other members is served by SECURITY DEFINER functions that
--    return only safe columns, and only for people the caller is allowed to see.
--  * A member's routing is never listed. Other members learn only the dates and cities
--    they themselves share with that member.
--  * Messages can be read and written only by the two people in an active match.

-- ---------------------------------------------------------------- types
create type public.member_mode as enum ('date', 'crew', 'both');
create type public.member_status as enum ('pending', 'approved', 'suspended');
create type public.verification_status as enum ('unverified', 'pending', 'verified', 'rejected');
create type public.day_type as enum ('show', 'off', 'travel');
create type public.report_status as enum ('open', 'reviewing', 'actioned', 'dismissed');

-- ---------------------------------------------------------------- reference data
create table public.cities (
  id          smallint generated always as identity primary key,
  name        text not null,
  region      text,
  country     text not null,
  timezone    text not null,
  unique (name, region, country)
);

create table public.role_categories (
  id    smallint generated always as identity primary key,
  name  text not null unique,
  sort  smallint not null default 100
);

-- ---------------------------------------------------------------- members
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id                  uuid primary key references auth.users (id) on delete cascade,
  first_name          text not null check (char_length(first_name) between 1 and 40),
  birth_date          date not null,
  role_category_id    smallint references public.role_categories (id),
  role_title          text check (char_length(role_title) <= 60),
  home_city_id        smallint references public.cities (id),
  bio                 text check (char_length(bio) <= 500),
  mode                public.member_mode not null default 'both',
  -- private discretion fields: never returned to other members
  tour_name           text check (char_length(tour_name) <= 80),
  company             text check (char_length(company) <= 80),
  hide_from_own_tour  boolean not null default true,
  hide_from_company   boolean not null default false,
  reveal_city_on_day  boolean not null default false,
  snoozed             boolean not null default false,
  -- set by admins only
  status              public.member_status not null default 'pending',
  verification        public.verification_status not null default 'unverified',
  verification_note   text,
  is_founding_member  boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint adults_only check (birth_date <= (current_date - interval '18 years'))
);

create table public.photos (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  storage_path  text not null unique,
  position      smallint not null default 0 check (position between 0 and 5),
  created_at    timestamptz not null default now()
);
create index photos_user_idx on public.photos (user_id, position);

create table public.stops (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  stop_date   date not null,
  city_id     smallint not null references public.cities (id),
  day_type    public.day_type not null default 'show',
  created_at  timestamptz not null default now(),
  unique (user_id, stop_date)
);
create index stops_match_idx on public.stops (stop_date, city_id);

-- ---------------------------------------------------------------- relationships
create table public.likes (
  liker_id   uuid not null references public.profiles (id) on delete cascade,
  likee_id   uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (liker_id, likee_id),
  check (liker_id <> likee_id)
);
create index likes_likee_idx on public.likes (likee_id);

create table public.passes (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  target_id  uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, target_id)
);

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks (blocked_id);

create table public.matches (
  id           uuid primary key default gen_random_uuid(),
  user_a       uuid not null references public.profiles (id) on delete cascade,
  user_b       uuid not null references public.profiles (id) on delete cascade,
  created_at   timestamptz not null default now(),
  ended_at     timestamptz,
  check (user_a < user_b),
  unique (user_a, user_b)
);

create table public.messages (
  id          bigint generated always as identity primary key,
  match_id    uuid not null references public.matches (id) on delete cascade,
  sender_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body        text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at  timestamptz not null default now()
);
create index messages_match_idx on public.messages (match_id, id desc);

create table public.reports (
  id           uuid primary key default gen_random_uuid(),
  reporter_id  uuid references public.profiles (id) on delete set null default auth.uid(),
  reported_id  uuid references public.profiles (id) on delete set null,
  reason       text not null check (char_length(reason) between 1 and 80),
  details      text check (char_length(details) <= 2000),
  status       public.report_status not null default 'open',
  admin_note   text,
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz
);

create table public.notifications (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  kind        text not null check (kind in ('match', 'message', 'approved', 'verified')),
  match_id    uuid references public.matches (id) on delete cascade,
  created_at  timestamptz not null default now(),
  read_at     timestamptz,
  emailed_at  timestamptz
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.invites (
  code        text primary key check (char_length(code) between 6 and 40 and code = lower(code)),
  note        text,
  created_by  uuid references auth.users (id) on delete set null,
  max_uses    smallint not null default 1 check (max_uses > 0),
  uses        smallint not null default 0,
  expires_at  timestamptz,
  created_at  timestamptz not null default now()
);

create table public.invite_redemptions (
  code     text not null references public.invites (code) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  used_at  timestamptz not null default now(),
  primary key (code, user_id)
);

-- ---------------------------------------------------------------- helpers
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create or replace function public.norm_text(t text)
returns text language sql immutable set search_path = public as $$
  select nullif(regexp_replace(lower(btrim(coalesce(t, ''))), '[^a-z0-9]+', ' ', 'g'), '');
$$;

create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

create or replace function public.active_match_id(a uuid, b uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.matches
  where user_a = least(a, b) and user_b = greatest(a, b) and ended_at is null;
$$;

-- Can `viewer` discover `target`? The single source of truth for visibility.
create or replace function public.can_discover(viewer uuid, target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.profiles v, public.profiles t
    where v.id = viewer and t.id = target and v.id <> t.id
      and v.status = 'approved' and t.status = 'approved'
      and not t.snoozed
      and not public.is_blocked_between(v.id, t.id)
      and (v.mode = 'both' or t.mode = 'both' or v.mode = t.mode)
      -- hide from own tour: if either side asks, people on the same tour never see each other
      -- (coalesce: a blank tour or company never counts as "the same")
      and not ((v.hide_from_own_tour or t.hide_from_own_tour)
               and coalesce(public.norm_text(v.tour_name) = public.norm_text(t.tour_name), false))
      and not ((v.hide_from_company or t.hide_from_company)
               and coalesce(public.norm_text(v.company) = public.norm_text(t.company), false))
  );
$$;

-- Can `viewer` see `target`'s card (discoverable, or an active match)?
create or replace function public.can_view_profile(viewer uuid, target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select viewer = target
      or public.can_discover(viewer, target)
      or (public.active_match_id(viewer, target) is not null and not public.is_blocked_between(viewer, target));
$$;

-- The dates and cities two members share, from today onward in each city's own time zone.
-- Only shared stops are ever returned; neither member's other stops are exposed.
create or replace function public.shared_stops(a uuid, b uuid)
returns table (stop_date date, city_id smallint, city_name text, my_day public.day_type, their_day public.day_type)
language sql stable security definer set search_path = public as $$
  select sa.stop_date, c.id, c.name, sa.day_type, sb.day_type
  from public.stops sa
  join public.stops sb on sb.stop_date = sa.stop_date and sb.city_id = sa.city_id and sb.user_id = b
  join public.cities c on c.id = sa.city_id
  join public.profiles pb on pb.id = b
  where sa.user_id = a
    and sa.stop_date >= (now() at time zone c.timezone)::date
    -- reveal city on the day: the other member appears only from the day before
    and (not pb.reveal_city_on_day or sa.stop_date <= (now() at time zone c.timezone)::date + 1)
  order by sa.stop_date;
$$;

create or replace function public.age_years(d date)
returns int language sql stable set search_path = public as $$ select extract(year from age(current_date, d))::int; $$;

-- Caller-scoped checks that policies may call (they reveal nothing about other pairs).
create or replace function public.can_send_in(target_match uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.matches m
    where m.id = target_match and m.ended_at is null and auth.uid() in (m.user_a, m.user_b)
      and not public.is_blocked_between(m.user_a, m.user_b)
  );
$$;

create or replace function public.can_view_photo_owner(owner uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and public.can_view_profile(auth.uid(), owner);
$$;

-- ---------------------------------------------------------------- row level security
alter table public.cities enable row level security;
alter table public.role_categories enable row level security;
alter table public.admins enable row level security;
alter table public.profiles enable row level security;
alter table public.photos enable row level security;
alter table public.stops enable row level security;
alter table public.likes enable row level security;
alter table public.passes enable row level security;
alter table public.blocks enable row level security;
alter table public.matches enable row level security;
alter table public.messages enable row level security;
alter table public.reports enable row level security;
alter table public.notifications enable row level security;
alter table public.invites enable row level security;
alter table public.invite_redemptions enable row level security;

-- Start from nothing, then grant precisely.
revoke all on all tables in schema public from anon, authenticated;

-- reference data: readable by signed-in members
create policy cities_read on public.cities for select to authenticated using (true);
create policy roles_read on public.role_categories for select to authenticated using (true);
grant select on public.cities, public.role_categories to authenticated;

-- admins: an admin can see the admin list; nobody writes it from the app
create policy admins_read on public.admins for select to authenticated using (public.is_admin());
grant select on public.admins to authenticated;

-- profiles: own row (and admins). Others are reached only through functions.
create policy profiles_own_read on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
create policy profiles_own_insert on public.profiles for insert to authenticated with check (id = auth.uid());
create policy profiles_own_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
grant select on public.profiles to authenticated;
grant insert (id, first_name, birth_date, role_category_id, role_title, home_city_id, bio, mode,
              tour_name, company, hide_from_own_tour, hide_from_company, reveal_city_on_day, snoozed)
  on public.profiles to authenticated;
-- birth_date, status and verification cannot be changed by the member
grant update (first_name, role_category_id, role_title, home_city_id, bio, mode,
              tour_name, company, hide_from_own_tour, hide_from_company, reveal_city_on_day, snoozed)
  on public.profiles to authenticated;

-- photos: own rows; others' photos come through get_profile_card / storage policy
create policy photos_own on public.photos for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.photos to authenticated;

-- stops: own rows only. No member can list anyone else's routing.
create policy stops_own on public.stops for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.stops to authenticated;

-- likes / passes / blocks: own outgoing rows only; written through functions
create policy likes_own_read on public.likes for select to authenticated using (liker_id = auth.uid());
create policy passes_own_read on public.passes for select to authenticated using (user_id = auth.uid());
create policy passes_own_delete on public.passes for delete to authenticated using (user_id = auth.uid());
create policy blocks_own_read on public.blocks for select to authenticated using (blocker_id = auth.uid());
grant select on public.likes, public.passes, public.blocks to authenticated;
grant delete on public.passes to authenticated;

-- matches: the two participants
create policy matches_participants on public.matches for select to authenticated
  using (auth.uid() in (user_a, user_b));
grant select on public.matches to authenticated;

-- messages: only participants of an active, unblocked match; sender is always the caller
create policy messages_read on public.messages for select to authenticated using (
  exists (select 1 from public.matches m where m.id = match_id and auth.uid() in (m.user_a, m.user_b))
);
create policy messages_send on public.messages for insert to authenticated with check (
  sender_id = auth.uid() and public.can_send_in(match_id)
);
grant select on public.messages to authenticated;
grant insert (match_id, body) on public.messages to authenticated;

-- reports: reporter sees their own; admins see all
create policy reports_insert on public.reports for insert to authenticated with check (reporter_id = auth.uid());
create policy reports_read on public.reports for select to authenticated using (reporter_id = auth.uid() or public.is_admin());
grant select on public.reports to authenticated;
grant insert (reported_id, reason, details) on public.reports to authenticated;

-- notifications: own; may mark read
create policy notifications_own_read on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_own_update on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

-- invites: never readable from the app; redeemed through a function
-- (no policies, no grants)

-- ---------------------------------------------------------------- triggers
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$ begin new.updated_at := now(); return new; end; $$;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

-- Tell both members about a new message (one unread notification per match at a time).
create or replace function public.on_message_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare m public.matches; other uuid;
begin
  select * into m from public.matches where id = new.match_id;
  other := case when m.user_a = new.sender_id then m.user_b else m.user_a end;
  if not exists (select 1 from public.notifications
                 where user_id = other and match_id = new.match_id and kind = 'message' and read_at is null) then
    insert into public.notifications (user_id, kind, match_id) values (other, 'message', new.match_id);
  end if;
  return new;
end; $$;
create trigger messages_notify after insert on public.messages for each row execute function public.on_message_insert();

-- ---------------------------------------------------------------- member functions (RPC)
-- Discover: people the caller may see and has not acted on, shared stops first.
create or replace function public.discover_feed(max_results int default 20)
returns table (
  id uuid, first_name text, age int, role_title text, role_category text, home_city text, bio text,
  mode public.member_mode, verified boolean, photo_paths text[], shared jsonb, next_shared date
)
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as uid)
  select p.id, p.first_name, public.age_years(p.birth_date), p.role_title, rc.name, hc.name, p.bio,
         p.mode, p.verification = 'verified',
         coalesce((select array_agg(ph.storage_path order by ph.position) from public.photos ph where ph.user_id = p.id), '{}'),
         coalesce((select jsonb_agg(jsonb_build_object('date', s.stop_date, 'city', s.city_name, 'my_day', s.my_day, 'their_day', s.their_day))
                   from public.shared_stops(me.uid, p.id) s), '[]'::jsonb),
         (select min(s.stop_date) from public.shared_stops(me.uid, p.id) s)
  from me
  join public.profiles p on p.id <> me.uid
  left join public.role_categories rc on rc.id = p.role_category_id
  left join public.cities hc on hc.id = p.home_city_id
  where public.can_discover(me.uid, p.id)
    and not exists (select 1 from public.likes l where l.liker_id = me.uid and l.likee_id = p.id)
    and not exists (select 1 from public.passes x where x.user_id = me.uid and x.target_id = p.id)
  order by 12 nulls last, p.created_at desc
  limit least(greatest(max_results, 1), 50);
$$;

-- One card, for a profile the caller may view.
create or replace function public.get_profile_card(target uuid)
returns table (
  id uuid, first_name text, age int, role_title text, role_category text, home_city text, bio text,
  mode public.member_mode, verified boolean, photo_paths text[], shared jsonb, match_id uuid
)
language sql stable security definer set search_path = public as $$
  select p.id, p.first_name, public.age_years(p.birth_date), p.role_title, rc.name, hc.name, p.bio, p.mode,
         p.verification = 'verified',
         coalesce((select array_agg(ph.storage_path order by ph.position) from public.photos ph where ph.user_id = p.id), '{}'),
         coalesce((select jsonb_agg(jsonb_build_object('date', s.stop_date, 'city', s.city_name, 'my_day', s.my_day, 'their_day', s.their_day))
                   from public.shared_stops(auth.uid(), p.id) s), '[]'::jsonb),
         public.active_match_id(auth.uid(), p.id)
  from public.profiles p
  left join public.role_categories rc on rc.id = p.role_category_id
  left join public.cities hc on hc.id = p.home_city_id
  where p.id = target and public.can_view_profile(auth.uid(), p.id);
$$;

-- Crossroads: for each of my upcoming stops, how many discoverable members share it, and who.
create or replace function public.crossroads()
returns table (stop_date date, city_name text, my_day public.day_type, people jsonb)
language sql stable security definer set search_path = public as $$
  select s.stop_date, c.name, s.day_type,
         coalesce((
           select jsonb_agg(jsonb_build_object('id', p.id, 'first_name', p.first_name, 'their_day', o.day_type,
                     'photo', (select ph.storage_path from public.photos ph where ph.user_id = p.id order by ph.position limit 1)))
           from public.stops o join public.profiles p on p.id = o.user_id
           where o.stop_date = s.stop_date and o.city_id = s.city_id and o.user_id <> auth.uid()
             and public.can_discover(auth.uid(), p.id)
             and (not p.reveal_city_on_day or s.stop_date <= (now() at time zone c.timezone)::date + 1)
         ), '[]'::jsonb)
  from public.stops s join public.cities c on c.id = s.city_id
  where s.user_id = auth.uid() and s.stop_date >= (now() at time zone c.timezone)::date
  order by s.stop_date;
$$;

-- Like someone. Returns the match id when the like is mutual.
create or replace function public.like_member(target uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); mid uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  if not public.can_discover(me, target) then raise exception 'not available'; end if;
  insert into public.likes (liker_id, likee_id) values (me, target) on conflict do nothing;
  delete from public.passes where user_id = me and target_id = target;
  if exists (select 1 from public.likes where liker_id = target and likee_id = me) then
    insert into public.matches (user_a, user_b) values (least(me, target), greatest(me, target))
      on conflict (user_a, user_b) do update set ended_at = null
      returning id into mid;
    insert into public.notifications (user_id, kind, match_id) values (me, 'match', mid), (target, 'match', mid);
  end if;
  return mid;
end; $$;

create or replace function public.pass_member(target uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.passes (user_id, target_id) values (auth.uid(), target) on conflict do nothing;
end; $$;

-- Block (optionally report). Ends any match; the blocked member can no longer see or message the blocker.
create or replace function public.block_member(target uuid, report_reason text default null, report_details text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not signed in'; end if;
  if target = me then raise exception 'cannot block yourself'; end if;
  insert into public.blocks (blocker_id, blocked_id) values (me, target) on conflict do nothing;
  delete from public.likes where (liker_id = me and likee_id = target) or (liker_id = target and likee_id = me);
  update public.matches set ended_at = now()
    where user_a = least(me, target) and user_b = greatest(me, target) and ended_at is null;
  if report_reason is not null then
    insert into public.reports (reporter_id, reported_id, reason, details) values (me, target, left(report_reason, 80), left(report_details, 2000));
  end if;
end; $$;

create or replace function public.unblock_member(target uuid)
returns void language sql security definer set search_path = public as $$
  delete from public.blocks where blocker_id = auth.uid() and blocked_id = target;
$$;

-- My matches with the other person's card and the latest message.
create or replace function public.my_matches()
returns table (match_id uuid, other_id uuid, first_name text, photo_path text, created_at timestamptz,
               last_body text, last_at timestamptz, last_from_me boolean, unread boolean, next_shared date)
language sql stable security definer set search_path = public as $$
  select m.id, o.id, o.first_name,
         (select ph.storage_path from public.photos ph where ph.user_id = o.id order by ph.position limit 1),
         m.created_at, lm.body, lm.created_at, lm.sender_id = auth.uid(),
         exists (select 1 from public.notifications n where n.user_id = auth.uid() and n.match_id = m.id and n.read_at is null),
         (select min(s.stop_date) from public.shared_stops(auth.uid(), o.id) s)
  from public.matches m
  join public.profiles o on o.id = case when m.user_a = auth.uid() then m.user_b else m.user_a end
  left join lateral (select body, created_at, sender_id from public.messages x where x.match_id = m.id order by x.id desc limit 1) lm on true
  where auth.uid() in (m.user_a, m.user_b) and m.ended_at is null
    and not public.is_blocked_between(m.user_a, m.user_b)
  order by coalesce(lm.created_at, m.created_at) desc;
$$;

-- Redeem a founding-member invite: approves the caller's profile.
create or replace function public.redeem_invite(invite_code text)
returns boolean language plpgsql security definer set search_path = public as $$
declare inv public.invites;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into inv from public.invites where code = lower(btrim(invite_code)) for update;
  if not found or inv.uses >= inv.max_uses or (inv.expires_at is not null and inv.expires_at < now()) then
    return false;
  end if;
  if not exists (select 1 from public.profiles where id = auth.uid()) then raise exception 'create your profile first'; end if;
  insert into public.invite_redemptions (code, user_id) values (inv.code, auth.uid()) on conflict do nothing;
  if found then update public.invites set uses = uses + 1 where code = inv.code; end if;
  update public.profiles set status = 'approved', is_founding_member = true where id = auth.uid() and status = 'pending';
  return true;
end; $$;

create or replace function public.mark_match_read(target_match uuid)
returns void language sql security definer set search_path = public as $$
  update public.notifications set read_at = now()
  where user_id = auth.uid() and match_id = target_match and read_at is null;
$$;

-- ---------------------------------------------------------------- admin functions
create or replace function public.admin_set_member(target uuid, new_status public.member_status default null,
                                                   new_verification public.verification_status default null, note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.profiles set
    status = coalesce(new_status, status),
    verification = coalesce(new_verification, verification),
    verification_note = coalesce(note, verification_note)
  where id = target;
  if new_status = 'approved' then insert into public.notifications (user_id, kind) values (target, 'approved'); end if;
  if new_verification = 'verified' then insert into public.notifications (user_id, kind) values (target, 'verified'); end if;
end; $$;

create or replace function public.admin_resolve_report(report uuid, new_status public.report_status, note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.reports set status = new_status, admin_note = coalesce(note, admin_note),
    resolved_at = case when new_status in ('actioned', 'dismissed') then now() else null end
  where id = report;
end; $$;

create or replace function public.admin_create_invite(invite_code text, uses smallint default 1, note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  insert into public.invites (code, max_uses, note, created_by) values (lower(btrim(invite_code)), uses, note, auth.uid());
end; $$;

create or replace function public.admin_member_queue()
returns table (id uuid, first_name text, age int, role_title text, tour_name text, company text, status public.member_status,
               verification public.verification_status, created_at timestamptz, open_reports bigint)
language sql stable security definer set search_path = public as $$
  select p.id, p.first_name, public.age_years(p.birth_date), p.role_title, p.tour_name, p.company, p.status, p.verification, p.created_at,
         (select count(*) from public.reports r where r.reported_id = p.id and r.status in ('open', 'reviewing'))
  from public.profiles p
  where public.is_admin()
  order by (p.status = 'pending') desc, p.created_at desc;
$$;

-- ---------------------------------------------------------------- function grants
-- Nothing is callable unless granted below.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.discover_feed(int), public.get_profile_card(uuid), public.crossroads(),
  public.like_member(uuid), public.pass_member(uuid), public.block_member(uuid, text, text), public.unblock_member(uuid),
  public.my_matches(), public.redeem_invite(text), public.mark_match_read(uuid), public.is_admin(),
  public.admin_set_member(uuid, public.member_status, public.verification_status, text),
  public.admin_resolve_report(uuid, public.report_status, text),
  public.admin_create_invite(text, smallint, text), public.admin_member_queue(),
  public.can_send_in(uuid), public.can_view_photo_owner(uuid)
to authenticated;
-- Internal helpers (can_discover, can_view_profile, shared_stops, is_blocked_between, active_match_id,
-- norm_text, age_years) are not granted: they are only reachable inside the functions above.
