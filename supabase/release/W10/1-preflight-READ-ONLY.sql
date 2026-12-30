-- W10 preflight: run on production at the start of the approved window, BEFORE applying
-- 20261218000100_plan_accept_guards.sql. A single SELECT: it changes nothing and returns counts only, no member details.
-- Go only if every *_ok column is true. Any false: stop, apply nothing, report back.
select
  (select md5(regexp_replace(prosrc, '\s+', ' ', 'g')) from pg_proc
     where oid = to_regprocedure('public.respond_plan__core(uuid,text)'))                  as live_core_fingerprint,
  -- 1. The access gate is live: respond_plan is the gated wrapper and respond_plan__core exists.
  (select pg_get_functiondef('public.respond_plan(uuid,text)'::regprocedure) like '%require_app_access%'
     and to_regprocedure('public.respond_plan__core(uuid,text)') is not null)                       as gate_live_ok,
  -- 2. The live core is exactly the version the rollback script restores (so rollback returns us to today).
  --    757b4c60… is the whitespace-normalised body in the rollback script, identical to the original 30 Nov function.
  (select md5(regexp_replace(prosrc, '\s+', ' ', 'g')) = '757b4c602187dc526e0aea8fca88cf29' from pg_proc
     where oid = to_regprocedure('public.respond_plan__core(uuid,text)'))                               as live_core_matches_rollback_ok,
  -- 2b. The wrapper is exactly the gate's form (W10 leaves it alone; the emergency pause, if ever live first, would differ).
  (select md5(regexp_replace(prosrc, '\s+', ' ', 'g')) = 'd3d848688fa88e58c27a75e576513ccc' from pg_proc
     where oid = to_regprocedure('public.respond_plan(uuid,text)'))                       as wrapper_is_gate_form_ok,
  -- 3. Everything the new body calls already exists.
  (to_regprocedure('public.shared_stops(uuid,uuid)') is not null
     and to_regprocedure('public.is_blocked_between(uuid,uuid)') is not null
     and to_regprocedure('public.require_app_access()') is not null)                                as helpers_ok,
  (select count(*) = 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'cities' and column_name = 'timezone')           as cities_timezone_ok,
  -- 4. Not applied already (check 2 proves the body is unchanged; this checks the migration history too).
  (select not exists (select 1 from supabase_migrations.schema_migrations
     where version = '20261218000100' or name like '%plan_accept_guards%'))                           as not_yet_recorded_ok,
  -- 5. Impact, counts only: open plans that members could no longer accept after the change.
  (select count(*) from public.plans where status = 'proposed')                                      as open_plans,
  (select count(*) from public.plans p left join public.cities c on c.id = p.city_id
     where p.status = 'proposed' and p.plan_date < (now() at time zone coalesce(c.timezone, 'UTC'))::date) as open_plans_past_day,
  (select count(*) from public.plans p join public.matches m on m.id = p.match_id
     where p.status = 'proposed' and m.ended_at is null
       and not exists (select 1 from public.shared_stops(m.user_a, m.user_b) s
                        where s.stop_date = p.plan_date and s.city_id = p.city_id))             as open_plans_city_no_longer_shared;
