-- W10 apply. CHANGES PRODUCTION. Run only inside the approved window, after 1-preflight shows every *_ok true.
-- One transaction: either all of it applies or none of it does. The body between the markers is
-- supabase/migrations/20261218000100_plan_accept_guards.sql, byte for byte (checked by the rehearsal).
begin;
-- ===== migration file starts =====
-- Accepting a plan only while it can still happen (found by the failure-case tests, board B2):
--   * the day hasn't passed in the plan's city;
--   * both people are still in that city that day (one of them may have changed their route since);
--   * two taps on Accept at the same moment: the row is locked, so exactly one goes through.
-- Declining and cancelling stay possible for any open plan, so a stale plan can always be cleared.
-- Rollback: supabase/rollback/20261218_plan_accept_guards_rollback.sql
--
-- Since the private access gate (20261210000300), respond_plan is a thin wrapper that checks access and then calls
-- respond_plan__core. This migration changes only the core body and leaves the wrapper exactly as it is, so revoking
-- someone's access still stops them answering plans at once, and any later check added to the wrapper (the emergency
-- pause) survives this change and its rollback in either order. (The first draft replaced the wrapper itself and
-- dropped the access check; caught on 18 Dec by the "every member function is gated" database test, before it was
-- applied anywhere live. Until 30 Dec this file restated the wrapper; that was redundant and would have dropped the
-- pause check from respond_plan if applied or rolled back after it.)
-- Refuses to run where the gate isn't installed (no respond_plan__core): it would leave an unused core behind.
do $$ begin
  if to_regprocedure('public.respond_plan__core(uuid,text)') is null then
    raise exception 'respond_plan__core is missing: the private access gate (20261210000300) must be applied first';
  end if;
end $$;
create or replace function public.respond_plan__core(target_plan uuid, new_status text)
returns void language plpgsql security definer set search_path = public as $$
declare p public.plans; m public.matches; other uuid; tz text;
begin
  select * into p from public.plans where id = target_plan for update;
  select * into m from public.matches where id = p.match_id;
  if p.id is null or m.ended_at is not null or auth.uid() not in (m.user_a, m.user_b)
     or public.is_blocked_between(m.user_a, m.user_b) then
    raise exception 'not available' using errcode = '42501';
  end if;
  if new_status in ('accepted', 'declined') then
    if p.status <> 'proposed' or p.proposer_id = auth.uid() then raise exception 'not allowed' using errcode = '42501'; end if;
  elsif new_status = 'cancelled' then
    if p.status not in ('proposed', 'accepted') then raise exception 'not allowed' using errcode = '42501'; end if;
  else
    raise exception 'bad status' using errcode = '22023';
  end if;
  if new_status = 'accepted' then
    select c.timezone into tz from public.cities c where c.id = p.city_id;
    if p.plan_date < (now() at time zone coalesce(tz, 'UTC'))::date then
      raise exception 'That day has passed.' using errcode = '22023';
    end if;
    if not exists (select 1 from public.shared_stops(m.user_a, m.user_b) s where s.stop_date = p.plan_date and s.city_id = p.city_id) then
      raise exception 'You’re no longer in the same city that day. Suggest another time.' using errcode = '22023';
    end if;
  end if;
  update public.plans set status = new_status, responded_at = now() where id = target_plan;
  other := case when m.user_a = auth.uid() then m.user_b else m.user_a end;
  insert into public.notifications (user_id, kind, match_id) values (other, 'plan', p.match_id);
end $$;
revoke all on function public.respond_plan__core(uuid, text) from public, anon, authenticated;

-- ===== migration file ends =====
insert into supabase_migrations.schema_migrations (version, name) values ('20261218000100', 'plan_accept_guards');
commit;
