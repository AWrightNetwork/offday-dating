-- W1 preflight: run on production at the start of the approved window, BEFORE applying
-- 20261211000100_plan_suggest_time.sql (Suggest another time). A single SELECT: it changes nothing and returns counts
-- only, no member details. Go only if every *_ok column is true. Any false: stop, apply nothing, report back.
-- pause_installed is information, not a check: it says which wrapper 3-verify expects (gate form or pause form).
select
  (to_regprocedure('public.require_not_paused()') is not null)                                       as pause_installed,
  -- 1. The access gate is live.
  (to_regprocedure('public.require_app_access()') is not null)                                       as gate_live_ok,
  -- 2. Nothing of W1 is there yet: no function, no core, no column, the status rule has the four old values.
  (to_regprocedure('public.suggest_plan_time(uuid,date,text,time,text,text,text)') is null
     and to_regprocedure('public.suggest_plan_time__core(uuid,date,text,time,text,text,text)') is null
     and not exists (select 1 from pg_proc where proname like 'suggest_plan_time%'))                    as no_function_yet_ok,
  (select count(*) = 0 from information_schema.columns
     where table_schema = 'public' and table_name = 'plans' and column_name = 'replaces')               as no_column_yet_ok,
  (select pg_get_constraintdef(oid) = 'CHECK ((status = ANY (ARRAY[''proposed''::text, ''accepted''::text, ''declined''::text, ''cancelled''::text])))'
     from pg_constraint where conrelid = 'public.plans'::regclass and conname = 'plans_status_check')   as status_rule_is_original_ok,
  -- 3. Everything the new function uses already exists.
  (to_regprocedure('public.shared_stops(uuid,uuid)') is not null
     and to_regprocedure('public.is_blocked_between(uuid,uuid)') is not null)                           as helpers_ok,
  (select count(*) = 9 from information_schema.columns where table_schema = 'public' and table_name = 'plans'
     and column_name in ('match_id', 'proposer_id', 'plan_date', 'city_id', 'slot', 'start_time', 'kind', 'place', 'note')) as plan_columns_ok,
  -- 4. Every member function is gated before we start (the rule the database tests enforce; the pause's own
  --    read-only helpers are exempt, as in its tests).
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f' and p.prosecdef
       and has_function_privilege('authenticated', p.oid, 'execute') and p.prorettype <> 'trigger'::regtype
       and p.proname not like 'admin\_%' and p.proname not like '%\_\_core'
       and p.proname not in ('is_admin', 'has_app_access', 'require_app_access', 'can_send_in', 'can_view_photo_owner',
                             'search_cities', 'guess_cities', 'app_pause_state', 'paused_for_me', 'require_not_paused')
       and p.prosrc not like '%require_app_access%') = 0 as all_gated_ok,
  -- 5. Not applied already.
  (select not exists (select 1 from supabase_migrations.schema_migrations
     where version = '20261211000100' or name like '%plan_suggest_time%'))                              as not_yet_recorded_ok,
  -- 6. Impact, counts only: plans by status (W1 changes none of them; new statuses appear only when members use it).
  (select count(*) from public.plans where status = 'proposed')                                        as open_plans,
  (select count(*) from public.plans)                                                                  as all_plans;
