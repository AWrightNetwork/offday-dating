-- Rollback for 20261229000100_emergency_pause.sql. Takes the pause out completely; behaviour is exactly as before.
-- Every member function keeps its access gate: the seven functions that stopped while paused become gate-only
-- wrappers around their core again (submit_for_review and suggest_plan_time stay split into wrapper and core, which
-- behaves the same as their earlier single body). The admin log keeps its pause and resume entries (append-only).
begin;

-- 1. Direct writes
drop trigger if exists pause_guard on public.messages;
drop trigger if exists pause_guard on public.profiles;
drop trigger if exists pause_guard on public.stops;
drop trigger if exists pause_guard on public.photos;
drop trigger if exists pause_guard on public.passes;
drop function if exists public.pause_guard_write();
do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists emergency_pause_photos on storage.objects';
  end if;
end $$;

-- 2. Member functions: gate only, as the access gate made them
do $$
declare f record; call_args text; body text; vol text;
begin
  for f in
    select p.proname, p.proretset, p.provolatile, p.pronargs, pg_get_function_arguments(p.oid) args,
           pg_get_function_identity_arguments(p.oid) idargs, pg_get_function_result(p.oid) res
    from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
    where ns.nspname = 'public' and p.prokind = 'f'
      and p.proname in ('like_member', 'pass_member', 'propose_plan', 'suggest_plan_time', 'respond_plan',
                        'submit_for_review', 'redeem_invite', 'discover_feed', 'crossroads')
  loop
    call_args := (select coalesce(string_agg('$' || i, ', ' order by i), '') from generate_series(1, f.pronargs) i);
    vol := case f.provolatile when 'i' then 'immutable' when 's' then 'stable' else 'volatile' end;
    if f.proretset then body := format('return query select * from public.%I(%s);', f.proname || '__core', call_args);
    elsif f.res = 'void' then body := format('perform public.%I(%s);', f.proname || '__core', call_args);
    else body := format('return public.%I(%s);', f.proname || '__core', call_args);
    end if;
    execute format('create or replace function public.%I(%s) returns %s language plpgsql %s security definer set search_path = public as %L',
                   f.proname, f.args, f.res, vol, 'begin perform public.require_app_access(); ' || body || ' end');
    execute format('revoke all on function public.%I(%s) from public, anon', f.proname, f.idargs);
    execute format('grant execute on function public.%I(%s) to authenticated', f.proname, f.idargs);
    execute format('comment on function public.%I(%s) is %L', f.proname, f.idargs,
                   'Gated by require_app_access (private access gate, 9 Dec 2026). Body: ' || f.proname || '__core');
  end loop;
end $$;

-- 3. Notifications pushed as before
create or replace function public.on_notification_push()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.read_at is null then
    perform net.http_post(
      url := 'https://app.offdaydating.com/api/push/dispatch',
      body := jsonb_build_object('id', new.id),
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 5000);
  end if;
  return new;
exception when others then
  return new;  -- push is best-effort; never block the notification itself
end $$;
revoke all on function public.on_notification_push() from public, anon, authenticated;

-- 4. Admin tools, the reminder and the state
do $$
begin
  if to_regnamespace('cron') is not null then
    perform cron.unschedule(jobid) from cron.job where jobname = 'offday-pause-reminder';
  end if;
end $$;
drop function if exists public.admin_pause(text, text);
drop function if exists public.admin_resume(text);
drop function if exists public.admin_pause_status();
drop function if exists public.pause_reminder();
drop function if exists public.alert_admins_now(text);
drop function if exists public.app_pause_state();
drop function if exists public.require_not_paused();
drop function if exists public.paused_for_me();
drop function if exists public.app_paused();
drop table if exists public.app_pause;

delete from public.notifications where alert in ('app_paused', 'app_resumed', 'app_still_paused');
alter table public.notifications drop constraint if exists notifications_alert_check;
alter table public.notifications add constraint notifications_alert_check
  check (alert is null or alert in ('new_account', 'new_account_unlisted', 'access_change', 'member_removed', 'signin_failures'));

commit;
