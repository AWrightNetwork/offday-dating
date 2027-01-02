-- W2 after a rollback: confirms production is back to its state before W2. A single SELECT; it changes nothing.
-- Expect every column true.
select
  (to_regclass('public.device_push_tokens') is null)                                                              as table_gone_ok,
  (not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
     and p.proname in ('register_device_push', 'register_device_push__core', 'release_device_push',
                       'set_device_push_forget', 'forget_device_push')))                                          as functions_gone_ok,
  (not exists (select 1 from supabase_migrations.schema_migrations
     where version in ('20261210000100', '20261218000400', '20261218000500', '20270101000200')))                   as unrecorded_ok,
  (select md5(prosrc) = 'ddbb3e67400889fa0fd060ac1ef34210' from pg_proc where oid = to_regprocedure('public.require_app_access()')) as gate_untouched_ok;
