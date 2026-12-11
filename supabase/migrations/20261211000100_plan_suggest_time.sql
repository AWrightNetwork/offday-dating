-- Suggest another time (30 Nov design A5, approved by Aubrey 10 Dec 2026).
-- The person who received a proposed plan can answer it with a different day, time or place instead of only
-- accepting or declining. The original plan becomes 'countered' (shown as "Suggested another time") and the new plan
-- points back to it. Same rules as propose_plan: active, unblocked match, a city both share that day, the content
-- filter on place and note (the plans trigger), and the 3-open-plans limit (the swap keeps the count the same).

alter table public.plans drop constraint if exists plans_status_check;
alter table public.plans add constraint plans_status_check
  check (status in ('proposed', 'accepted', 'declined', 'cancelled', 'countered'));
alter table public.plans add column if not exists replaces uuid references public.plans (id) on delete set null;

create or replace function public.suggest_plan_time(target_plan uuid, on_date date, at_slot text, at_time time,
                                                    what text, at_place text, plan_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare p public.plans; m public.matches; other uuid; c smallint; pid uuid;
begin
  perform public.require_app_access();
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
revoke all on function public.suggest_plan_time(uuid, date, text, time, text, text, text) from public, anon;
grant execute on function public.suggest_plan_time(uuid, date, text, time, text, text, text) to authenticated;
