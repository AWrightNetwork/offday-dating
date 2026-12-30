-- W10 after a rollback: confirms production is back to exactly the original function. A single SELECT: it reads and cannot change anything. Expect every column true.
select
  (select md5(regexp_replace(prosrc, '\s+', ' ', 'g')) from pg_proc
     where oid = to_regprocedure('public.respond_plan__core(uuid,text)'))                  as live_core_fingerprint,
  (select md5(regexp_replace(prosrc, '\s+', ' ', 'g')) = '757b4c602187dc526e0aea8fca88cf29' from pg_proc
     where oid = to_regprocedure('public.respond_plan__core(uuid,text)'))                  as original_core_restored_ok,
  (select pg_get_functiondef('public.respond_plan(uuid,text)'::regprocedure) like '%require_app_access%') as still_gated_ok,
  -- The wrapper members call is untouched: still exactly the gate's form (d3d84868…), nothing added or lost.
  (select md5(regexp_replace(prosrc, '\s+', ' ', 'g')) = 'd3d848688fa88e58c27a75e576513ccc' from pg_proc
     where oid = to_regprocedure('public.respond_plan(uuid,text)'))                       as wrapper_unchanged_ok,
  has_function_privilege('authenticated', 'public.respond_plan(uuid,text)', 'execute')     as members_can_call_ok,
  not has_function_privilege('authenticated', 'public.respond_plan__core(uuid,text)', 'execute') as core_locked_ok,
  (select not exists (select 1 from supabase_migrations.schema_migrations where version = '20261218000100')) as history_cleared_ok;
