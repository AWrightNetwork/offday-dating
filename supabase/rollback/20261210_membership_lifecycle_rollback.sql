-- Rollback for 20261210000510_membership_lifecycle.sql (and the unused values from 0500, which Postgres cannot drop).
-- Keeps member_checks (the record of checks); restores the old admin functions and maps statuses back.
drop trigger if exists guard_member_status on public.profiles;
drop trigger if exists sync_check_badge on public.member_checks;
drop function if exists public.submit_for_review();
drop function if exists public.admin_approve(uuid, text);
drop function if exists public.admin_reject(uuid, text, boolean, text);
drop function if exists public.admin_request_changes(uuid, text);
drop function if exists public.admin_suspend(uuid, text);
drop function if exists public.admin_reinstate(uuid, text);
drop function if exists public.admin_set_reapply_block(uuid, boolean, text);
drop function if exists public.member_transition(uuid, public.member_status, text, text);
drop function if exists public.admin_set_check(uuid, text, text, text, text);
drop function if exists public.admin_member_checks(uuid);
drop function if exists public.sync_check_badge();
drop function if exists public.guard_member_status();
update public.profiles set status = case when status in ('profile_setup', 'in_review', 'rejected') then 'pending'::public.member_status when status = 'removed' then 'suspended'::public.member_status else status end;
update public.profiles p set verification = 'verified' from public.member_checks c where c.user_id = p.id and c.kind = 'professional' and c.status in ('passed', 'pending');
alter table public.profiles alter column status set default 'pending';
-- original admin_set_member (20261201000900_safety_admin.sql)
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
-- original admin_remove_member (20261202000200_banned_emails.sql)
create or replace function public.admin_remove_member(target uuid, note text, block_email boolean default false,
                                                      block_reason text default null)
returns text language plpgsql security definer set search_path = public as $$
declare outcome text;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if char_length(btrim(coalesce(note, ''))) < 5 then raise exception 'add a short reason'; end if;
  if target = auth.uid() then raise exception 'cannot remove yourself'; end if;
  if block_email and coalesce(block_reason, '') not in ('safety', 'abuse', 'scam', 'underage', 'ban_evasion') then
    raise exception 'choose why the email is blocked';
  end if;
  update public.profiles set status = 'suspended', removed_at = coalesce(removed_at, now()), safety_hold_at = null, safety_hold_report = null
  where id = target;
  if not found then raise exception 'no such member'; end if;
  update public.matches set ended_at = now() where (user_a = target or user_b = target) and ended_at is null;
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
