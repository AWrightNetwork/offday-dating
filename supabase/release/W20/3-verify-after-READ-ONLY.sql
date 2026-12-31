-- W20 verification: run on production right AFTER applying 20261228000100_signin_failure_cap.sql. A single SELECT: it
-- reads and cannot change anything. Expect every column true. Any false: stop and run 4-rollback-CHANGES-PRODUCTION.sql,
-- then 5-verify-rollback.
select
  (select md5(regexp_replace(prosrc, '\s+', ' ', 'g')) = 'af0c07a01b132b3c2a42883fafa4e91c' from pg_proc
     where oid = to_regprocedure('public.record_signin_failure(text,text)'))                  as new_body_ok,
  (not has_function_privilege('authenticated', 'public.record_signin_failure(text,text)', 'execute')
     and not has_function_privilege('anon', 'public.record_signin_failure(text,text)', 'execute')) as server_only_ok,
  has_function_privilege('service_role', 'public.record_signin_failure(text,text)', 'execute') as server_can_call_ok,
  (select exists (select 1 from supabase_migrations.schema_migrations where version = '20261228000100')) as recorded_ok;
-- Then, on the live site: one wrong code typed for a team account still signs in fine afterwards with the right code;
-- the Admin security list shows the failure (counts only, no address).
