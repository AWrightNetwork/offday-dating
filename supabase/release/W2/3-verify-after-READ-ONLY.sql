-- W2 verification: run on production right AFTER 2-apply. A single SELECT: it reads and cannot change anything.
-- Expect every column true. Any false: stop and run 4-rollback-CHANGES-PRODUCTION.sql, then 5-verify-rollback.
select
  -- The phone table: row security on, members see and remove only their own rows, and only with app access.
  (select relrowsecurity from pg_class where oid = to_regclass('public.device_push_tokens'))   as row_security_ok,
  (select count(*) = 2 from pg_policies where schemaname = 'public' and tablename = 'device_push_tokens'
     and policyname in ('device_push_own', 'private_access_gate'))                              as policies_ok,
  (select permissive = 'RESTRICTIVE' from pg_policies where schemaname = 'public'
     and tablename = 'device_push_tokens' and policyname = 'private_access_gate')                as gate_policy_restrictive_ok,
  (not has_table_privilege('anon', 'public.device_push_tokens', 'select')
     and not has_table_privilege('authenticated', 'public.device_push_tokens', 'insert')
     and not has_table_privilege('authenticated', 'public.device_push_tokens', 'update')
     and has_table_privilege('authenticated', 'public.device_push_tokens', 'select'))            as table_grants_ok,
  (select exists (select 1 from information_schema.columns where table_schema = 'public'
     and table_name = 'device_push_tokens' and column_name = 'forget_hash'))                     as forget_column_ok,
  -- The three member functions check access first; none is open to signed-out visitors; no leftover __core copy.
  (select bool_and(prosrc like '%require_app_access%') from pg_proc
     where oid in (to_regprocedure('public.register_device_push(text,text)'), to_regprocedure('public.release_device_push(text)'),
                   to_regprocedure('public.set_device_push_forget(text,text)'))
     having count(*) = 3)                                                                        as member_functions_gated_ok,
  (not has_function_privilege('anon', 'public.register_device_push(text,text)', 'execute')
     and not has_function_privilege('anon', 'public.release_device_push(text)', 'execute')
     and not has_function_privilege('anon', 'public.set_device_push_forget(text,text)', 'execute')) as not_for_visitors_ok,
  (to_regprocedure('public.register_device_push__core(text,text)') is null)                     as no_ungated_copy_ok,
  -- The one function callable signed out: deletes only the row its own code unlocks (by design, W2 part 4).
  (select prosrc like '%forget_hash is not null%' and prosrc not like '%select%' from pg_proc
     where oid = to_regprocedure('public.forget_device_push(text,text)'))                         as forget_only_deletes_ok,
  has_function_privilege('anon', 'public.forget_device_push(text,text)', 'execute')             as forget_callable_signed_out_ok,
  (select count(*) = 4 from supabase_migrations.schema_migrations where version in
     ('20261210000100', '20261218000400', '20261218000500', '20270101000200'))                  as recorded_ok,
  (select count(*) from public.device_push_tokens)                                              as phones_registered;
-- Then, with team accounts only: Aubrey's iPhone (Build 19) opened, Me → Notifications shows on and the card doesn't
-- come back; phones_registered goes to 1. Pushes to phones start with the website release (the live site's sender
-- predates phone push), so a test push waits for that release.
