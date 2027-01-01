-- "Say yes to" (approved for DEVELOPMENT 1 Jan 2027; the list is a draft until Aubrey locks it).
-- NOT for production until its own package is approved.
-- Up to five picks from a curated list. No free text, so nothing to moderate. Existing profile functions are untouched:
-- picks are read through yes_to_for(), which only returns people you can already see (the one visibility rule) or
-- have an active match with, so this adds no new way to find anyone.

create table if not exists public.yes_to_options (key text primary key, active boolean not null default true);
alter table public.yes_to_options enable row level security;
revoke all on public.yes_to_options from public, anon, authenticated;
insert into public.yes_to_options (key) values
  ('tacos'),
  ('local_diner'),
  ('late_food'),
  ('coffee_crawl'),
  ('farmers_market'),
  ('street_food'),
  ('long_brunch'),
  ('cant_get_home'),
  ('tea_house'),
  ('show_as_fan'),
  ('jazz_club'),
  ('comedy'),
  ('karaoke'),
  ('open_mic'),
  ('mocktails'),
  ('alcohol_free_night'),
  ('sunrise_hike'),
  ('sunset_high'),
  ('long_walk'),
  ('bikes'),
  ('climbing'),
  ('new_city_gym'),
  ('yoga'),
  ('pickup_game'),
  ('beach_lake'),
  ('museums'),
  ('record_shops'),
  ('bookshops'),
  ('vintage'),
  ('architecture'),
  ('matinee'),
  ('live_sports'),
  ('laundromat_coffee'),
  ('city_not_venue'),
  ('lost_on_purpose'),
  ('day_trip'),
  ('tourist_day'),
  ('nap_late_plan'),
  ('spa_sauna'),
  ('picnic')
on conflict (key) do nothing;

alter table public.profiles add column if not exists yes_to text[] not null default '{}'
  check (cardinality(yes_to) <= 5);
grant update (yes_to) on public.profiles to authenticated;
grant insert (yes_to) on public.profiles to authenticated;

-- Only active keys, no repeats, in a tidy order.
create or replace function public.yes_to_clean() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.yes_to is null then new.yes_to := '{}'; end if;
  if exists (select 1 from unnest(new.yes_to) k where not exists (select 1 from public.yes_to_options o where o.key = k and o.active)) then
    raise exception 'yes_to_invalid: That choice isn''t available. Pick from the list.' using errcode = 'P0001';
  end if;
  new.yes_to := array(select distinct k from unnest(new.yes_to) k order by k);
  if cardinality(new.yes_to) > 5 then raise exception 'yes_to_invalid: Pick up to five.' using errcode = 'P0001'; end if;
  return new;
end; $$;
revoke all on function public.yes_to_clean() from public, anon, authenticated;
drop trigger if exists profiles_yes_to on public.profiles;
create trigger profiles_yes_to before insert or update of yes_to on public.profiles
  for each row execute function public.yes_to_clean();

-- Picks for people you can already see, or have an active match with. Nothing else.
create or replace function public.yes_to_for(targets uuid[])
returns table (user_id uuid, yes_to text[])
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  perform public.require_app_access();
  if me is null then raise exception 'not signed in' using errcode = '42501'; end if;
  return query
    select p.id, p.yes_to from public.profiles p
    where p.id = any(targets[1:100])
      and (p.id = me or public.can_discover(me, p.id)
           or exists (select 1 from public.matches m where m.user_a = least(me, p.id) and m.user_b = greatest(me, p.id) and m.ended_at is null));
end; $$;
revoke all on function public.yes_to_for(uuid[]) from public, anon;
grant execute on function public.yes_to_for(uuid[]) to authenticated;
