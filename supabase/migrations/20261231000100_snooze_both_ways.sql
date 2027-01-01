-- Snooze works both ways (31 Dec 2026, approved by Aubrey as behaviour; NOT APPLIED: database change for review).
--
-- Before: a snoozed member was hidden from others, but could still browse Discover and Crossroads and send likes.
-- After: snoozing is a break from dating. While snoozed, a member:
--   * is hidden from other members' Discover and Crossroads (unchanged);
--   * sees no one in Discover or Crossroads and cannot like anyone (new);
--   * gets no "someone new is on your dates" alerts, and causes none (new for the first part);
--   * keeps every existing match, chat and plan: those never go through this rule (can_view_profile allows an
--     active match; messages and plans check the match, not visibility).
-- Turning snooze off brings everything back at once; nothing is deleted or reset. Likes sent before snoozing stay.
--
-- One rule, one change: pair_visible() is the single place that decides whether two members can see each other
-- (20261201001100). Its callers: can_discover (Discover, Crossroads, profile cards, likes, crossroad alerts),
-- my_route_count (onboarding), admin_pilot_stats (counts). Adding "the viewer is not snoozed" changes all of them
-- together. The only other effect: pilot stats stop counting crossings where the first member is snoozed, which
-- was an inconsistency (only the second member's snooze was checked before).
-- Not a member-callable function (revoked from everyone), so the access gate and the emergency pause are unaffected.
-- Rollback: supabase/rollback/20261231_snooze_both_ways_rollback.sql restores the previous definition exactly.
create or replace function public.pair_visible(viewer uuid, target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.profiles v, public.profiles t
    where v.id = viewer and t.id = target and v.id <> t.id
      and v.safety_hold_at is null and t.safety_hold_at is null
      and not v.snoozed and not t.snoozed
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
