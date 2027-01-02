-- W2 preflight: run on production at the start of the approved window, BEFORE 2-apply. A single SELECT: it reads and
-- cannot change anything, and returns no member details. Go only if every *_ok column is true. Any false: stop, apply
-- nothing, report back. Run after the two earlier preflight queries (preflight doc) have been reviewed.
select
  (select md5(prosrc) = 'ddbb3e67400889fa0fd060ac1ef34210' from pg_proc where oid = to_regprocedure('public.require_app_access()')) as gate_require_ok,
  (select md5(prosrc) = 'e624aa59f5bc8a79d37185926aae692e' from pg_proc where oid = to_regprocedure('public.has_app_access()'))     as gate_has_ok,
  (to_regclass('public.device_push_tokens') is null)                                                                              as no_phone_table_ok,
  (not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
     and p.proname in ('register_device_push', 'register_device_push__core', 'release_device_push',
                       'set_device_push_forget', 'forget_device_push')))                                                          as no_w2_functions_ok,
  (not exists (select 1 from supabase_migrations.schema_migrations
     where version in ('20261210000100', '20261218000400', '20261218000500', '20270101000200')))                                   as not_recorded_ok,
  (exists (select 1 from pg_proc where proname = 'sha256'))                                                                       as sha256_available_ok;
