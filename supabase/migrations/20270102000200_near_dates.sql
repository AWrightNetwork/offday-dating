-- Level 2 overlap, "near dates" (approved IN PRINCIPLE by Aubrey, 1 Jan 2027: build the privacy controls and the
-- experience in development first). DEVELOPMENT ONLY: not for production until its own package is approved.
--
-- Same city, different dates, with the dates shown plainly. Rules (Aubrey, 1 Jan):
--   * a member switch, OFF by default; members opt in during setup (UI to come);
--   * only dates in the same city (stops are stored under their metro, so suburbs count), within 7 days either side;
--   * only between people who can already see each other (can_discover: both approved, the one visibility rule,
--     blocks, snooze, own-tour and company hiding).
-- Choices made here, flagged for Aubrey with the package:
--   * both ways: you see others' near dates only while your own switch is on (no looking without sharing);
--   * never anyone using "reveal my city on the day" (their dates aren't shown before the day anywhere else either);
--   * only their dates in that one city, never the rest of their route; no times, no day type;
--   * nobody already on the same day in that city (that is Crossroads, level 1), and no date on which you also have
--     a stop there (that would also be level 1);
--   * past dates never: each stop's "today" is its city's.
-- Existing functions are untouched; this adds one column and one read.

alter table public.profiles add column if not exists show_near_dates boolean not null default false;
grant update (show_near_dates) on public.profiles to authenticated;
grant insert (show_near_dates) on public.profiles to authenticated;

create or replace function public.near_dates()
returns table (stop_date date, city_name text, region text, country text, people jsonb)
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  perform public.require_app_access();
  if me is null then raise exception 'not signed in' using errcode = '42501'; end if;
  -- Your own switch off: nothing, not even an empty list per stop.
  if not coalesce((select p.show_near_dates from public.profiles p where p.id = me), false) then return; end if;
  return query
    select s.stop_date, c.name, c.region, c.country,
           jsonb_agg(jsonb_build_object(
             'id', x.id, 'first_name', x.first_name, 'role_title', x.role_title, 'photo', x.photo,
             'match_id', public.active_match_id(me, x.id), 'dates', x.dates) order by x.nearest, x.first_name)
    from public.stops s
    join public.cities c on c.id = s.city_id
    cross join lateral (
      select p.id, p.first_name, p.role_title,
             (select ph.storage_path from public.photos ph where ph.user_id = p.id order by ph.position limit 1) as photo,
             jsonb_agg(o.stop_date order by o.stop_date) as dates,
             min(abs(o.stop_date - s.stop_date)) as nearest
      from public.stops o join public.profiles p on p.id = o.user_id
      where o.city_id = s.city_id and o.user_id <> me
        and o.stop_date between s.stop_date - 7 and s.stop_date + 7
        and o.stop_date <> s.stop_date
        and o.stop_date >= (now() at time zone c.timezone)::date
        and p.show_near_dates and not p.reveal_city_on_day
        and public.can_discover(me, p.id)
        -- already on your exact day here: Crossroads shows them; leave them out of this stop
        and not exists (select 1 from public.stops same where same.user_id = p.id and same.city_id = s.city_id
                        and same.stop_date = s.stop_date)
        -- a date you are also here: that's a level 1 crossing, not a near date
        and not exists (select 1 from public.stops mine where mine.user_id = me and mine.city_id = s.city_id
                        and mine.stop_date = o.stop_date)
      group by p.id, p.first_name, p.role_title
      limit 30
    ) x
    where s.user_id = me and s.stop_date >= (now() at time zone c.timezone)::date
    group by s.stop_date, c.name, c.region, c.country
    order by s.stop_date;
end; $$;
revoke all on function public.near_dates() from public, anon;
grant execute on function public.near_dates() to authenticated;
comment on function public.near_dates() is 'Level 2 overlap (development). Checks require_app_access itself; reads only.';
