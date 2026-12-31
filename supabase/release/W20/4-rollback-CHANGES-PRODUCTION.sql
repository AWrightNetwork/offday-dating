-- W20 rollback. CHANGES PRODUCTION. Run only if 3-verify shows a false, or the live check fails.
-- One transaction. The body between the markers is supabase/rollback/20261228_signin_failure_cap_rollback.sql, byte for byte.
-- Loses nothing: stored failures and alerts stay as they are.
begin;
-- ===== rollback file starts =====
-- Rollback for 20261228000100_signin_failure_cap.sql: record_signin_failure as in 20261210000400.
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
-- ===== rollback file ends =====
delete from supabase_migrations.schema_migrations where version = '20261228000100' and name = 'signin_failure_cap';
commit;
