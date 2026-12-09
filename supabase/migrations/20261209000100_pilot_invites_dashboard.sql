-- Pilot invitations, test accounts and the pilot dashboard (requested by Aubrey, Dec 9). NOT YET APPLIED.
--
-- 1. Individual, attributable invite codes inside one pilot allowance (default 100 people).
--    Each code is single-use, made for a named person, expires after 14 days, and can be revoked.
--    Invitations can be paused. Every action goes to the admin decision log.
-- 2. Redeeming any invite code no longer approves the member. It records who invited them and marks them a
--    founding member; an admin still approves them (approval, email sign-in and safety checks unchanged).
-- 3. Admins can mark an account as a test account. Members cannot see or change this.
-- 4. Pilot dashboard: totals only, split into genuine pilot activity and test activity. An event involving
--    any test account counts as test.
-- No emails. No new notification types. Nothing here sends anything.

-- ---------------------------------------------------------------- settings (one row)
create table if not exists public.pilot_settings (
  id               boolean primary key default true check (id),
  invite_allowance int not null default 100 check (invite_allowance between 0 and 10000),
  invites_paused   boolean not null default false,
  pilot_started_on date not null default current_date,
  updated_at       timestamptz not null default now()
);
insert into public.pilot_settings (id) values (true) on conflict do nothing;
alter table public.pilot_settings enable row level security;
revoke all on public.pilot_settings from public, anon, authenticated;  -- server only; no policies

alter table public.invites add column if not exists pilot boolean not null default false;
alter table public.invites add column if not exists revoked_at timestamptz;
-- Older (non-pilot) codes would bypass the pause and the allowance, so any still usable are closed now.
-- In production on Dec 9 there are none (2 codes, both used up), so this changes no real data.
update public.invites set expires_at = now()
where not pilot and uses < max_uses and (expires_at is null or expires_at > now());

-- Test accounts. Not in the member column grants, so only admin functions can set it (members can see their own flag).
alter table public.profiles add column if not exists is_test boolean not null default false;

-- ---------------------------------------------------------------- invites
-- 8 characters from an alphabet without look-alikes (no 0/o, 1/l/i), from gen_random_uuid's secure randomness.
create or replace function public.new_invite_code()
returns text language plpgsql volatile set search_path = public as $$
declare alphabet text := 'abcdefghjkmnpqrstuvwxyz23456789'; b bytea := uuid_send(gen_random_uuid()); s text := ''; i int;
begin
  for i in 0..7 loop s := s || substr(alphabet, 1 + get_byte(b, i) % length(alphabet), 1); end loop;
  return 'od-' || substr(s, 1, 4) || '-' || substr(s, 5, 4);
end $$;
revoke all on function public.new_invite_code() from public, anon, authenticated;

-- How much of the allowance is taken: codes that are still live, plus codes already used (even if revoked later).
create or replace function public.pilot_invites_taken()
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.invites
  where pilot and (uses > 0 or (revoked_at is null and (expires_at is null or expires_at > now())));
$$;
revoke all on function public.pilot_invites_taken() from public, anon, authenticated;

create or replace function public.admin_create_pilot_invite(for_whom text)
returns text language plpgsql security definer set search_path = public as $$
declare s public.pilot_settings; c text; tries int := 0;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if char_length(btrim(coalesce(for_whom, ''))) not between 2 and 80 then raise exception 'say who this code is for'; end if;
  select * into s from public.pilot_settings where id for update;
  if s.invites_paused then raise exception 'invites_paused: Invitations are paused.'; end if;
  if public.pilot_invites_taken() >= s.invite_allowance then
    raise exception 'allowance_reached: All % pilot invitations are in use.', s.invite_allowance;
  end if;
  loop
    c := public.new_invite_code(); tries := tries + 1;
    exit when not exists (select 1 from public.invites where code = c);
    if tries > 20 then raise exception 'could not make a unique code'; end if;
  end loop;
  insert into public.invites (code, note, created_by, max_uses, expires_at, pilot)
  values (c, btrim(for_whom), auth.uid(), 1, now() + interval '14 days', true);
  perform public.audit('create_invite', null, null, 'Pilot invite ' || c);
  return c;
end $$;
revoke all on function public.admin_create_pilot_invite(text) from public, anon;
grant execute on function public.admin_create_pilot_invite(text) to authenticated;

-- Revoke a code. An unused code stops working at once; someone who already joined is not affected.
create or replace function public.admin_revoke_invite(invite_code text, note text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare inv public.invites;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.invites set revoked_at = now() where code = lower(btrim(invite_code)) and revoked_at is null returning * into inv;
  if inv.code is null then return false; end if;
  perform public.audit('revoke_invite', null, null, 'Invite ' || inv.code || ' revoked' || coalesce(': ' || nullif(btrim(note), ''), ''));
  return true;
end $$;
revoke all on function public.admin_revoke_invite(text, text) from public, anon;
grant execute on function public.admin_revoke_invite(text, text) to authenticated;

create or replace function public.admin_set_invites_paused(paused boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.pilot_settings set invites_paused = paused, updated_at = now() where id;
  perform public.audit(case when paused then 'invites_paused' else 'invites_resumed' end, null, null,
                       case when paused then 'Pilot invitations paused' else 'Pilot invitations resumed' end);
end $$;
revoke all on function public.admin_set_invites_paused(boolean) from public, anon;
grant execute on function public.admin_set_invites_paused(boolean) to authenticated;

create or replace function public.admin_set_invite_allowance(allowance int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if allowance is null or allowance < 0 or allowance > 10000 then raise exception 'allowance must be 0 to 10000'; end if;
  update public.pilot_settings set invite_allowance = allowance, updated_at = now() where id;
  perform public.audit('invite_allowance', null, null, 'Pilot allowance set to ' || allowance);
end $$;
revoke all on function public.admin_set_invite_allowance(int) from public, anon;
grant execute on function public.admin_set_invite_allowance(int) to authenticated;

-- Every pilot code with its state and who used it (first name only).
create or replace function public.admin_pilot_invites()
returns table (code text, for_whom text, created_at timestamptz, expires_at timestamptz, state text,
               used_by uuid, used_by_name text, used_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then return; end if;
  return query
  select i.code, i.note, i.created_at, i.expires_at,
         case when i.uses > 0 then 'used' when i.revoked_at is not null then 'revoked'
              when i.expires_at is not null and i.expires_at <= now() then 'expired' else 'unused' end,
         r.user_id, p.first_name, r.used_at
  from public.invites i
  left join public.invite_redemptions r on r.code = i.code
  left join public.profiles p on p.id = r.user_id
  where i.pilot
  order by i.created_at desc;
end $$;
revoke all on function public.admin_pilot_invites() from public, anon;
grant execute on function public.admin_pilot_invites() to authenticated;

create or replace function public.admin_pilot_settings()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s public.pilot_settings;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select * into s from public.pilot_settings where id;
  return jsonb_build_object('allowance', s.invite_allowance, 'paused', s.invites_paused, 'started_on', s.pilot_started_on,
                            'taken', public.pilot_invites_taken());
end $$;
revoke all on function public.admin_pilot_settings() from public, anon;
grant execute on function public.admin_pilot_settings() to authenticated;

-- The old hand-typed code maker could make multi-use codes. Retired: every code is now individual and counted.
create or replace function public.admin_create_invite(invite_code text, uses smallint default 1, note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  raise exception 'retired: make codes in Admin -> Pilot invitations';
end $$;

-- Redeeming: refuses revoked codes, and pilot codes while invitations are paused. No longer approves anyone:
-- the member is marked a founding member and waits for an admin, like everyone else.
create or replace function public.redeem_invite(invite_code text)
returns boolean language plpgsql security definer set search_path = public as $$
declare inv public.invites;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into inv from public.invites where code = lower(btrim(invite_code)) for update;
  if not found or inv.uses >= inv.max_uses or inv.revoked_at is not null
     or (inv.expires_at is not null and inv.expires_at < now())
     or (inv.pilot and (select invites_paused from public.pilot_settings where id)) then
    return false;
  end if;
  if not exists (select 1 from public.profiles where id = auth.uid()) then raise exception 'create your profile first'; end if;
  if exists (select 1 from public.invite_redemptions where user_id = auth.uid()) then return true; end if; -- one code per member
  insert into public.invite_redemptions (code, user_id) values (inv.code, auth.uid()) on conflict do nothing;
  if found then update public.invites set uses = uses + 1 where code = inv.code; end if;
  update public.profiles set is_founding_member = true where id = auth.uid();
  return true;
end; $$;
revoke all on function public.redeem_invite(text) from public, anon;
grant execute on function public.redeem_invite(text) to authenticated;

-- ---------------------------------------------------------------- test accounts
create or replace function public.admin_set_test_account(target uuid, test boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.profiles set is_test = test where id = target;
  if not found then raise exception 'no such member'; end if;
  perform public.audit(case when test then 'mark_test' else 'unmark_test' end, target, null,
                       case when test then 'Marked as a test account' else 'No longer a test account' end);
end $$;
revoke all on function public.admin_set_test_account(uuid, boolean) from public, anon;
grant execute on function public.admin_set_test_account(uuid, boolean) to authenticated;

-- One row per member for the pilot table in Admin: readiness for approval and how they were invited.
create or replace function public.admin_pilot_members()
returns table (id uuid, first_name text, status public.member_status, is_test boolean, created_at timestamptz,
               photos int, has_department boolean, has_home_base boolean, has_bio boolean, upcoming_stops int,
               invite_code text, invited_as text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then return; end if;
  return query
  select p.id, p.first_name, p.status, p.is_test, p.created_at,
         (select count(*)::int from public.photos ph where ph.user_id = p.id),
         p.role_category_id is not null, p.home_city_id is not null, coalesce(btrim(p.bio), '') <> '',
         (select count(*)::int from public.stops s where s.user_id = p.id and s.stop_date >= current_date),
         r.code, i.note
  from public.profiles p
  left join public.invite_redemptions r on r.user_id = p.id
  left join public.invites i on i.code = r.code
  where p.removed_at is null
  order by p.created_at desc;
end $$;
revoke all on function public.admin_pilot_members() from public, anon;
grant execute on function public.admin_pilot_members() to authenticated;

-- ---------------------------------------------------------------- dashboard
-- True when either member is a test account. Used to split every count into pilot and test.
create or replace function public.any_test(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(bool_or(is_test), false) from public.profiles where id in (a, b);
$$;
revoke all on function public.any_test(uuid, uuid) from public, anon, authenticated;

-- Totals since the pilot start date (activity) or right now (members), each split {"pilot": n, "test": n}.
-- Definitions:
--   registrations          sign-ups since the start; no_profile = signed up but no profile yet
--   approved, pending      members approved now / waiting for approval now
--   completed_profiles     at least one photo, a department and a home base
--   with_upcoming_routes   at least one stop today or later
--   route_overlaps         pairs of current members (approved or pending) with a stop in the same city on the same
--                          date in the next 60 days, whether or not they can see each other
--   discoverable_overlaps  of those, pairs who can actually see each other now: both approved, compatible
--                          Dating/Friends settings, no block, snooze, hold or tour/company hiding
--   likes, matches         created since the start
--   conversations          of those matches, both people have sent at least one message
--   plans_proposed         plans created since the start; plans_accepted = of those, accepted
--   meetings_confirmed     accepted plans where both people answered "Yes, we met"
--   meetings_one_yes       accepted plans where one person said yes and the other has not answered
--   reports, blocks        created since the start
create or replace function public.admin_pilot_dashboard()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare since timestamptz; r jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select pilot_started_on::timestamptz into since from public.pilot_settings where id;
  with regs as (
    select coalesce(p.is_test, false) test, p.id is null no_profile
    from auth.users u left join public.profiles p on p.id = u.id where u.created_at >= since
  ),
  live as (select p.* from public.profiles p where p.removed_at is null),
  complete as (
    select l.is_test test from live l
    where l.role_category_id is not null and l.home_city_id is not null
      and exists (select 1 from public.photos ph where ph.user_id = l.id)
  ),
  routed as (select l.is_test test from live l where exists (select 1 from public.stops s where s.user_id = l.id and s.stop_date >= current_date)),
  crossings as (
    select test, public.can_discover(x, y) visible from (
      select distinct a.user_id x, b.user_id y, (pa.is_test or pb.is_test) test from public.stops a
      join public.stops b on b.city_id = a.city_id and b.stop_date = a.stop_date and b.user_id > a.user_id
      join public.profiles pa on pa.id = a.user_id and pa.removed_at is null and pa.status in ('approved', 'pending')
      join public.profiles pb on pb.id = b.user_id and pb.removed_at is null and pb.status in ('approved', 'pending')
      where a.stop_date between current_date and current_date + 60) o
  ),
  lk as (select public.any_test(liker_id, likee_id) test from public.likes where created_at >= since),
  m as (select mm.*, public.any_test(mm.user_a, mm.user_b) test from public.matches mm where mm.created_at >= since),
  convo as (
    select m.test from m
    where exists (select 1 from public.messages x where x.match_id = m.id and x.sender_id = m.user_a)
      and exists (select 1 from public.messages x where x.match_id = m.id and x.sender_id = m.user_b)
  ),
  pl as (
    select pl.id, pl.status, public.any_test(mm.user_a, mm.user_b) test
    from public.plans pl join public.matches mm on mm.id = pl.match_id where pl.created_at >= since
  ),
  checks as (
    select pl.test, count(k.id) n, count(k.id) filter (where k.met) yes
    from pl left join public.meet_checkins k on k.plan_id = pl.id where pl.status = 'accepted' group by pl.id, pl.test
  ),
  rep as (select public.any_test(reporter_id, reported_id) test from public.reports where created_at >= since),
  blk as (select public.any_test(blocker_id, blocked_id) test from public.blocks where created_at >= since)
  select jsonb_build_object(
    'since', since::date,
    'registrations', (select jsonb_build_object('pilot', count(*) filter (where not test), 'test', count(*) filter (where test)) from regs),
    'no_profile', (select count(*) from regs where no_profile),
    'approved', (select jsonb_build_object('pilot', count(*) filter (where not is_test), 'test', count(*) filter (where is_test)) from live where status = 'approved'),
    'pending', (select jsonb_build_object('pilot', count(*) filter (where not is_test), 'test', count(*) filter (where is_test)) from live where status = 'pending'),
    'completed_profiles', (select jsonb_build_object('pilot', count(*) filter (where not test), 'test', count(*) filter (where test)) from complete),
    'with_upcoming_routes', (select jsonb_build_object('pilot', count(*) filter (where not test), 'test', count(*) filter (where test)) from routed),
    'route_overlaps', (select jsonb_build_object('pilot', count(*) filter (where not test), 'test', count(*) filter (where test)) from crossings),
    'discoverable_overlaps', (select jsonb_build_object('pilot', count(*) filter (where not test), 'test', count(*) filter (where test)) from crossings where visible),
    'likes', (select jsonb_build_object('pilot', count(*) filter (where not test), 'test', count(*) filter (where test)) from lk),
    'matches', (select jsonb_build_object('pilot', count(*) filter (where not test), 'test', count(*) filter (where test)) from m),
    'conversations', (select jsonb_build_object('pilot', count(*) filter (where not test), 'test', count(*) filter (where test)) from convo),
    'plans_proposed', (select jsonb_build_object('pilot', count(*) filter (where not test), 'test', count(*) filter (where test)) from pl),
    'plans_accepted', (select jsonb_build_object('pilot', count(*) filter (where not test), 'test', count(*) filter (where test)) from pl where status = 'accepted'),
    'meetings_confirmed', (select jsonb_build_object('pilot', count(*) filter (where not test), 'test', count(*) filter (where test)) from checks where n = 2 and yes = 2),
    'meetings_one_yes', (select jsonb_build_object('pilot', count(*) filter (where not test), 'test', count(*) filter (where test)) from checks where n = 1 and yes = 1),
    'reports', (select jsonb_build_object('pilot', count(*) filter (where not test), 'test', count(*) filter (where test)) from rep),
    'blocks', (select jsonb_build_object('pilot', count(*) filter (where not test), 'test', count(*) filter (where test)) from blk)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_pilot_dashboard() from public, anon;
grant execute on function public.admin_pilot_dashboard() to authenticated;
