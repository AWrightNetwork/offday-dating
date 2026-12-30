-- W10 verification: run on production right AFTER applying 20261218000100_plan_accept_guards.sql. A single SELECT: it reads and cannot change anything.
-- Expect every column true. Any false: stop and run 4-rollback-CHANGES-PRODUCTION.sql, then 5-verify-rollback.
select
  (select md5(regexp_replace(prosrc, '\s+', ' ', 'g')) from pg_proc
     where oid = to_regprocedure('public.respond_plan__core(uuid,text)'))                  as live_core_fingerprint,
  -- The new body is the one in the migration (whitespace-normalised md5 of the reviewed file).
  (select md5(regexp_replace(prosrc, '\s+', ' ', 'g')) = 'd51ca133084340ea081c2e7d020fb220' from pg_proc
     where oid = to_regprocedure('public.respond_plan__core(uuid,text)'))                as new_core_ok,
  -- The access gate is still in front of it.
  (select pg_get_functiondef('public.respond_plan(uuid,text)'::regprocedure) like '%require_app_access%') as still_gated_ok,
  -- The wrapper members call is untouched: still exactly the gate's form (d3d84868…), nothing added or lost.
  (select md5(regexp_replace(prosrc, '\s+', ' ', 'g')) = 'd3d848688fa88e58c27a75e576513ccc' from pg_proc
     where oid = to_regprocedure('public.respond_plan(uuid,text)'))                       as wrapper_unchanged_ok,
  -- Members can call the wrapper; nobody can call the core directly.
  has_function_privilege('authenticated', 'public.respond_plan(uuid,text)', 'execute')   as members_can_call_ok,
  not has_function_privilege('authenticated', 'public.respond_plan__core(uuid,text)', 'execute')
    and not has_function_privilege('anon', 'public.respond_plan__core(uuid,text)', 'execute') as core_locked_ok,
  not has_function_privilege('anon', 'public.respond_plan(uuid,text)', 'execute')        as signed_out_blocked_ok;
-- Then, in the app with the two team accounts: propose a plan for a shared day and accept it (works);
-- one account removes that stop and the other tries to accept a new plan for it (shows
-- “You’re no longer in the same city that day. Suggest another time.”); decline still works.
