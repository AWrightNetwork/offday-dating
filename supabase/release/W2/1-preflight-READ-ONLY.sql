-- W2 preflight: run on production at the start of the approved window, BEFORE applying the four W2 files. A single
-- SELECT: it changes nothing and returns names and counts only, no member details. Go only if every *_ok column is
-- true. Any false: stop, apply nothing, report back. ungated_member_functions is for the record (W2 adds none).
select
  -- 1. The private access gate is live (W2's functions call it).
  (to_regprocedure('public.require_app_access()') is not null
     and to_regprocedure('public.has_app_access()') is not null
     and to_regclass('public.app_access') is not null)                                          as gate_live_ok,
  -- 2. Profiles exist (the phone table belongs to a profile and is deleted with it).
  (to_regclass('public.profiles') is not null)                                                 as profiles_ok,
  -- 3. Nothing of W2 is there yet: no phone table, none of the four functions.
  (to_regclass('public.device_push_tokens') is null
     and to_regprocedure('public.register_device_push(text,text)') is null
     and to_regprocedure('public.register_device_push__core(text,text)') is null
     and to_regprocedure('public.release_device_push(text)') is null
     and to_regprocedure('public.set_device_push_forget(text,text)') is null
     and to_regprocedure('public.forget_device_push(text,text)') is null)                      as w2_absent_ok,
  -- 4. Not recorded as applied.
  (select not exists (select 1 from supabase_migrations.schema_migrations where version in
     ('20261210000100', '20261218000400', '20261218000500', '20270101000200')))               as not_yet_recorded_ok,
  -- For the record: signed-in functions that don't check access (expected empty, or redeem_invite if the 9 Dec file
  -- is live on its own; see the 9 Dec decision). Names only.
  (select coalesce(string_agg(p.proname, ', ' order by p.proname), '') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prorettype <> 'trigger'::regtype
       and has_function_privilege('authenticated', p.oid, 'execute')
       and p.proname not in ('is_admin', 'has_app_access', 'can_send_in', 'can_view_photo_owner', 'search_cities', 'guess_cities',
                             'forget_device_push')   -- W2 part 4: callable signed out by design
       and p.prosrc not like '%require_app_access%'
       and not (p.proname like 'admin\_%' and p.prosrc like '%is_admin()%'))                     as ungated_member_functions;
