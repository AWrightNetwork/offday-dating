-- TEST ONLY, never run on production: used by the rehearsal on its throwaway database, inside a transaction that is
-- rolled back. A flood of 250 failed sign-ins from 250 addresses, then 7 for one address, as the server would call it.
begin;
do $$ begin
  for i in 1..250 loop perform public.record_signin_failure('flood' || i || '@example.test', 'bad code'); end loop;
end $$;
select (select count(*) from public.security_events where kind = 'signin_failure' and at > now() - interval '15 minutes') <= 200 as flood_capped_ok,
       (select count(*) from public.security_events where kind = 'signin_failures_alert' and email_fp is null) = 1 as one_flood_alert_ok;
delete from public.security_events;
do $$ begin
  for i in 1..7 loop perform public.record_signin_failure('same@example.test', 'bad code'); end loop;
end $$;
select (select count(*) from public.security_events where kind = 'signin_failure') = 7 as all_seven_stored_ok,
       (select count(*) from public.security_events where kind = 'signin_failures_alert') = 1 as one_alert_for_address_ok;
rollback;
