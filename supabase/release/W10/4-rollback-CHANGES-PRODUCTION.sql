-- W10 rollback. CHANGES PRODUCTION. Run only if 3-verify shows a false, or the app test fails.
-- One transaction. The body between the markers is supabase/rollback/20261218_plan_accept_guards_rollback.sql, byte for byte.
begin;
-- ===== rollback file starts =====
-- Rollback for 20261218000100_plan_accept_guards.sql: restores the body of respond_plan as it was before (its core;
-- the gated wrapper members call is restated unchanged).
create or replace function public.respond_plan__core(target_plan uuid, new_status text)
returns void language plpgsql security definer set search_path = public as $$
declare p public.plans; m public.matches; other uuid;
begin
  select * into p from public.plans where id = target_plan;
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
  update public.plans set status = new_status, responded_at = now() where id = target_plan;
  other := case when m.user_a = auth.uid() then m.user_b else m.user_a end;
  insert into public.notifications (user_id, kind, match_id) values (other, 'plan', p.match_id);
end $$;
revoke all on function public.respond_plan__core(uuid, text) from public, anon, authenticated;
create or replace function public.respond_plan(target_plan uuid, new_status text)
returns void language plpgsql volatile security definer set search_path = public as $$
begin perform public.require_app_access(); perform public.respond_plan__core(target_plan, new_status); end $$;
revoke all on function public.respond_plan(uuid, text) from public, anon;
grant execute on function public.respond_plan(uuid, text) to authenticated;
-- ===== rollback file ends =====
delete from supabase_migrations.schema_migrations where version = '20261218000100' and name = 'plan_accept_guards';
commit;
