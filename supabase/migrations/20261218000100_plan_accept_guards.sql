-- Accepting a plan only while it can still happen (found by the failure-case tests, board B2):
--   * the day hasn't passed in the plan's city;
--   * both people are still in that city that day (one of them may have changed their route since);
--   * two taps on Accept at the same moment: the row is locked, so exactly one goes through.
-- Declining and cancelling stay possible for any open plan, so a stale plan can always be cleared.
-- Rollback: supabase/rollback/20261218_plan_accept_guards_rollback.sql
create or replace function public.respond_plan(target_plan uuid, new_status text)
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
