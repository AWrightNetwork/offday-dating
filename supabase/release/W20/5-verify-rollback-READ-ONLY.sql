-- W20 after a rollback: confirms production is back to exactly the 10 Dec function. A single SELECT: it reads and cannot
-- change anything. Expect every column true.
select
  (select md5(regexp_replace(prosrc, '\s+', ' ', 'g')) = '2dd773c67330edea50946db792b18089' from pg_proc
     where oid = to_regprocedure('public.record_signin_failure(text,text)'))                  as original_restored_ok,
  (not has_function_privilege('authenticated', 'public.record_signin_failure(text,text)', 'execute')
     and not has_function_privilege('anon', 'public.record_signin_failure(text,text)', 'execute')) as server_only_ok,
  (select not exists (select 1 from supabase_migrations.schema_migrations where version = '20261228000100')) as history_cleared_ok;
