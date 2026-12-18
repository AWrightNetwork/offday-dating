-- Pilot dashboard (board E5): "Waiting for approval" counted only the retired 'pending' status, so since the
-- membership lifecycle (20261210000510) put applicants 'in_review' it always showed 0; route overlaps also left them
-- out. Same function, counting in_review (and any leftover pending) as waiting. Admin-only; no data changed.
-- Rollback: supabase/rollback/20261218_pilot_dashboard_in_review_rollback.sql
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
      join public.profiles pa on pa.id = a.user_id and pa.removed_at is null and pa.status in ('approved', 'in_review', 'pending')
      join public.profiles pb on pb.id = b.user_id and pb.removed_at is null and pb.status in ('approved', 'in_review', 'pending')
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
    'pending', (select jsonb_build_object('pilot', count(*) filter (where not is_test), 'test', count(*) filter (where is_test)) from live where status in ('in_review', 'pending')),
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
