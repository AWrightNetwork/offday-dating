-- Emergency pause (29 Dec 2026). Definition: Claude Doc "Proposal: emergency pause for Off Day".
-- One switch, for admins, that freezes everything between members on website and app at once, while every member's
-- own safety and privacy controls keep working. Enforced by the database, so an old app build, a cached page or a
-- direct request can't get round it (the same approach as the private access gate).
--
-- Stops while paused (members; admins are never paused):
--   functions: like_member, pass_member, propose_plan, suggest_plan_time, respond_plan (accept or decline; cancelling
--              a plan still works, so nobody is held to a meeting), submit_for_review, redeem_invite
--   direct writes: sending a message; creating a profile; changing name, role, home city, bio or mode; adding or
--              changing dates; adding a photo; undoing a pass; uploading to the photos bucket
--   reads: discover_feed and crossroads return nothing
--   notifications: none pushed to members (admin alerts and urgent reports still go out); none sent afterwards
-- Still works, always: sign-in and sign-out, reading chats and matched profiles, report, block, unblock, unmatch,
--   mute, delete the account, remove a photo (and the renumbering after it), remove a date, privacy switches
--   (including the private tour and company names used only to hide you), notification switches, "Did you meet?",
--   marking things read, cancelling a plan.
--
-- Table checks fire only for a member's own direct writes (current_user = 'authenticated'). Inside the database's own
-- functions (security definer, run as the owner) they stay out of the way, so block and unmatch, which write passes
-- and plans themselves, and the automatic hold a report puts on someone, keep working. The functions that stop are
-- checked at their entry point instead.
--
-- Every function below that a member can call is either in the stop list or the keep list; the database test fails on
-- one in neither (tests/db/privacy.test.mjs, "Emergency pause").
-- Rollback: supabase/rollback/20261229_emergency_pause_rollback.sql

-- ---------------------------------------------------------------- state: one row
create table if not exists public.app_pause (
  id             boolean primary key default true check (id),
  paused         boolean not null default false,
  member_message text check (member_message is null or char_length(member_message) between 1 and 200),
  reason         text check (reason is null or char_length(reason) <= 500),
  set_by         uuid,
  set_at         timestamptz,
  reminded_at    timestamptz
);
insert into public.app_pause (id) values (true) on conflict (id) do nothing;
alter table public.app_pause enable row level security;
revoke all on public.app_pause from public, anon, authenticated;

create or replace function public.app_paused()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select paused from public.app_pause where id), false);
$$;
revoke all on function public.app_paused() from public, anon, authenticated;

-- Paused for the person asking: a signed-in member who isn't an admin. The database's own jobs (no signed-in person)
-- and the website's server (service role) are never paused.
create or replace function public.paused_for_me()
returns boolean language sql stable security definer set search_path = public as $$
  select public.app_paused() and auth.uid() is not null and not public.is_admin();
$$;
revoke all on function public.paused_for_me() from public, anon;
grant execute on function public.paused_for_me() to authenticated;   -- used inside the photos bucket policy

create or replace function public.require_not_paused()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if public.paused_for_me() then
    raise exception 'Off Day is paused for a moment. You can still report, block and manage your account.'
      using errcode = 'P0001', hint = 'paused';
  end if;
end $$;
revoke all on function public.require_not_paused() from public, anon, authenticated;

-- What every screen needs for the banner. Nothing about who paused it or why. Open to visitors too (the sign-in screen).
create or replace function public.app_pause_state()
returns table (paused boolean, member_message text)
language sql stable security definer set search_path = public as $$
  select p.paused, case when p.paused then p.member_message end from public.app_pause p where p.id;
$$;
revoke all on function public.app_pause_state() from public;
grant execute on function public.app_pause_state() to anon, authenticated, service_role;

-- ---------------------------------------------------------------- admin alerts
alter table public.notifications drop constraint if exists notifications_alert_check;
alter table public.notifications add constraint notifications_alert_check
  check (alert is null or alert in ('new_account', 'new_account_unlisted', 'access_change', 'member_removed',
                                    'signin_failures', 'app_paused', 'app_resumed', 'app_still_paused'));

-- Every admin, every time (no quiet period: a pause, a resume and a second pause must each reach everyone).
create or replace function public.alert_admins_now(alert_type text)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, kind, alert)
  select a.user_id, 'admin_alert', alert_type from public.admins a
  where exists (select 1 from public.profiles p where p.id = a.user_id);
$$;
revoke all on function public.alert_admins_now(text) from public, anon, authenticated;

-- ---------------------------------------------------------------- admin tools (logged, alert every admin)
create or replace function public.admin_pause(reason text, member_message text default null)
returns boolean language plpgsql security definer set search_path = public as $$
#variable_conflict use_variable
declare msg text := nullif(btrim(coalesce(member_message, '')), '');
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if char_length(btrim(coalesce(reason, ''))) < 5 then raise exception 'add a short reason'; end if;
  if char_length(msg) > 200 then raise exception 'keep the message to members under 200 characters'; end if;
  update public.app_pause set paused = true, member_message = msg, reason = btrim(reason), set_by = auth.uid(),
    set_at = now(), reminded_at = null
  where id and not paused;
  if not found then return false; end if;   -- already paused
  perform public.audit('app_paused', null, null, btrim(reason));
  perform public.alert_admins_now('app_paused');
  return true;
end $$;
revoke all on function public.admin_pause(text, text) from public, anon;
grant execute on function public.admin_pause(text, text) to authenticated;

create or replace function public.admin_resume(note text)
returns boolean language plpgsql security definer set search_path = public as $$
#variable_conflict use_variable
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if char_length(btrim(coalesce(note, ''))) < 5 then raise exception 'add a short reason'; end if;
  update public.app_pause set paused = false, member_message = null, reason = btrim(note), set_by = auth.uid(),
    set_at = now(), reminded_at = null
  where id and paused;
  if not found then return false; end if;   -- wasn't paused
  perform public.audit('app_resumed', null, null, btrim(note));
  perform public.alert_admins_now('app_resumed');
  return true;
end $$;
revoke all on function public.admin_resume(text) from public, anon;
grant execute on function public.admin_resume(text) to authenticated;

create or replace function public.admin_pause_status()
returns table (paused boolean, member_message text, reason text, set_at timestamptz, set_by_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return query select p.paused, p.member_message, p.reason, p.set_at,
    (select first_name from public.profiles where id = p.set_by)
  from public.app_pause p where p.id;
end $$;
revoke all on function public.admin_pause_status() from public, anon;
grant execute on function public.admin_pause_status() to authenticated;

-- No automatic end. After 12 hours paused, and every 12 hours after that, every admin is reminded.
create or replace function public.pause_reminder()
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.app_pause set reminded_at = now()
  where id and paused and set_at < now() - interval '12 hours'
    and (reminded_at is null or reminded_at < now() - interval '12 hours');
  if not found then return false; end if;
  perform public.alert_admins_now('app_still_paused');
  return true;
end $$;
revoke all on function public.pause_reminder() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.unschedule(jobid) from cron.job where jobname = 'offday-pause-reminder';
    perform cron.schedule('offday-pause-reminder', '37 * * * *', 'select public.pause_reminder()');
  end if;
end $$;

-- ---------------------------------------------------------------- member functions that stop
-- Each keeps the access gate first (require_app_access), then the pause check, then its body (<name>__core).
-- Functions changed after the gate as plain bodies (submit_for_review, suggest_plan_time) are split the same way here,
-- so from now on every one of them is a wrapper plus a core: change the core and restate the wrapper.
do $$
declare
  f record; core text; call_args text; body text; vol text; guard text;
  stops text[] := array['like_member', 'pass_member', 'propose_plan', 'suggest_plan_time', 'respond_plan',
                        'submit_for_review', 'redeem_invite'];
begin
  for f in
    select p.oid, p.proname, p.proretset, p.provolatile, p.pronargs,
           pg_get_function_arguments(p.oid) args, pg_get_function_identity_arguments(p.oid) idargs,
           pg_get_function_result(p.oid) res, oidvectortypes(p.proargtypes) types
    from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
    where ns.nspname = 'public' and p.prokind = 'f' and p.proname = any (stops)
  loop
    core := f.proname || '__core';
    if to_regprocedure(format('public.%I(%s)', core, f.types)) is null then
      execute format('alter function public.%I(%s) rename to %I', f.proname, f.idargs, core);
      execute format('revoke all on function public.%I(%s) from public, anon, authenticated', core, f.idargs);
    end if;
    call_args := (select coalesce(string_agg('$' || i, ', ' order by i), '') from generate_series(1, f.pronargs) i);
    vol := case f.provolatile when 'i' then 'immutable' when 's' then 'stable' else 'volatile' end;
    if f.proretset then body := format('return query select * from public.%I(%s);', core, call_args);
    elsif f.res = 'void' then body := format('perform public.%I(%s);', core, call_args);
    else body := format('return public.%I(%s);', core, call_args);
    end if;
    -- Cancelling a plan stays possible while paused: nobody is held to a meeting.
    guard := case when f.proname = 'respond_plan'
                  then 'if $2 is distinct from ''cancelled'' then perform public.require_not_paused(); end if; '
                  else 'perform public.require_not_paused(); ' end;
    execute format('create or replace function public.%I(%s) returns %s language plpgsql %s security definer set search_path = public as %L',
                   f.proname, f.args, f.res, vol,
                   'begin perform public.require_app_access(); ' || guard || body || ' end');
    execute format('revoke all on function public.%I(%s) from public, anon', f.proname, f.idargs);
    execute format('grant execute on function public.%I(%s) to authenticated', f.proname, f.idargs);
    execute format('comment on function public.%I(%s) is %L', f.proname, f.idargs,
                   'Gated by require_app_access, then require_not_paused (emergency pause, 29 Dec 2026). Body: ' || core);
  end loop;
end $$;

-- Discover and Crossroads show nobody while paused (a fake-profile wave stops being seen).
do $$
declare f record; call_args text;
begin
  for f in
    select p.proname, p.pronargs, pg_get_function_arguments(p.oid) args, pg_get_function_identity_arguments(p.oid) idargs,
           pg_get_function_result(p.oid) res
    from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
    where ns.nspname = 'public' and p.prokind = 'f' and p.proname in ('discover_feed', 'crossroads')
  loop
    call_args := (select coalesce(string_agg('$' || i, ', ' order by i), '') from generate_series(1, f.pronargs) i);
    execute format('create or replace function public.%I(%s) returns %s language plpgsql stable security definer set search_path = public as %L',
                   f.proname, f.args, f.res,
                   format('begin perform public.require_app_access(); if public.paused_for_me() then return; end if; '
                          'return query select * from public.%I(%s); end', f.proname || '__core', call_args));
    execute format('revoke all on function public.%I(%s) from public, anon', f.proname, f.idargs);
    execute format('grant execute on function public.%I(%s) to authenticated', f.proname, f.idargs);
    execute format('comment on function public.%I(%s) is %L', f.proname, f.idargs,
                   'Gated by require_app_access; returns nothing while paused (emergency pause, 29 Dec 2026). Body: ' || f.proname || '__core');
  end loop;
end $$;

-- ---------------------------------------------------------------- a member's own direct writes
create or replace function public.pause_guard_write()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user <> 'authenticated' or not public.paused_for_me() then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_table_name = 'profiles' and tg_op = 'UPDATE' then
    -- Privacy switches and the private names used only for hiding still change; what others see does not.
    if new.first_name is not distinct from old.first_name and new.role_category_id is not distinct from old.role_category_id
       and new.role_title is not distinct from old.role_title and new.home_city_id is not distinct from old.home_city_id
       and new.bio is not distinct from old.bio and new.mode is not distinct from old.mode then
      return new;
    end if;
  elsif tg_table_name = 'photos' and tg_op = 'UPDATE' then
    -- Renumbering after a photo is removed (or a reorder) still works; swapping in a new picture does not.
    if new.storage_path is not distinct from old.storage_path and new.user_id is not distinct from old.user_id then
      return new;
    end if;
  end if;
  -- The same words as require_not_paused (raised here: this check runs with the member's own rights).
  raise exception 'Off Day is paused for a moment. You can still report, block and manage your account.'
    using errcode = 'P0001', hint = 'paused';
end $$;
revoke all on function public.pause_guard_write() from public, anon, authenticated;

drop trigger if exists pause_guard on public.messages;
create trigger pause_guard before insert on public.messages for each row execute function public.pause_guard_write();
drop trigger if exists pause_guard on public.profiles;
create trigger pause_guard before insert or update on public.profiles for each row execute function public.pause_guard_write();
drop trigger if exists pause_guard on public.stops;
create trigger pause_guard before insert or update on public.stops for each row execute function public.pause_guard_write();
drop trigger if exists pause_guard on public.photos;
create trigger pause_guard before insert or update on public.photos for each row execute function public.pause_guard_write();
drop trigger if exists pause_guard on public.passes;
create trigger pause_guard before delete on public.passes for each row execute function public.pause_guard_write();

-- Photos bucket (Supabase Storage): no new uploads while paused; removing files still works. Skipped where the
-- storage schema does not exist (the PGlite tests).
do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists emergency_pause_photos on storage.objects';
    execute $p$create policy emergency_pause_photos on storage.objects as restrictive for insert to authenticated
               with check (bucket_id <> 'photos' or not public.paused_for_me())$p$;
  end if;
end $$;

-- ---------------------------------------------------------------- notifications: none pushed to members while paused
-- The notification row is still made (it shows in the app's own lists afterwards), but nothing buzzes a phone, and
-- nothing is pushed after the pause either: the website only pushes notifications under 15 minutes old.
create or replace function public.on_notification_push()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.read_at is null and (not public.app_paused() or new.kind in ('admin_alert', 'urgent_report')) then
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
