-- W20 preflight: run on production at the start of the approved window, BEFORE applying
-- 20261228000100_signin_failure_cap.sql. A single SELECT: it changes nothing and returns counts only, no addresses
-- or member details. Go only if every *_ok column is true. Any false: stop, apply nothing, report back.
select
  (select md5(regexp_replace(prosrc, '\s+', ' ', 'g')) from pg_proc
     where oid = to_regprocedure('public.record_signin_failure(text,text)'))                 as live_fingerprint,
  -- 1. The live function is exactly the 10 Dec version the rollback restores (2dd773c6…).
  (select md5(regexp_replace(prosrc, '\s+', ' ', 'g')) = '2dd773c67330edea50946db792b18089' from pg_proc
     where oid = to_regprocedure('public.record_signin_failure(text,text)'))                  as live_matches_rollback_ok,
  -- 2. Only the server can call it: not members, not signed-out visitors.
  (not has_function_privilege('authenticated', 'public.record_signin_failure(text,text)', 'execute')
     and not has_function_privilege('anon', 'public.record_signin_failure(text,text)', 'execute')) as server_only_ok,
  -- 3. Everything the new body uses already exists.
  (to_regclass('public.security_events') is not null
     and to_regprocedure('public.email_fingerprint(text,integer)') is not null
     and to_regprocedure('public.ban_key_current()') is not null
     and to_regprocedure('public.alert_admins(text)') is not null)                          as helpers_ok,
  -- 4. Not applied already.
  (select not exists (select 1 from supabase_migrations.schema_migrations
     where version = '20261228000100' or name like '%signin_failure_cap%'))                 as not_yet_recorded_ok,
  -- 5. Counts only: failed sign-ins and alerts stored in the last 15 minutes and in all.
  (select count(*) from public.security_events where kind = 'signin_failure' and at > now() - interval '15 minutes') as failures_last_15_min,
  (select count(*) from public.security_events where kind = 'signin_failure')                as failures_stored,
  (select count(*) from public.security_events where kind = 'signin_failures_alert')         as alerts_stored;
