-- Safety tools for the report playbook. Approved by Aubrey on 2026-12-01 (items 1, 3, 4, 5).
--   * Report levels with first-look deadlines: 1 serious harm (12h), 2 harm online (24h), 3 integrity (72h).
--     Several reporters about one person in a week move the report up a level.
--   * Automatic safety hold on level 1: hidden from Discover and Crossroads, chats paused, until a reviewer looks.
--   * Urgent push to every admin for level 1 reports (no names or details on the lock screen).
--   * Temporary suspension and permanent removal as separate, recorded decisions.
--   * An audit log that keeps every decision and cannot be edited or deleted.
--   * Fix: suspended or held members can no longer send messages in existing chats.

-- ---------------------------------------------------------------- columns
alter table public.reports
  add column if not exists level         smallint check (level between 1 and 3),
  add column if not exists due_at        timestamptz,
  add column if not exists first_look_at timestamptz,
  add column if not exists first_look_by uuid references public.profiles (id) on delete set null;

alter table public.profiles
  add column if not exists safety_hold_at     timestamptz,
  add column if not exists safety_hold_report uuid references public.reports (id) on delete set null,
  add column if not exists removed_at         timestamptz;
-- Members cannot write these: profile updates are granted column by column, and these are not granted.

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('match', 'message', 'approved', 'verified', 'plan', 'crossroad', 'urgent_report'));

-- ---------------------------------------------------------------- audit log
create table if not exists public.admin_audit (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor      uuid references public.profiles (id) on delete set null,  -- null = the system (automatic hold)
  action     text not null,
  member_id  uuid references public.profiles (id) on delete set null,
  report_id  uuid references public.reports (id) on delete set null,
  note       text check (char_length(note) <= 2000)
);
create index if not exists admin_audit_at_idx on public.admin_audit (at desc);
create index if not exists admin_audit_member_idx on public.admin_audit (member_id);
alter table public.admin_audit enable row level security;
revoke all on public.admin_audit from public, anon, authenticated;
-- No policies and no grants: members and admins read it only through admin_audit_log().

-- Entries can be added, never changed or removed. (A deleted member's id becomes null; the entry stays.)
create or replace function public.admin_audit_append_only()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.at = new.at and old.action = new.action and old.note is not distinct from new.note
     and old.actor is not distinct from new.actor and old.report_id is not distinct from new.report_id
     and new.member_id is null and old.member_id is not null then
    return new;  -- only the foreign key clearing a deleted member's id
  end if;
  if tg_op = 'UPDATE' and old.at = new.at and old.action = new.action and old.note is not distinct from new.note
     and old.member_id is not distinct from new.member_id
     and ((new.actor is null and old.actor is not null) or (new.report_id is null and old.report_id is not null)) then
    return new;  -- same, for a deleted admin or report
  end if;
  raise exception 'the audit log cannot be changed';
end $$;
revoke all on function public.admin_audit_append_only() from public, anon, authenticated;
drop trigger if exists admin_audit_no_edit on public.admin_audit;
create trigger admin_audit_no_edit before update or delete on public.admin_audit
  for each row execute function public.admin_audit_append_only();

create or replace function public.audit(act text, member uuid, rep uuid, why text)
returns void language sql security definer set search_path = public as $$
  insert into public.admin_audit (actor, action, member_id, report_id, note)
  values (case when public.is_admin() then auth.uid() end, act, member, rep, nullif(btrim(left(why, 2000)), ''));
$$;
revoke all on function public.audit(text, uuid, uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------- levels
create or replace function public.report_level(reason text)
returns smallint language sql immutable set search_path = public as $$
  select case
    when reason in ('Assault, violence or threats', 'Under 18') then 1
    when reason in ('Harassment or abuse', 'Inappropriate photos', 'Spam or scam', 'Made me feel unsafe') then 2
    else 3 end::smallint;
$$;
revoke all on function public.report_level(text) from public, anon, authenticated;

create or replace function public.report_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare others int;
begin
  new.level := public.report_level(new.reason);
  -- Several different people reporting the same person within a week moves it up a level.
  select count(distinct r.reporter_id) into others from public.reports r
  where r.reported_id = new.reported_id and r.created_at > now() - interval '7 days'
    and r.reporter_id is distinct from new.reporter_id;
  if others >= 2 and new.level > 1 then new.level := new.level - 1; end if;
  new.due_at := now() + case new.level when 1 then interval '12 hours' when 2 then interval '24 hours' else interval '72 hours' end;
  new.first_look_at := null; new.first_look_by := null;
  return new;
end $$;
revoke all on function public.report_before_insert() from public, anon, authenticated;
drop trigger if exists reports_level on public.reports;
create trigger reports_level before insert on public.reports
  for each row execute function public.report_before_insert();

-- Level 1: alert every admin, and put the reported member on a safety hold when the report is credible
-- on its face: the reporter is an approved member in good standing and the two had a match, or a second
-- person has also made a level 1 report about them this week. One stranger alone can't take someone off.
create or replace function public.report_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare credible boolean;
begin
  if new.level <> 1 or new.reported_id is null then return new; end if;
  insert into public.notifications (user_id, kind) select a.user_id, 'urgent_report' from public.admins a
  where exists (select 1 from public.profiles p where p.id = a.user_id);
  select (exists (select 1 from public.profiles r where r.id = new.reporter_id and r.status = 'approved' and r.safety_hold_at is null)
          and exists (select 1 from public.matches m where m.user_a = least(new.reporter_id, new.reported_id)
                                                   and m.user_b = greatest(new.reporter_id, new.reported_id)))
      or exists (select 1 from public.reports o where o.reported_id = new.reported_id and o.id <> new.id and o.level = 1
                   and o.reporter_id is distinct from new.reporter_id and o.created_at > now() - interval '7 days')
    into credible;
  if credible then
    update public.profiles set safety_hold_at = now(), safety_hold_report = new.id
    where id = new.reported_id and safety_hold_at is null and removed_at is null;
    if found then perform public.audit('safety_hold', new.reported_id, new.id, 'Automatic hold on a level 1 report'); end if;
  else
    perform public.audit('no_auto_hold', new.reported_id, new.id, 'Level 1 report without a match: alert only, reviewer decides');
  end if;
  return new;
end $$;
revoke all on function public.report_after_insert() from public, anon, authenticated;
drop trigger if exists reports_urgent on public.reports;
create trigger reports_urgent after insert on public.reports
  for each row execute function public.report_after_insert();

-- ---------------------------------------------------------------- visibility and chats
create or replace function public.can_discover(viewer uuid, target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.profiles v, public.profiles t
    where v.id = viewer and t.id = target and v.id <> t.id
      and v.status = 'approved' and t.status = 'approved'
      and v.safety_hold_at is null and t.safety_hold_at is null
      and not t.snoozed
      and not public.is_blocked_between(v.id, t.id)
      and (v.mode = 'both' or t.mode = 'both' or v.mode = t.mode)
      and not ((v.hide_from_own_tour or t.hide_from_own_tour)
               and coalesce(public.norm_text(v.tour_name) = public.norm_text(t.tour_name), false))
      and not ((v.hide_from_company or t.hide_from_company)
               and coalesce(public.norm_text(v.company) = public.norm_text(t.company), false))
  );
$$;

-- A chat is paused while either person is suspended or on a safety hold.
create or replace function public.can_send_in(target_match uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.matches m
    join public.profiles a on a.id = m.user_a
    join public.profiles b on b.id = m.user_b
    where m.id = target_match and m.ended_at is null and auth.uid() in (m.user_a, m.user_b)
      and not public.is_blocked_between(m.user_a, m.user_b)
      and a.status = 'approved' and b.status = 'approved'
      and a.safety_hold_at is null and b.safety_hold_at is null
  );
$$;

create or replace function public.my_route_count()
returns integer language sql stable security definer set search_path = public as $$
  with me as (
    select p.* from public.profiles p where p.id = auth.uid() and p.status in ('pending', 'approved') and p.safety_hold_at is null
  ), hits as (
    select distinct t.id
    from me
    join public.stops s on s.user_id = me.id
    join public.cities c on c.id = s.city_id
    join public.stops o on o.stop_date = s.stop_date and o.city_id = s.city_id and o.user_id <> me.id
    join public.profiles t on t.id = o.user_id
    where s.stop_date >= (now() at time zone c.timezone)::date
      and t.status = 'approved' and t.safety_hold_at is null and not t.snoozed and not t.reveal_city_on_day
      and not public.is_blocked_between(me.id, t.id)
      and (me.mode = 'both' or t.mode = 'both' or me.mode = t.mode)
      and not ((me.hide_from_own_tour or t.hide_from_own_tour)
               and coalesce(public.norm_text(me.tour_name) = public.norm_text(t.tour_name), false))
      and not ((me.hide_from_company or t.hide_from_company)
               and coalesce(public.norm_text(me.company) = public.norm_text(t.company), false))
  )
  select case when count(*) >= 3 then count(*)::integer end from hits;
$$;

-- ---------------------------------------------------------------- admin actions (every one is logged)
create or replace function public.admin_set_member(target uuid, new_status public.member_status default null,
                                                   new_verification public.verification_status default null, note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare before public.profiles;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select * into before from public.profiles where id = target;
  if before.id is null then raise exception 'no such member'; end if;
  if before.removed_at is not null and new_status is distinct from 'suspended' and new_status is not null then
    raise exception 'removed members cannot be reinstated here';
  end if;
  update public.profiles set
    status = coalesce(new_status, status),
    verification = coalesce(new_verification, verification),
    verification_note = coalesce(note, verification_note),
    -- approving someone who was held or suspended lifts the hold too
    safety_hold_at = case when new_status = 'approved' then null else safety_hold_at end,
    safety_hold_report = case when new_status = 'approved' then null else safety_hold_report end
  where id = target;
  if new_status is not null and new_status is distinct from before.status then
    perform public.audit(case
      when new_status = 'suspended' then 'suspend'
      when new_status = 'approved' and before.status = 'suspended' then 'reinstate'
      when new_status = 'approved' then 'approve' else 'set_' || new_status::text end, target, null, note);
  end if;
  if new_status = 'approved' and before.safety_hold_at is not null then
    perform public.audit('lift_hold', target, before.safety_hold_report, note);
  end if;
  if new_verification is not null and new_verification is distinct from before.verification then
    perform public.audit('verification_' || new_verification::text, target, null, note);
  end if;
  if new_status = 'approved' and before.status = 'pending' then insert into public.notifications (user_id, kind) values (target, 'approved'); end if;
  if new_verification = 'verified' and before.verification is distinct from 'verified' then
    insert into public.notifications (user_id, kind) values (target, 'verified');
  end if;
end; $$;

create or replace function public.admin_hold(target uuid, put_on boolean, note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if char_length(btrim(coalesce(note, ''))) < 5 then raise exception 'add a short reason'; end if;
  update public.profiles set safety_hold_at = case when put_on then coalesce(safety_hold_at, now()) end,
                             safety_hold_report = case when put_on then safety_hold_report end
  where id = target;
  if not found then raise exception 'no such member'; end if;
  perform public.audit(case when put_on then 'safety_hold' else 'lift_hold' end, target, null, note);
end; $$;

-- Permanent removal: final, separate from suspension. Data is kept for safety and legal reasons and
-- deleted later under the retention rules; the member is told it's final.
create or replace function public.admin_remove_member(target uuid, note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if char_length(btrim(coalesce(note, ''))) < 5 then raise exception 'add a short reason'; end if;
  if target = auth.uid() then raise exception 'cannot remove yourself'; end if;
  update public.profiles set status = 'suspended', removed_at = coalesce(removed_at, now()), safety_hold_at = null, safety_hold_report = null
  where id = target;
  if not found then raise exception 'no such member'; end if;
  update public.matches set ended_at = now() where (user_a = target or user_b = target) and ended_at is null;
  perform public.audit('remove', target, null, note);
end; $$;

create or replace function public.admin_resolve_report(report uuid, new_status public.report_status, note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare r public.reports;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if new_status in ('actioned', 'dismissed') and char_length(btrim(coalesce(note, ''))) < 5 then
    raise exception 'add a short reason';
  end if;
  update public.reports set status = new_status, admin_note = coalesce(note, admin_note),
    resolved_at = case when new_status in ('actioned', 'dismissed') then now() else null end,
    first_look_at = coalesce(first_look_at, now()),
    first_look_by = coalesce(first_look_by, auth.uid())
  where id = report returning * into r;
  if r.id is null then raise exception 'no such report'; end if;
  perform public.audit('report_' || new_status::text, r.reported_id, r.id, note);
  -- Dismissing the report that caused a hold lifts the hold, unless another level 1 report is still open.
  if new_status = 'dismissed' and exists (select 1 from public.profiles p where p.id = r.reported_id and p.safety_hold_report = r.id)
     and not exists (select 1 from public.reports o where o.reported_id = r.reported_id and o.id <> r.id and o.level = 1
                       and o.status in ('open', 'reviewing')) then
    update public.profiles set safety_hold_at = null, safety_hold_report = null where id = r.reported_id;
    perform public.audit('lift_hold', r.reported_id, r.id, 'Report dismissed');
  end if;
end; $$;

create or replace function public.admin_create_invite(invite_code text, uses smallint default 1, note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  insert into public.invites (code, max_uses, note, created_by) values (lower(btrim(invite_code)), uses, note, auth.uid());
  perform public.audit('create_invite', null, null, coalesce(note, 'single-use code'));
end; $$;

-- The report queue: most urgent first, with everything a reviewer needs on one card.
create or replace function public.admin_report_queue()
returns table (id uuid, created_at timestamptz, level smallint, due_at timestamptz, first_look_at timestamptz, status public.report_status,
               reason text, details text, admin_note text, reporter_id uuid, reporter_name text, reported_id uuid, reported_name text,
               reported_status public.member_status, reported_on_hold boolean, reported_removed boolean, other_reports bigint, had_match boolean)
language sql stable security definer set search_path = public as $$
  select r.id, r.created_at, r.level, r.due_at, r.first_look_at, r.status, r.reason, r.details, r.admin_note,
         r.reporter_id, rp.first_name, r.reported_id, tp.first_name, tp.status, tp.safety_hold_at is not null, tp.removed_at is not null,
         (select count(*) from public.reports o where o.reported_id = r.reported_id and o.id <> r.id),
         exists (select 1 from public.matches m where m.user_a = least(r.reporter_id, r.reported_id) and m.user_b = greatest(r.reporter_id, r.reported_id))
  from public.reports r
  left join public.profiles rp on rp.id = r.reporter_id
  left join public.profiles tp on tp.id = r.reported_id
  where public.is_admin() and r.status in ('open', 'reviewing')
  order by r.level, r.due_at;
$$;

create or replace function public.admin_audit_log(max_rows int default 100)
returns table (at timestamptz, actor_name text, action text, member_name text, report_id uuid, note text)
language sql stable security definer set search_path = public as $$
  select a.at, coalesce(ap.first_name, case when a.actor is null then 'Automatic' else 'Former admin' end), a.action,
         mp.first_name, a.report_id, a.note
  from public.admin_audit a
  left join public.profiles ap on ap.id = a.actor
  left join public.profiles mp on mp.id = a.member_id
  where public.is_admin()
  order by a.at desc, a.id desc
  limit least(greatest(max_rows, 1), 500);
$$;

create or replace function public.admin_member_queue()
returns table (id uuid, first_name text, age int, role_title text, tour_name text, company text, status public.member_status,
               verification public.verification_status, created_at timestamptz, open_reports bigint)
language sql stable security definer set search_path = public as $$
  select p.id, p.first_name, public.age_years(p.birth_date), p.role_title, p.tour_name, p.company, p.status, p.verification, p.created_at,
         (select count(*) from public.reports r where r.reported_id = p.id and r.status in ('open', 'reviewing'))
  from public.profiles p
  where public.is_admin() and p.removed_at is null
  order by (p.status = 'pending') desc, p.created_at desc;
$$;

revoke all on function public.admin_hold(uuid, boolean, text), public.admin_remove_member(uuid, text),
  public.admin_report_queue(), public.admin_audit_log(int) from public, anon;
grant execute on function public.admin_hold(uuid, boolean, text), public.admin_remove_member(uuid, text),
  public.admin_report_queue(), public.admin_audit_log(int) to authenticated;
