-- Membership lifecycle, part 2 of 2 (agreed model v2, 9 Dec 2026; see "Off Day membership and access
-- architecture", section 8).
--
-- Membership status (one meaning per value):
--   profile_setup -> in_review -> approved | rejected
--   approved <-> suspended;  approved | suspended -> removed (final)
--   rejected -> in_review only after 90 days and if not blocked; in_review -> profile_setup (changes needed)
-- Access (the allowlist) and safety holds are separate records and never change here.
--
-- Enforcement: a trigger refuses any status change not in the list above, and any change made directly by
-- a signed-in user. Every change goes through a function below that checks, records and audits it.
-- Verification: the generic Verified badge is replaced by recorded checks (member_checks). The badge column
-- profiles.verification is kept only as a cache, set from a PASSED professional check.
-- Rollback: supabase/rollback/20261210_membership_lifecycle_rollback.sql

alter table public.profiles
  add column if not exists status_changed_at   timestamptz,
  add column if not exists rejected_at         timestamptz,
  add column if not exists reapply_after       timestamptz,
  add column if not exists reapply_blocked     boolean not null default false,
  add column if not exists reapply_block_reason text check (char_length(reapply_block_reason) <= 500);
alter table public.profiles alter column status set default 'profile_setup';

-- ---------------------------------------------------------------- existing data (allowed once, here)
select set_config('offday.allow_any_status', 'on', true);
update public.profiles p set status = case
    when p.removed_at is not null then 'removed'::public.member_status
    when exists (select 1 from public.photos ph where ph.user_id = p.id) then 'in_review'::public.member_status
    else 'profile_setup'::public.member_status end,
  status_changed_at = now()
where p.status = 'pending' or (p.removed_at is not null and p.status <> 'removed');
select set_config('offday.allow_any_status', '', true);

-- ---------------------------------------------------------------- transition guard
create or replace function public.guard_member_status()
returns trigger language plpgsql as $$
declare ok boolean;
begin
  if tg_op = 'INSERT' then
    if new.status not in ('profile_setup') and coalesce(current_setting('offday.allow_any_status', true), '') <> 'on' then
      raise exception 'new profiles start in profile setup';
    end if;
    return new;
  end if;
  if new.status is not distinct from old.status then return new; end if;
  if current_user = 'authenticated' then raise exception 'membership status can only change through Off Day actions'; end if;
  if coalesce(current_setting('offday.allow_any_status', true), '') = 'on' then
    new.status_changed_at := now(); return new;
  end if;
  ok := (old.status::text, new.status::text) in (
    ('profile_setup', 'in_review'), ('in_review', 'approved'), ('in_review', 'rejected'), ('in_review', 'profile_setup'),
    ('rejected', 'in_review'), ('approved', 'suspended'), ('suspended', 'approved'),
    ('approved', 'removed'), ('suspended', 'removed'), ('in_review', 'removed'), ('rejected', 'removed'), ('profile_setup', 'removed'),
    ('pending', 'in_review'), ('pending', 'approved'), ('pending', 'rejected'), ('pending', 'removed'));
  if not ok then raise exception 'not allowed: % to %', old.status, new.status; end if;
  new.status_changed_at := now();
  return new;
end $$;
drop trigger if exists guard_member_status on public.profiles;
create trigger guard_member_status before insert or update of status on public.profiles
  for each row execute function public.guard_member_status();

-- ---------------------------------------------------------------- member: submit for review
create or replace function public.submit_for_review()
returns text language plpgsql security definer set search_path = public as $$
declare p public.profiles;
begin
  perform public.require_app_access();
  select * into p from public.profiles where id = auth.uid() for update;
  if p.id is null then raise exception 'create your profile first'; end if;
  if p.status = 'in_review' then return 'in_review'; end if;
  if p.status = 'rejected' then
    if p.reapply_blocked then raise exception 'reapplying is not available for this account'; end if;
    if p.reapply_after is not null and p.reapply_after > now() then
      raise exception 'you can reapply from %', to_char(p.reapply_after, 'DD Mon YYYY');
    end if;
  elsif p.status <> 'profile_setup' then
    raise exception 'nothing to submit';
  end if;
  if char_length(btrim(coalesce(p.first_name, ''))) = 0 then raise exception 'add your first name'; end if;
  if not exists (select 1 from public.photos where user_id = p.id) then raise exception 'add at least one photo'; end if;
  update public.profiles set status = 'in_review' where id = p.id;
  insert into public.admin_audit (actor, action, member_id, note) values (null, 'submitted_for_review', p.id, 'by the member');
  return 'in_review';
end $$;
revoke all on function public.submit_for_review() from public, anon;
grant execute on function public.submit_for_review() to authenticated;

-- ---------------------------------------------------------------- admin transitions
create or replace function public.member_transition(target uuid, to_status public.member_status, action text, note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if char_length(btrim(coalesce(note, ''))) < 5 then raise exception 'add a short reason'; end if;
  if target = auth.uid() then raise exception 'not on your own account'; end if;
  update public.profiles set status = to_status where id = target;   -- the guard refuses anything not allowed
  if not found then raise exception 'no such member'; end if;
  perform public.audit(action, target, null, note);
end $$;
revoke all on function public.member_transition(uuid, public.member_status, text, text) from public, anon, authenticated;

create or replace function public.admin_approve(target uuid, note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if not exists (select 1 from public.app_access x join auth.users u on lower(btrim(u.email)) = x.email
                 where u.id = target and x.revoked_at is null) then
    raise exception 'grant access first: this person is not on the access list';
  end if;
  if not exists (select 1 from public.profiles where id = target and status in ('in_review', 'pending')) then
    raise exception 'only profiles in review can be approved';
  end if;
  perform public.member_transition(target, 'approved', 'approve', note);
  insert into public.notifications (user_id, kind) values (target, 'approved');
end $$;

create or replace function public.admin_reject(target uuid, note text, block_reapply boolean default false, block_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if block_reapply and char_length(btrim(coalesce(block_reason, ''))) < 5 then raise exception 'give the reason reapplying is blocked'; end if;
  if not exists (select 1 from public.profiles where id = target and status in ('in_review', 'pending')) then
    raise exception 'only profiles in review can be declined';
  end if;
  perform public.member_transition(target, 'rejected', 'reject', note);
  update public.profiles set rejected_at = now(), reapply_after = now() + interval '90 days',
    reapply_blocked = block_reapply, reapply_block_reason = case when block_reapply then btrim(block_reason) end
  where id = target;
  if block_reapply then perform public.audit('reapply_blocked', target, null, block_reason); end if;
end $$;

create or replace function public.admin_request_changes(target uuid, note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if not exists (select 1 from public.profiles where id = target and status = 'in_review') then
    raise exception 'only profiles in review can be sent back';
  end if;
  perform public.member_transition(target, 'profile_setup', 'changes_requested', note);
end $$;

create or replace function public.admin_suspend(target uuid, note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if not exists (select 1 from public.profiles where id = target and status = 'approved') then
    raise exception 'only approved members can be suspended';
  end if;
  perform public.member_transition(target, 'suspended', 'suspend', note);   -- matches stay; suspension hides the member
end $$;

create or replace function public.admin_reinstate(target uuid, note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if not exists (select 1 from public.profiles where id = target and status = 'suspended') then
    raise exception 'only suspended members can be reinstated';
  end if;
  perform public.member_transition(target, 'approved', 'reinstate', note);   -- safety holds stay as they are
end $$;

create or replace function public.admin_set_reapply_block(target uuid, blocked boolean, note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if char_length(btrim(coalesce(note, ''))) < 5 then raise exception 'add a short reason'; end if;
  update public.profiles set reapply_blocked = blocked, reapply_block_reason = case when blocked then btrim(note) end
  where id = target and status = 'rejected';
  if not found then raise exception 'only declined applicants'; end if;
  perform public.audit(case when blocked then 'reapply_blocked' else 'reapply_unblocked' end, target, null, note);
end $$;

do $$ declare f text; begin
  foreach f in array array['admin_approve(uuid, text)', 'admin_reject(uuid, text, boolean, text)', 'admin_request_changes(uuid, text)',
                           'admin_suspend(uuid, text)', 'admin_reinstate(uuid, text)', 'admin_set_reapply_block(uuid, boolean, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Removal: final. Status becomes removed, access is revoked, matches end. Safety holds are left as recorded.
create or replace function public.admin_remove_member(target uuid, note text, block_email boolean default false,
                                                      block_reason text default null)
returns text language plpgsql security definer set search_path = public as $$
#variable_conflict use_variable
declare outcome text; addr text;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if char_length(btrim(coalesce(note, ''))) < 5 then raise exception 'add a short reason'; end if;
  if target = auth.uid() then raise exception 'cannot remove yourself'; end if;
  if block_email and coalesce(block_reason, '') not in ('safety', 'abuse', 'scam', 'underage', 'ban_evasion') then
    raise exception 'choose why the email is blocked';
  end if;
  update public.profiles set status = 'removed', removed_at = coalesce(removed_at, now()) where id = target and status <> 'removed';
  if not found and not exists (select 1 from public.profiles where id = target) then raise exception 'no such member'; end if;
  update public.matches set ended_at = now() where (user_a = target or user_b = target) and ended_at is null;
  select lower(btrim(email)) into addr from auth.users where id = target;
  update public.app_access set revoked_at = now(), revoked_by = auth.uid(), revoke_note = 'removed: ' || btrim(note)
  where email = addr and revoked_at is null;
  perform public.audit('remove', target, null, note);
  if not block_email then return 'removed'; end if;
  outcome := public.ban_member_email(target, block_reason);
  if outcome = 'blocked' then
    perform public.audit('email_blocked', target, null, 'Email blocked from rejoining: ' || block_reason);
    return 'removed_email_blocked';
  end if;
  perform public.audit('email_not_blocked', target, null,
    case outcome when 'key_missing' then 'Email NOT blocked: the ban key is missing from Vault'
                 else 'No email on the account to block' end);
  return 'removed_' || outcome;
end; $$;

-- Legacy admin buttons (until the new admin screen): routed through the same rules. It no longer lifts
-- safety holds, and it no longer sets a Verified badge (use admin_set_check with evidence).
create or replace function public.admin_set_member(target uuid, new_status public.member_status default null,
  new_verification public.verification_status default null, note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare cur public.member_status;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if new_verification is not null then raise exception 'record a check with its evidence instead'; end if;
  select status into cur from public.profiles where id = target;
  if cur is null then raise exception 'no such member'; end if;
  if new_status = 'approved' and cur = 'suspended' then perform public.admin_reinstate(target, coalesce(note, 'Reinstated'));
  elsif new_status = 'approved' then perform public.admin_approve(target, coalesce(note, 'Approved'));
  elsif new_status = 'suspended' then perform public.admin_suspend(target, note);
  elsif new_status is not null then raise exception 'use the specific action for %', new_status;
  end if;
end $$;

-- The route count on the waiting screen counts for members setting up or in review (was: pending).
-- The access gate (20261210000300) wraps my_route_count; this replaces the wrapped body only.
create or replace function public.my_route_count__core()
returns integer language sql stable security definer set search_path = public as $$
  with me as (
    select p.id from public.profiles p where p.id = auth.uid() and p.status in ('pending', 'profile_setup', 'in_review', 'approved')
  ), hits as (
    select distinct t.id
    from me
    join public.stops s on s.user_id = me.id
    join public.cities c on c.id = s.city_id
    join public.stops o on o.stop_date = s.stop_date and o.city_id = s.city_id and o.user_id <> me.id
    join public.profiles t on t.id = o.user_id
    where s.stop_date >= (now() at time zone c.timezone)::date
      and t.status = 'approved' and not t.reveal_city_on_day
      and public.pair_visible(me.id, t.id)
  )
  select case when count(*) >= 3 then count(*)::integer end from hits;
$$;

revoke all on function public.my_route_count__core() from public, anon, authenticated;

-- ---------------------------------------------------------------- verification checks
create table if not exists public.member_checks (
  user_id       uuid not null references public.profiles (id) on delete cascade,
  kind          text not null check (kind in ('identity', 'professional')),
  status        text not null check (status in ('pending', 'passed', 'failed', 'removed')),
  method        text not null check (char_length(method) between 3 and 200),
  evidence_type text check (evidence_type in ('credits', 'laminate', 'call_sheet', 'reference', 'id_provider', 'not_recorded')),
  checked_by    uuid,                 -- admin who did it; null = a named process (method says which)
  checked_at    timestamptz not null default now(),
  note          text check (char_length(note) <= 1000),   -- internal only
  primary key (user_id, kind)
);
alter table public.member_checks enable row level security;
revoke all on public.member_checks from public, anon, authenticated;

-- The badge cache follows the professional check: shown only while passed.
create or replace function public.sync_check_badge()
returns trigger language plpgsql security definer set search_path = public as $$
declare uid uuid := coalesce(new.user_id, old.user_id);
begin
  update public.profiles set verification = case
    when exists (select 1 from public.member_checks where user_id = uid and kind = 'professional' and status = 'passed')
    then 'verified'::public.verification_status else 'unverified'::public.verification_status end
  where id = uid;
  return null;
end $$;
drop trigger if exists sync_check_badge on public.member_checks;
create trigger sync_check_badge after insert or update or delete on public.member_checks
  for each row execute function public.sync_check_badge();

create or replace function public.admin_set_check(target uuid, check_kind text, new_status text, evidence text, note text)
returns void language plpgsql security definer set search_path = public as $$
declare before_status text;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if char_length(btrim(coalesce(note, ''))) < 5 then raise exception 'add a short reason'; end if;
  if check_kind = 'identity' and new_status = 'passed' then raise exception 'identity is passed only by the ID provider'; end if;
  if check_kind = 'professional' and new_status = 'passed' and coalesce(evidence, '') not in ('credits', 'laminate', 'call_sheet', 'reference') then
    raise exception 'say what was seen: credits, laminate, call sheet or reference';
  end if;
  select status into before_status from public.member_checks where user_id = target and kind = check_kind;
  insert into public.member_checks (user_id, kind, status, method, evidence_type, checked_by, checked_at, note)
  values (target, check_kind, new_status, 'Checked by the Off Day team', evidence, auth.uid(), now(), btrim(note))
  on conflict (user_id, kind) do update set status = excluded.status, method = excluded.method, evidence_type = excluded.evidence_type,
    checked_by = excluded.checked_by, checked_at = excluded.checked_at, note = excluded.note;
  perform public.audit('check_' || check_kind || '_' || new_status, target, null, note);
  if check_kind = 'professional' and new_status = 'passed' and before_status is distinct from 'passed' then
    insert into public.notifications (user_id, kind) values (target, 'verified');
  end if;
end $$;
revoke all on function public.admin_set_check(uuid, text, text, text, text) from public, anon;
grant execute on function public.admin_set_check(uuid, text, text, text, text) to authenticated;

create or replace function public.admin_member_checks(target uuid)
returns table (kind text, status text, method text, evidence_type text, checked_by uuid, checked_at timestamptz, note text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return query select c.kind, c.status, c.method, c.evidence_type, c.checked_by, c.checked_at, c.note
  from public.member_checks c where c.user_id = target order by c.kind;
end $$;
revoke all on function public.admin_member_checks(uuid) from public, anon;
grant execute on function public.admin_member_checks(uuid) to authenticated;

-- Existing Verified badges had no recorded evidence: they become pending re-checks and the badge is hidden
-- until a check with evidence is recorded.
insert into public.member_checks (user_id, kind, status, method, evidence_type, note)
select id, 'professional', 'pending', 'Marked Verified before checks were recorded', 'not_recorded',
       'Re-check with evidence to show a badge'
from public.profiles where verification = 'verified'
on conflict (user_id, kind) do nothing;
update public.profiles set verification = 'unverified' where verification = 'verified';
