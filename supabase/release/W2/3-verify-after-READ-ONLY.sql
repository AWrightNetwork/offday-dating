-- W2 verification: run right AFTER 2-apply. A single SELECT: it reads and cannot change anything, and shows no tokens.
-- Expect every column true. Any false: stop, run 4-rollback (website first if it was deployed), then 5-verify-rollback.
select
  (select relrowsecurity from pg_class where oid = to_regclass('public.device_push_tokens'))                       as row_security_ok,
  (select count(*) = 2 from pg_policies where schemaname = 'public' and tablename = 'device_push_tokens')         as two_policies_ok,
  (select count(*) = 1 from pg_policies where schemaname = 'public' and tablename = 'device_push_tokens'
     and policyname = 'private_access_gate' and permissive = 'RESTRICTIVE')                                       as gate_policy_ok,
  (not has_table_privilege('anon', 'public.device_push_tokens', 'select'))
    and (not has_table_privilege('authenticated', 'public.device_push_tokens', 'insert'))
    and (not has_table_privilege('authenticated', 'public.device_push_tokens', 'update'))                         as table_locked_ok,
  (to_regprocedure('public.register_device_push__core(text,text)') is null)                                       as no_ungated_copy_ok,
  (select bool_and(prosrc like '%require_app_access%') from pg_proc where oid in (
     to_regprocedure('public.register_device_push(text,text)'), to_regprocedure('public.release_device_push(text)'),
     to_regprocedure('public.set_device_push_forget(text,text)')))                                                as member_functions_gated_ok,
  (not has_function_privilege('anon', 'public.register_device_push(text,text)', 'execute'))
    and (not has_function_privilege('anon', 'public.release_device_push(text)', 'execute'))
    and (not has_function_privilege('anon', 'public.set_device_push_forget(text,text)', 'execute'))
    and has_function_privilege('anon', 'public.forget_device_push(text,text)', 'execute')                         as signed_out_only_forget_ok,
  (select count(*) = 4 from supabase_migrations.schema_migrations
     where version in ('20261210000100', '20261218000400', '20261218000500', '20270101000200'))                   as recorded_ok;
