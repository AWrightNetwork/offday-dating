-- How many people cross your route, as a number only. For the end of onboarding, so members waiting
-- for approval see what their route already gives them. Approved by Aubrey on 2026-12-01.
--
-- Privacy:
-- * Returns one number. Never names, cities, dates or which stop matched.
-- * Returns null below 3, so nobody can add a single city and date to test whether one person is there.
-- * Counts only people who could see each other once approved: approved, not snoozed, not blocked,
--   compatible "here for", and the hide-from-tour and hide-from-company rules both ways.
-- * Leaves out anyone using "reveal my city on the day", whatever the date.
-- * Suspended members get null.
create or replace function public.my_route_count()
returns integer language sql stable security definer set search_path = public as $$
  with me as (
    select p.* from public.profiles p where p.id = auth.uid() and p.status in ('pending', 'approved')
  ), hits as (
    select distinct t.id
    from me
    join public.stops s on s.user_id = me.id
    join public.cities c on c.id = s.city_id
    join public.stops o on o.stop_date = s.stop_date and o.city_id = s.city_id and o.user_id <> me.id
    join public.profiles t on t.id = o.user_id
    where s.stop_date >= (now() at time zone c.timezone)::date
      and t.status = 'approved' and not t.snoozed and not t.reveal_city_on_day
      and not public.is_blocked_between(me.id, t.id)
      and (me.mode = 'both' or t.mode = 'both' or me.mode = t.mode)
      and not ((me.hide_from_own_tour or t.hide_from_own_tour)
               and coalesce(public.norm_text(me.tour_name) = public.norm_text(t.tour_name), false))
      and not ((me.hide_from_company or t.hide_from_company)
               and coalesce(public.norm_text(me.company) = public.norm_text(t.company), false))
  )
  select case when count(*) >= 3 then count(*)::integer end from hits;
$$;
revoke all on function public.my_route_count() from public, anon;
grant execute on function public.my_route_count() to authenticated;
