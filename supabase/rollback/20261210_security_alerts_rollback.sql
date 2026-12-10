-- Rollback for 20261210000400_security_alerts.sql. Keeps the security_events table (the record);
-- drop it by hand only if asked. Existing admin_alert notifications are removed so the kind check can return.
drop trigger if exists security_new_account on auth.users;
drop trigger if exists security_admin_audit on public.admin_audit;
drop function if exists public.on_new_account();
drop function if exists public.on_admin_audit();
drop function if exists public.record_signin_failure(text, text);
drop function if exists public.admin_security_events(int);
drop function if exists public.alert_admins(text);
delete from public.notifications where kind = 'admin_alert';
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('match', 'message', 'approved', 'verified', 'plan', 'crossroad', 'urgent_report', 'checkin'));
alter table public.notifications drop column if exists alert;
