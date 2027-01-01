-- TEST ONLY, NEVER FOR PRODUCTION: the rehearsal's behaviour check on the throwaway database, in a transaction that
-- is rolled back. A member with access registers a phone; a waitlisted account can't; a second member signing in on
-- the same phone releases the first; an offline sign-out's code removes the row signed out; a wrong code removes nothing.
begin;
set local offday.allow_any_status = 'on';
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000c2a1', 'w2-ana@team.test'), ('00000000-0000-4000-8000-00000000c2b1', 'w2-ben@team.test'),
  ('00000000-0000-4000-8000-00000000c2c1', 'w2-wait@outside.test');
insert into public.profiles (id, first_name, birth_date, mode, terms_version, status) values
  ('00000000-0000-4000-8000-00000000c2a1', 'Ana', '1990-01-01', 'both', '2026-11-30', 'approved'),
  ('00000000-0000-4000-8000-00000000c2b1', 'Ben', '1990-01-01', 'both', '2026-11-30', 'approved'),
  ('00000000-0000-4000-8000-00000000c2c1', 'Wes', '1990-01-01', 'both', '2026-11-30', 'approved')
  on conflict (id) do nothing;
insert into public.app_access (email, note) values ('w2-ana@team.test', 'rehearsal'), ('w2-ben@team.test', 'rehearsal');
create temp table r (k text, v text) on commit drop; grant all on r to authenticated, anon;
-- Ana registers and keeps a forget code.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000c2a1', true); set local role authenticated;
select public.register_device_push('ExponentPushToken[w2RehearsalPhone01]', 'ios');
select public.set_device_push_forget('ExponentPushToken[w2RehearsalPhone01]', repeat('k', 64));
insert into r select 'ana_sees_own_row', (count(*) = 1)::text from public.device_push_tokens;
reset role;
-- A waitlisted account is refused.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000c2c1', true); set local role authenticated;
do $$ begin perform public.register_device_push('ExponentPushToken[w2RehearsalPhone02]', 'ios');
  insert into r values ('waitlisted_refused', 'false');
exception when others then insert into r values ('waitlisted_refused', (sqlstate = '42501')::text); end $$;
reset role;
-- Ben signs in on Ana's phone: her row goes, nothing is added for him; he sees nothing of hers.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000c2b1', true); set local role authenticated;
insert into r select 'ben_sees_nothing_before', (count(*) = 0)::text from public.device_push_tokens;
select public.release_device_push('ExponentPushToken[w2RehearsalPhone01]');
reset role;
insert into r select 'release_removed_ana', (count(*) = 0)::text from public.device_push_tokens where token = 'ExponentPushToken[w2RehearsalPhone01]';
-- Ana registers again, signs out offline; the phone, signed out, forgets itself with her code (a wrong code does nothing).
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000c2a1', true); set local role authenticated;
select public.register_device_push('ExponentPushToken[w2RehearsalPhone01]', 'ios');
select public.set_device_push_forget('ExponentPushToken[w2RehearsalPhone01]', repeat('k', 64));
reset role;
select set_config('request.jwt.claim.sub', '', true); set local role anon;
select public.forget_device_push('ExponentPushToken[w2RehearsalPhone01]', repeat('x', 64));
reset role;
insert into r select 'wrong_code_kept_row', (count(*) = 1)::text from public.device_push_tokens where token = 'ExponentPushToken[w2RehearsalPhone01]';
set local role anon;
select public.forget_device_push('ExponentPushToken[w2RehearsalPhone01]', repeat('k', 64));
reset role;
insert into r select 'right_code_removed_row', (count(*) = 0)::text from public.device_push_tokens where token = 'ExponentPushToken[w2RehearsalPhone01]';
select
  bool_and(v = 'true') filter (where k = 'ana_sees_own_row')       as member_registers_ok,
  bool_and(v = 'true') filter (where k = 'waitlisted_refused')     as waitlisted_refused_ok,
  bool_and(v = 'true') filter (where k = 'ben_sees_nothing_before') as others_see_nothing_ok,
  bool_and(v = 'true') filter (where k = 'release_removed_ana')    as shared_phone_release_ok,
  bool_and(v = 'true') filter (where k = 'wrong_code_kept_row')    as wrong_code_does_nothing_ok,
  bool_and(v = 'true') filter (where k = 'right_code_removed_row') as offline_signout_forget_ok
from r;
rollback;
