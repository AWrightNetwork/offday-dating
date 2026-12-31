-- W1 verification: run on production right AFTER applying 20261211000100_plan_suggest_time.sql. A single SELECT: it reads
-- and cannot change anything. Expect every column true. Any false: stop and run 4-rollback-CHANGES-PRODUCTION.sql, then
-- 5-verify-rollback.
select
  (to_regprocedure('public.require_not_paused()') is not null)                                       as pause_installed,
  -- The body is the one in the reviewed file (whitespace-normalised md5).
  (select md5(regexp_replace(prosrc, '\s+', ' ', 'g')) = '5766b3ff40f2e3ac750126123ad5a628' from pg_proc
     where oid = to_regprocedure('public.suggest_plan_time__core(uuid,date,text,time,text,text,text)'))     as core_ok,
  -- The wrapper members call: the gate's form (801387ef…), or the pause's form (526cbb78…) if the pause is installed.
  (select md5(regexp_replace(prosrc, '\s+', ' ', 'g')) =
          case when to_regprocedure('public.require_not_paused()') is not null
               then '526cbb78141fdd559a1bf1c76d550d53' else '801387ef7238447fb8615d4961d5558e' end from pg_proc
     where oid = to_regprocedure('public.suggest_plan_time(uuid,date,text,time,text,text,text)'))          as wrapper_ok,
  has_function_privilege('authenticated', 'public.suggest_plan_time(uuid,date,text,time,text,text,text)', 'execute') as members_can_call_ok,
  not has_function_privilege('authenticated', 'public.suggest_plan_time__core(uuid,date,text,time,text,text,text)', 'execute')
    and not has_function_privilege('anon', 'public.suggest_plan_time__core(uuid,date,text,time,text,text,text)', 'execute') as core_locked_ok,
  not has_function_privilege('anon', 'public.suggest_plan_time(uuid,date,text,time,text,text,text)', 'execute') as signed_out_blocked_ok,
  (select count(*) = 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'plans' and column_name = 'replaces')               as column_added_ok,
  (select pg_get_constraintdef(oid) like '%countered%' from pg_constraint
     where conrelid = 'public.plans'::regclass and conname = 'plans_status_check')                     as status_rule_ok,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f' and p.prosecdef
       and has_function_privilege('authenticated', p.oid, 'execute') and p.prorettype <> 'trigger'::regtype
       and p.proname not like 'admin\_%' and p.proname not like '%\_\_core'
       and p.proname not in ('is_admin', 'has_app_access', 'require_app_access', 'can_send_in', 'can_view_photo_owner',
                             'search_cities', 'guess_cities', 'app_pause_state', 'paused_for_me', 'require_not_paused')
       and p.prosrc not like '%require_app_access%') = 0 as all_gated_ok,
  (select exists (select 1 from supabase_migrations.schema_migrations where version = '20261211000100')) as recorded_ok;
-- Then, on the live site with the two team accounts (after the website release, which has the button): A proposes a
-- plan for a shared day; B taps Suggest another time and picks another shared day; A sees the new plan and the first
-- one shows as "Suggested another time"; B cannot counter its own suggestion.
