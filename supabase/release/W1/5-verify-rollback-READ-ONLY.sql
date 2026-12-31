-- W1 after a rollback: confirms production is back to exactly the state before W1. A single SELECT: it reads and cannot
-- change anything. Expect every column true.
select
  (not exists (select 1 from pg_proc where proname like 'suggest_plan_time%'))                         as functions_gone_ok,
  (select count(*) = 0 from information_schema.columns
     where table_schema = 'public' and table_name = 'plans' and column_name = 'replaces')               as column_gone_ok,
  (select pg_get_constraintdef(oid) = 'CHECK ((status = ANY (ARRAY[''proposed''::text, ''accepted''::text, ''declined''::text, ''cancelled''::text])))'
     from pg_constraint where conrelid = 'public.plans'::regclass and conname = 'plans_status_check')   as status_rule_restored_ok,
  (select count(*) = 0 from public.plans where status = 'countered')                                   as no_countered_left_ok,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f' and p.prosecdef
       and has_function_privilege('authenticated', p.oid, 'execute') and p.prorettype <> 'trigger'::regtype
       and p.proname not like 'admin\_%' and p.proname not like '%\_\_core'
       and p.proname not in ('is_admin', 'has_app_access', 'require_app_access', 'can_send_in', 'can_view_photo_owner',
                             'search_cities', 'guess_cities', 'app_pause_state', 'paused_for_me', 'require_not_paused')
       and p.prosrc not like '%require_app_access%') = 0 as all_gated_ok,
  (select not exists (select 1 from supabase_migrations.schema_migrations where version = '20261211000100')) as history_cleared_ok;
