-- Crossroads becomes the home screen.
-- 1. crossroads() returns more per person: role, whether you're matched, whether they live there,
--    how many times your routes cross from today on, and an off-day tier for sorting.
-- 2. A "new crossroads" alert when someone new lands on one of your upcoming dates.
--    One unread alert at a time per member, so a 90-stop routing upload never floods anyone.

-- ---------------------------------------------------------------- 1. richer feed
drop function if exists public.crossroads();
create function public.crossroads()
returns table (stop_date date, city_name text, region text, country text, my_day public.day_type,
               is_home boolean, people jsonb)
language sql stable security definer set search_path = public as $$
  with me as (select p.id, p.home_city_id from public.profiles p where p.id = auth.uid())
  select s.stop_date, c.name, c.region, c.country, s.day_type,
         coalesce(me.home_city_id = c.id, false),
         coalesce((
           select jsonb_agg(x.j order by x.tier, x.matched desc, x.first_name)
           from (
             select p.first_name,
                    (case when s.day_type = 'off' and o.day_type = 'off' then 0
                          when s.day_type = 'off' or o.day_type = 'off' then 1 else 2 end) as tier,
                    (public.active_match_id(me.id, p.id) is not null) as matched,
                    jsonb_build_object(
                      'id', p.id, 'first_name', p.first_name, 'role_title', p.role_title,
                      'their_day', o.day_type,
                      'photo', (select ph.storage_path from public.photos ph where ph.user_id = p.id order by ph.position limit 1),
                      'match_id', public.active_match_id(me.id, p.id),
                      'is_local', coalesce(p.home_city_id = c.id, false),
                      'crossings', (select count(*) from public.shared_stops(me.id, p.id)),
                      'tier', (case when s.day_type = 'off' and o.day_type = 'off' then 0
                                    when s.day_type = 'off' or o.day_type = 'off' then 1 else 2 end)
                    ) as j
             from public.stops o join public.profiles p on p.id = o.user_id
             where o.stop_date = s.stop_date and o.city_id = s.city_id and o.user_id <> me.id
               and public.can_discover(me.id, p.id)
               and (not p.reveal_city_on_day or s.stop_date <= (now() at time zone c.timezone)::date + 1)
           ) x
         ), '[]'::jsonb)
  from me
  join public.stops s on s.user_id = me.id
  join public.cities c on c.id = s.city_id
  where s.stop_date >= (now() at time zone c.timezone)::date
  order by s.stop_date;
$$;
revoke all on function public.crossroads() from public, anon;
grant execute on function public.crossroads() to authenticated;

-- ---------------------------------------------------------------- 2. new-crossroads alerts
alter table public.notifications
  add column if not exists about_date date,
  add column if not exists about_city smallint references public.cities (id) on delete set null;
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('match', 'message', 'approved', 'verified', 'plan', 'crossroad'));

-- Shared by the insert and update triggers. `changed` holds the stops that are new or moved.
create or replace function public.notify_new_crossroads(changed jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, kind, about_date, about_city)
  select distinct on (o.user_id) o.user_id, 'crossroad', o.stop_date, o.city_id
  from jsonb_to_recordset(changed) as n(user_id uuid, stop_date date, city_id smallint)
  join public.cities c on c.id = n.city_id
  join public.profiles pn on pn.id = n.user_id
  join public.stops o on o.stop_date = n.stop_date and o.city_id = n.city_id and o.user_id <> n.user_id
  where n.stop_date >= (now() at time zone c.timezone)::date
    and public.can_discover(o.user_id, n.user_id)
    and (not pn.reveal_city_on_day or n.stop_date <= (now() at time zone c.timezone)::date + 1)
    and not exists (select 1 from public.notifications x
                    where x.user_id = o.user_id and x.kind = 'crossroad' and x.read_at is null)
  order by o.user_id, o.stop_date;
$$;

create or replace function public.on_stops_inserted() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.notify_new_crossroads(
    (select coalesce(jsonb_agg(jsonb_build_object('user_id', n.user_id, 'stop_date', n.stop_date, 'city_id', n.city_id)), '[]')
     from new_rows n));
  return null;
end; $$;

create or replace function public.on_stops_updated() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.notify_new_crossroads(
    (select coalesce(jsonb_agg(jsonb_build_object('user_id', n.user_id, 'stop_date', n.stop_date, 'city_id', n.city_id)), '[]')
     from new_rows n
     where not exists (select 1 from old_rows o
                       where o.user_id = n.user_id and o.stop_date = n.stop_date and o.city_id = n.city_id)));
  return null;
end; $$;

drop trigger if exists stops_crossroads_ins on public.stops;
create trigger stops_crossroads_ins after insert on public.stops
  referencing new table as new_rows for each statement execute function public.on_stops_inserted();
drop trigger if exists stops_crossroads_upd on public.stops;
create trigger stops_crossroads_upd after update on public.stops
  referencing old table as old_rows new table as new_rows for each statement execute function public.on_stops_updated();

revoke all on function public.notify_new_crossroads(jsonb) from public, anon, authenticated;
revoke all on function public.on_stops_inserted() from public, anon, authenticated;
revoke all on function public.on_stops_updated() from public, anon, authenticated;

-- Opening Crossroads clears its alert.
create or replace function public.mark_crossroads_read()
returns void language sql security definer set search_path = public as $$
  update public.notifications set read_at = now()
  where user_id = auth.uid() and kind = 'crossroad' and read_at is null;
$$;
revoke all on function public.mark_crossroads_read() from public, anon;
grant execute on function public.mark_crossroads_read() to authenticated;
