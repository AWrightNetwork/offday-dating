-- Rollback for 20261231000100_snooze_both_ways: restores pair_visible exactly as 20261201001100 defined it
-- (snooze hides a member from others only). Nothing else changes; no data is touched.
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
