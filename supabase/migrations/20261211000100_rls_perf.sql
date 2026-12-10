-- Performance at scale (advisor findings, 9 Dec 2026). No change to who can see what.
-- 1. Privacy rules read the signed-in member once per query instead of once per row.
-- 2. Index every foreign key so deletes, joins and block checks stay fast.
-- Rollback: supabase/rollback/20261210_rls_perf_rollback.sql

alter policy blocks_own_read on public.blocks
  using (blocker_id = (select auth.uid()));
alter policy likes_own_read on public.likes
  using (liker_id = (select auth.uid()));
alter policy mutes_own on public.match_mutes
  using (user_id = (select auth.uid()))
  with check ((user_id = (select auth.uid())) and public.can_send_in(match_id));
alter policy matches_participants on public.matches
  using (((select auth.uid()) = user_a) or ((select auth.uid()) = user_b));
alter policy meet_checkins_own on public.meet_checkins
  using (user_id = (select auth.uid()));
alter policy messages_read on public.messages
  using (exists (select 1 from public.matches m where m.id = messages.match_id and ((select auth.uid()) = m.user_a or (select auth.uid()) = m.user_b)));
alter policy messages_send on public.messages
  with check ((sender_id = (select auth.uid())) and public.can_send_in(match_id));
alter policy notifications_own_read on public.notifications
  using (user_id = (select auth.uid()));
alter policy notifications_own_update on public.notifications
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
alter policy passes_own_delete on public.passes
  using (user_id = (select auth.uid()));
alter policy passes_own_read on public.passes
  using (user_id = (select auth.uid()));
alter policy photos_own on public.photos
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
alter policy profiles_own_insert on public.profiles
  with check (id = (select auth.uid()));
alter policy profiles_own_read on public.profiles
  using ((id = (select auth.uid())) or public.is_admin());
alter policy profiles_own_update on public.profiles
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));
alter policy push_own on public.push_subscriptions
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
alter policy reports_insert on public.reports
  with check (reporter_id = (select auth.uid()));
alter policy reports_read on public.reports
  using ((reporter_id = (select auth.uid())) or public.is_admin());
alter policy stops_own on public.stops
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create index if not exists admin_audit_actor_fk_idx on public.admin_audit (actor);
create index if not exists admin_audit_report_id_fk_idx on public.admin_audit (report_id);
create index if not exists cities_metro_id_fk_idx on public.cities (metro_id);
create index if not exists invite_redemptions_user_id_fk_idx on public.invite_redemptions (user_id);
create index if not exists invites_created_by_fk_idx on public.invites (created_by);
create index if not exists match_mutes_match_id_fk_idx on public.match_mutes (match_id);
create index if not exists matches_ended_by_fk_idx on public.matches (ended_by);
create index if not exists matches_user_b_fk_idx on public.matches (user_b);
create index if not exists meet_checkins_city_id_fk_idx on public.meet_checkins (city_id);
create index if not exists meet_checkins_user_id_fk_idx on public.meet_checkins (user_id);
create index if not exists notifications_about_city_fk_idx on public.notifications (about_city);
create index if not exists notifications_about_plan_fk_idx on public.notifications (about_plan);
create index if not exists notifications_match_id_fk_idx on public.notifications (match_id);
create index if not exists passes_target_id_fk_idx on public.passes (target_id);
create index if not exists plans_city_id_fk_idx on public.plans (city_id);
create index if not exists plans_proposer_id_fk_idx on public.plans (proposer_id);
create index if not exists profiles_home_city_id_fk_idx on public.profiles (home_city_id);
create index if not exists profiles_role_category_id_fk_idx on public.profiles (role_category_id);
create index if not exists profiles_safety_hold_report_fk_idx on public.profiles (safety_hold_report);
create index if not exists reports_first_look_by_fk_idx on public.reports (first_look_by);
create index if not exists reports_reported_id_fk_idx on public.reports (reported_id);
create index if not exists stops_city_id_fk_idx on public.stops (city_id);
