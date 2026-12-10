-- Rollback for 20261210000200_rls_perf.sql: restores the original rule text and drops the new indexes.

drop index if exists public.admin_audit_actor_fk_idx;
drop index if exists public.admin_audit_report_id_fk_idx;
drop index if exists public.cities_metro_id_fk_idx;
drop index if exists public.invite_redemptions_user_id_fk_idx;
drop index if exists public.invites_created_by_fk_idx;
drop index if exists public.match_mutes_match_id_fk_idx;
drop index if exists public.matches_ended_by_fk_idx;
drop index if exists public.matches_user_b_fk_idx;
drop index if exists public.meet_checkins_city_id_fk_idx;
drop index if exists public.meet_checkins_user_id_fk_idx;
drop index if exists public.notifications_about_city_fk_idx;
drop index if exists public.notifications_about_plan_fk_idx;
drop index if exists public.notifications_match_id_fk_idx;
drop index if exists public.passes_target_id_fk_idx;
drop index if exists public.plans_city_id_fk_idx;
drop index if exists public.plans_proposer_id_fk_idx;
drop index if exists public.profiles_home_city_id_fk_idx;
drop index if exists public.profiles_role_category_id_fk_idx;
drop index if exists public.profiles_safety_hold_report_fk_idx;
drop index if exists public.reports_first_look_by_fk_idx;
drop index if exists public.reports_reported_id_fk_idx;
drop index if exists public.stops_city_id_fk_idx;

alter policy blocks_own_read on public.blocks
  using (blocker_id = auth.uid());
alter policy likes_own_read on public.likes
  using (liker_id = auth.uid());
alter policy mutes_own on public.match_mutes
  using (user_id = auth.uid())
  with check ((user_id = auth.uid()) and public.can_send_in(match_id));
alter policy matches_participants on public.matches
  using ((auth.uid() = user_a) or (auth.uid() = user_b));
alter policy meet_checkins_own on public.meet_checkins
  using (user_id = auth.uid());
alter policy messages_read on public.messages
  using (exists (select 1 from public.matches m where m.id = messages.match_id and (auth.uid() = m.user_a or auth.uid() = m.user_b)));
alter policy messages_send on public.messages
  with check ((sender_id = auth.uid()) and public.can_send_in(match_id));
alter policy notifications_own_read on public.notifications
  using (user_id = auth.uid());
alter policy notifications_own_update on public.notifications
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
alter policy passes_own_delete on public.passes
  using (user_id = auth.uid());
alter policy passes_own_read on public.passes
  using (user_id = auth.uid());
alter policy photos_own on public.photos
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
alter policy profiles_own_insert on public.profiles
  with check (id = auth.uid());
alter policy profiles_own_read on public.profiles
  using ((id = auth.uid()) or public.is_admin());
alter policy profiles_own_update on public.profiles
  using (id = auth.uid())
  with check (id = auth.uid());
alter policy push_own on public.push_subscriptions
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
alter policy reports_insert on public.reports
  with check (reporter_id = auth.uid());
alter policy reports_read on public.reports
  using ((reporter_id = auth.uid()) or public.is_admin());
alter policy stops_own on public.stops
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
