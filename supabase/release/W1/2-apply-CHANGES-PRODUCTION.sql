-- W1 apply. CHANGES PRODUCTION. Run only inside the approved window, after 1-preflight shows every *_ok true.
-- One transaction: either all of it applies or none of it does. The body between the markers is
-- supabase/migrations/20261211000100_plan_suggest_time.sql, byte for byte (checked by the rehearsal).
begin;
-- ===== migration file starts =====
-- Suggest another time (30 Nov design A5, approved by Aubrey 10 Dec 2026).
-- The person who received a proposed plan can answer it with a different day, time or place instead of only
-- accepting or declining. The original plan becomes 'countered' (shown as "Suggested another time") and the new plan
-- points back to it. Same rules as propose_plan: active, unblocked match, a city both share that day, the content
-- filter on place and note (the plans trigger), and the 3-open-plans limit (the swap keeps the count the same).
-- Rollback: supabase/rollback/20261211_plan_suggest_time_rollback.sql
--
-- Shape (31 Dec): like every member function since the private access gate (20261210000300), suggest_plan_time is a
-- thin wrapper members call (the gate's check, then the body) and the body is suggest_plan_time__core, which nobody
-- can call directly. This file goes to production after the gate, and possibly after the emergency pause
-- (20261229000100): the pause only wraps functions that already exist when it is applied, so a plain function added
-- after it would have let members counter plans while paused. So the wrapper is written in the form the pause gives
-- its other functions when the pause is already installed, and in the gate's form when it isn't; the pause, applied
-- later, rewrites the wrapper itself. Either order ends in the same function. Refuses to run without the gate.

do $$ begin
  if to_regprocedure('public.require_app_access()') is null then
    raise exception 'require_app_access is missing: the private access gate (20261210000300) must be applied first';
  end if;
end $$;

alter table public.plans drop constraint if exists plans_status_check;
alter table public.plans add constraint plans_status_check
  check (status in ('proposed', 'accepted', 'declined', 'cancelled', 'countered'));
alter table public.plans add column if not exists replaces uuid references public.plans (id) on delete set null;

create or replace function public.suggest_plan_time__core(target_plan uuid, on_date date, at_slot text, at_time time,
                                                          what text, at_place text, plan_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare p public.plans; m public.matches; other uuid; c smallint; pid uuid;
begin
  select * into p from public.plans where id = target_plan for update;
  select * into m from public.matches where id = p.match_id;
  if p.id is null or m.id is null or m.ended_at is not null or auth.uid() not in (m.user_a, m.user_b)
     or public.is_blocked_between(m.user_a, m.user_b) then
    raise exception 'not available' using errcode = '42501';
  end if;
  -- Only the person who received the plan can suggest another time, and only while it is still open.
  if p.status <> 'proposed' or p.proposer_id = auth.uid() then raise exception 'not allowed' using errcode = '42501'; end if;
  other := p.proposer_id;
  select s.city_id into c from public.shared_stops(auth.uid(), other) s where s.stop_date = on_date limit 1;
  if c is null then raise exception 'no shared city on that date' using errcode = '22023'; end if;
  update public.plans set status = 'countered', responded_at = now() where id = target_plan;
  insert into public.plans (match_id, proposer_id, plan_date, city_id, slot, start_time, kind, place, note, replaces)
  values (p.match_id, auth.uid(), on_date, c, at_slot, at_time, what, btrim(at_place), nullif(btrim(plan_note), ''), target_plan)
  returning id into pid;
  insert into public.notifications (user_id, kind, match_id) values (other, 'plan', p.match_id);
  return pid;
end $$;
revoke all on function public.suggest_plan_time__core(uuid, date, text, time, text, text, text) from public, anon, authenticated;

do $$
declare paused boolean := to_regprocedure('public.require_not_paused()') is not null;
begin
  execute format('create or replace function public.suggest_plan_time(target_plan uuid, on_date date, at_slot text, '
                 'at_time time without time zone, what text, at_place text, plan_note text DEFAULT NULL::text) '
                 'returns uuid language plpgsql volatile security definer set search_path = public as %L',
                 'begin perform public.require_app_access(); '
                 || case when paused then 'perform public.require_not_paused(); ' else '' end
                 || 'return public.suggest_plan_time__core($1, $2, $3, $4, $5, $6, $7); end');
  revoke all on function public.suggest_plan_time(uuid, date, text, time, text, text, text) from public, anon;
  grant execute on function public.suggest_plan_time(uuid, date, text, time, text, text, text) to authenticated;
  execute format('comment on function public.suggest_plan_time(uuid, date, text, time, text, text, text) is %L',
                 case when paused
                   then 'Gated by require_app_access, then require_not_paused (emergency pause, 29 Dec 2026). Body: suggest_plan_time__core'
                   else 'Gated by require_app_access (private access gate, 9 Dec 2026). Body: suggest_plan_time__core' end);
end $$;
-- ===== migration file ends =====
insert into supabase_migrations.schema_migrations (version, name) values ('20261211000100', 'plan_suggest_time');
commit;
