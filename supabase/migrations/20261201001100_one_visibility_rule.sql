-- One place for "can these two people see each other?" (code cleanup, no change in behavior).
-- Before this, Discover/Crossroads (can_discover) and the onboarding route count (my_route_count) each
-- carried their own copy of the rules, which could drift apart. Both now call pair_visible().

-- The rules that apply between two members whatever their approval status:
-- neither on a safety hold, the other not snoozed, no block either way, compatible "here for",
-- and the hide-from-own-tour and hide-from-company settings, honored if either side asks.
create or replace function public.pair_visible(viewer uuid, target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.profiles v, public.profiles t
    where v.id = viewer and t.id = target and v.id <> t.id
      and v.safety_hold_at is null and t.safety_hold_at is null
      and not t.snoozed
      and not public.is_blocked_between(v.id, t.id)
      and (v.mode = 'both' or t.mode = 'both' or v.mode = t.mode)
      -- coalesce: a blank tour or company never counts as "the same"
      and not ((v.hide_from_own_tour or t.hide_from_own_tour)
               and coalesce(public.norm_text(v.tour_name) = public.norm_text(t.tour_name), false))
      and not ((v.hide_from_company or t.hide_from_company)
               and coalesce(public.norm_text(v.company) = public.norm_text(t.company), false))
  );
$$;
revoke all on function public.pair_visible(uuid, uuid) from public, anon, authenticated;

-- Discover, Crossroads, profiles, likes and alerts: both approved, plus the shared rules.
create or replace function public.can_discover(viewer uuid, target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles v, public.profiles t
                 where v.id = viewer and t.id = target and v.status = 'approved' and t.status = 'approved')
     and public.pair_visible(viewer, target);
$$;

-- Onboarding route count: you may still be pending; the people counted must be approved, must not use
-- "reveal my city on the day", and must pass the same shared rules. A number only, hidden below 3.
create or replace function public.my_route_count()
returns integer language sql stable security definer set search_path = public as $$
  with me as (
    select p.id from public.profiles p where p.id = auth.uid() and p.status in ('pending', 'approved')
  ), hits as (
    select distinct t.id
    from me
    join public.stops s on s.user_id = me.id
    join public.cities c on c.id = s.city_id
    join public.stops o on o.stop_date = s.stop_date and o.city_id = s.city_id and o.user_id <> me.id
    join public.profiles t on t.id = o.user_id
    where s.stop_date >= (now() at time zone c.timezone)::date
      and t.status = 'approved' and not t.reveal_city_on_day
      and public.pair_visible(me.id, t.id)
  )
  select case when count(*) >= 3 then count(*)::integer end from hits;
$$;
