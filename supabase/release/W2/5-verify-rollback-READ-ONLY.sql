-- W2 after a rollback: confirms production is back to its state before W2. A single SELECT: it reads and cannot
-- change anything. Expect every column true.
select
  (to_regclass('public.device_push_tokens') is null)                                          as table_gone_ok,
  (to_regprocedure('public.register_device_push(text,text)') is null
     and to_regprocedure('public.release_device_push(text)') is null
     and to_regprocedure('public.set_device_push_forget(text,text)') is null
     and to_regprocedure('public.forget_device_push(text,text)') is null)                      as functions_gone_ok,
  (select not exists (select 1 from supabase_migrations.schema_migrations where version in
     ('20261210000100', '20261218000400', '20261218000500', '20270101000200')))               as history_cleared_ok;
