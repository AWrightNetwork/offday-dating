-- Security alerts for admins (after the 9 Dec open sign-up incident).
-- 1. Every new sign-in account raises an alert; one whose email is NOT on the access list is flagged.
-- 2. Sensitive admin actions (access granted or revoked, removal, email unblocked) raise an alert.
-- 3. Failed sign-ins are recorded (email as a keyed fingerprint, never the address) and raise an
--    alert when they bunch up: 5 for one address or 20 in total within 15 minutes.
-- Alerts reach admins through the existing push route. The lock screen never shows an email,
-- name or reason; details stay in the admin screen. Events are admin-only and kept 90 days.
-- Rollback: supabase/rollback/20261210_security_alerts_rollback.sql

alter table public.notifications add column if not exists alert text
  check (alert is null or alert in ('new_account', 'new_account_unlisted', 'access_change', 'member_removed', 'signin_failures'));
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('match', 'message', 'approved', 'verified', 'plan', 'crossroad', 'urgent_report', 'checkin', 'admin_alert'));

create table if not exists public.security_events (
  id       bigint generated always as identity primary key,
  at       timestamptz not null default now(),
  kind     text not null check (kind in ('new_account', 'new_account_unlisted', 'access_granted', 'access_revoked',
                                         'member_removed', 'email_unblocked', 'signin_failure', 'signin_failures_alert')),
  user_id  uuid,               -- the account concerned, if any (no foreign key: kept after deletion)
  email_fp text,               -- keyed fingerprint of an email for failed sign-ins; never the address
  detail   text check (char_length(detail) <= 300)
);
create index if not exists security_events_at_idx on public.security_events (at desc);
create index if not exists security_events_fp_idx on public.security_events (email_fp, at desc);
alter table public.security_events enable row level security;
revoke all on public.security_events from public, anon, authenticated;

-- One alert to every admin. Quiet period: the same alert type is not repeated within 30 minutes,
-- except new accounts, which always alert (they should be rare while Off Day is private).
create or replace function public.alert_admins(alert_type text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if alert_type not like 'new_account%' and exists (
    select 1 from public.notifications where kind = 'admin_alert' and alert = alert_type and created_at > now() - interval '30 minutes') then
    return;
  end if;
  insert into public.notifications (user_id, kind, alert)
  select a.user_id, 'admin_alert', alert_type from public.admins a
  where exists (select 1 from public.profiles p where p.id = a.user_id);
end $$;
revoke all on function public.alert_admins(text) from public, anon, authenticated;

-- 1. New accounts
create or replace function public.on_new_account()
returns trigger language plpgsql security definer set search_path = public as $$
declare listed boolean := exists (select 1 from public.app_access x where x.email = lower(btrim(new.email)) and x.revoked_at is null);
begin
  insert into public.security_events (kind, user_id, detail)
  values (case when listed then 'new_account' else 'new_account_unlisted' end, new.id,
          case when listed then 'on access list' else 'NOT on access list' end);
  perform public.alert_admins(case when listed then 'new_account' else 'new_account_unlisted' end);
  return new;
end $$;
revoke all on function public.on_new_account() from public, anon, authenticated;
drop trigger if exists security_new_account on auth.users;
create trigger security_new_account after insert on auth.users for each row execute function public.on_new_account();

-- 2. Sensitive admin actions (from the append-only admin audit log)
create or replace function public.on_admin_audit()
returns trigger language plpgsql security definer set search_path = public as $$
declare k text := case new.action
  when 'access_granted' then 'access_granted' when 'access_revoked' then 'access_revoked'
  when 'remove' then 'member_removed' when 'member_removed' then 'member_removed'
  when 'email_unblocked' then 'email_unblocked' end;
begin
  if k is null then return new; end if;
  insert into public.security_events (kind, user_id, detail) values (k, new.member_id, 'by admin ' || coalesce(new.actor::text, 'system'));
  perform public.alert_admins(case when k = 'member_removed' then 'member_removed' else 'access_change' end);
  return new;
end $$;
revoke all on function public.on_admin_audit() from public, anon, authenticated;
drop trigger if exists security_admin_audit on public.admin_audit;
create trigger security_admin_audit after insert on public.admin_audit for each row execute function public.on_admin_audit();

-- 3. Failed sign-ins: called by the server only (service role), never by members.
create or replace function public.record_signin_failure(member_email text, reason text)
returns void language plpgsql security definer set search_path = public as $$
declare fp text := case when member_email is null then null
                        else public.email_fingerprint(member_email, public.ban_key_current()) end;
        mine int; total int;
begin
  insert into public.security_events (kind, email_fp, detail) values ('signin_failure', fp, left(coalesce(reason, 'unknown'), 100));
  delete from public.security_events where at < now() - interval '90 days';
  select count(*) into total from public.security_events where kind = 'signin_failure' and at > now() - interval '15 minutes';
  select count(*) into mine from public.security_events where kind = 'signin_failure' and fp is not null and email_fp = fp and at > now() - interval '15 minutes';
  if mine >= 5 or total >= 20 then
    insert into public.security_events (kind, email_fp, detail)
    values ('signin_failures_alert', fp, format('%s for one address, %s in total, last 15 minutes', mine, total));
    perform public.alert_admins('signin_failures');
  end if;
end $$;
revoke all on function public.record_signin_failure(text, text) from public, anon, authenticated;
grant execute on function public.record_signin_failure(text, text) to service_role;

-- Admin view of recent events (no fingerprints, no addresses).
create or replace function public.admin_security_events(max_rows int default 100)
returns table (at timestamptz, kind text, user_id uuid, detail text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return query select e.at, e.kind, e.user_id, e.detail from public.security_events e
  order by e.at desc limit least(greatest(coalesce(max_rows, 100), 1), 500);
end $$;
revoke all on function public.admin_security_events(int) from public, anon;
grant execute on function public.admin_security_events(int) to authenticated;
