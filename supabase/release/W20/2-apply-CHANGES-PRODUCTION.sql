-- W20 apply. CHANGES PRODUCTION. Run only inside the approved window, after 1-preflight shows every *_ok true.
-- One transaction: either all of it applies or none of it does. The body between the markers is
-- supabase/migrations/20261228000100_signin_failure_cap.sql, byte for byte (checked by the rehearsal).
begin;
-- ===== migration file starts =====
-- S33 (28 Dec 2026): failed sign-ins are reported to the website by the sign-in page, an address anyone can call.
-- Before this, every call stored a row and, past the alert threshold, one more alert row per call: a flood could
-- fill the table without limit and bury a real alert among thousands. Now:
--   * at most 200 failures are stored in any 15 minutes; past that the flood itself keeps the admins' alert raised
--     (still pushed at most once in 30 minutes by alert_admins) and nothing more is written;
--   * at most one alert row per address (or one for the whole flood) in any 15 minutes.
-- Same thresholds as before (5 for one address, 20 in total); the address is still only a keyed fingerprint.
-- Service-role only, as before: members and visitors cannot call it.
create or replace function public.record_signin_failure(member_email text, reason text)
returns void language plpgsql security definer set search_path = public as $$
declare fp text := case when member_email is null then null
                        else public.email_fingerprint(member_email, public.ban_key_current()) end;
        mine int; total int;
begin
  select count(*) into total from public.security_events where kind = 'signin_failure' and at > now() - interval '15 minutes';
  if total >= 200 then
    if not exists (select 1 from public.security_events where kind = 'signin_failures_alert' and email_fp is null
                   and at > now() - interval '15 minutes') then
      insert into public.security_events (kind, email_fp, detail)
      values ('signin_failures_alert', null, format('more than %s in total, last 15 minutes; further failures not stored', total));
    end if;
    perform public.alert_admins('signin_failures');
    return;
  end if;
  insert into public.security_events (kind, email_fp, detail) values ('signin_failure', fp, left(coalesce(reason, 'unknown'), 100));
  delete from public.security_events where at < now() - interval '90 days';
  total := total + 1;
  select count(*) into mine from public.security_events where kind = 'signin_failure' and fp is not null and email_fp = fp and at > now() - interval '15 minutes';
  if mine >= 5 or total >= 20 then
    if not exists (select 1 from public.security_events where kind = 'signin_failures_alert'
                   and email_fp is not distinct from (case when mine >= 5 then fp end)
                   and at > now() - interval '15 minutes') then
      insert into public.security_events (kind, email_fp, detail)
      values ('signin_failures_alert', case when mine >= 5 then fp end, format('%s for one address, %s in total, last 15 minutes', mine, total));
    end if;
    perform public.alert_admins('signin_failures');
  end if;
end $$;
revoke all on function public.record_signin_failure(text, text) from public, anon, authenticated;
grant execute on function public.record_signin_failure(text, text) to service_role;
-- ===== migration file ends =====
insert into supabase_migrations.schema_migrations (version, name) values ('20261228000100', 'signin_failure_cap');
commit;
