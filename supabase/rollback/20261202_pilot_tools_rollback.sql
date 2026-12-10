-- Rollback for 20261202000100_meet_checkins.sql and 20261202000200_banned_emails.sql.
-- Run only if the pilot-tools release must be undone. Roll the app back on Vercel first (previous deployment),
-- then run this in one transaction. Data collected since the release is lost: every check-in answer and
-- check-in notification, and every banned-email fingerprint (removed members could then sign up again).

begin;

-- Banned emails
drop trigger if exists profiles_refuse_banned on public.profiles;
drop function if exists public.refuse_banned_profile();
drop function if exists public.admin_unblock_email(text, text);
drop function if exists public.admin_banned_summary();
-- Put member removal back exactly as it was in 20261201000900_safety_admin.sql (no email block).
drop function if exists public.admin_remove_member(uuid, text, boolean, text);
create or replace function public.admin_remove_member(target uuid, note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if char_length(btrim(coalesce(note, ''))) < 5 then raise exception 'add a short reason'; end if;
  if target = auth.uid() then raise exception 'cannot remove yourself'; end if;
  update public.profiles set status = 'suspended', removed_at = coalesce(removed_at, now()), safety_hold_at = null, safety_hold_report = null
  where id = target;
  if not found then raise exception 'no such member'; end if;
  update public.matches set ended_at = now() where (user_a = target or user_b = target) and ended_at is null;
  perform public.audit('remove', target, null, note);
end; $$;
revoke all on function public.admin_remove_member(uuid, text) from public, anon;
grant execute on function public.admin_remove_member(uuid, text) to authenticated;
drop function if exists public.ban_member_email(uuid, text);
drop function if exists public.is_email_banned(text);
drop table if exists public.banned_emails;
drop function if exists public.email_fingerprint(text, int);
drop function if exists public.normalize_email(text);
drop function if exists public.ban_key_current();
drop function if exists public.ban_key(int);
drop function if exists public.hmac_sha256(bytea, bytea);
-- The Vault secret "offday_ban_key" is left in place (harmless); delete it in the dashboard if wanted.

-- "Did you meet?" check-in
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'offday-meet-checkins';
  end if;
end $$;
drop function if exists public.queue_meet_checkins(boolean, timestamptz);
drop function if exists public.queue_meet_checkins(boolean);
drop function if exists public.answer_meet_checkin(uuid, boolean);
-- Opening a chat goes back to marking everything in it read (as in 20261130000100_core_schema.sql).
create or replace function public.mark_match_read(target_match uuid)
returns void language sql security definer set search_path = public as $$
  update public.notifications set read_at = now()
  where user_id = auth.uid() and match_id = target_match and read_at is null;
$$;
drop function if exists public.admin_pilot_stats(int);
delete from public.notifications where kind = 'checkin';
drop index if exists public.notifications_checkin_once;
alter table public.notifications drop column if exists about_plan;
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('match', 'message', 'approved', 'verified', 'plan', 'crossroad', 'urgent_report'));
drop table if exists public.meet_checkins;

commit;
