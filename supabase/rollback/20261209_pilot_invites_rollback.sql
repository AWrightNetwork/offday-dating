-- Rollback for 20261209000100_pilot_invites_dashboard.sql.
-- Run only if this update must be undone. Roll the app back on Vercel first, then run this in one transaction.
-- Loses: the pilot settings, the test-account marks, and which codes were pilot codes or revoked.
-- Keeps: every invite code and redemption (who used which code), and every member's approval status.

begin;

drop function if exists public.admin_pilot_dashboard();
drop function if exists public.any_test(uuid, uuid);
drop function if exists public.admin_pilot_members();
drop function if exists public.admin_set_test_account(uuid, boolean);
drop function if exists public.admin_pilot_settings();
drop function if exists public.admin_pilot_invites();
drop function if exists public.admin_set_invite_allowance(int);
drop function if exists public.admin_set_invites_paused(boolean);
drop function if exists public.admin_revoke_invite(text, text);
drop function if exists public.admin_create_pilot_invite(text);
drop function if exists public.pilot_invites_taken();
drop function if exists public.new_invite_code();

-- Redeeming goes back exactly to the live version (a valid code approves the member straight away).
create or replace function public.redeem_invite(invite_code text)
returns boolean language plpgsql security definer set search_path = public as $$
declare inv public.invites;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into inv from public.invites where code = lower(btrim(invite_code)) for update;
  if not found or inv.uses >= inv.max_uses or (inv.expires_at is not null and inv.expires_at < now()) then
    return false;
  end if;
  if not exists (select 1 from public.profiles where id = auth.uid()) then raise exception 'create your profile first'; end if;
  insert into public.invite_redemptions (code, user_id) values (inv.code, auth.uid()) on conflict do nothing;
  if found then update public.invites set uses = uses + 1 where code = inv.code; end if;
  update public.profiles set status = 'approved', is_founding_member = true where id = auth.uid() and status = 'pending';
  return true;
end; $$;
revoke all on function public.redeem_invite(text) from public, anon;
grant execute on function public.redeem_invite(text) to authenticated;

-- The old code maker, exactly as live today.
create or replace function public.admin_create_invite(invite_code text, uses smallint default 1, note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  insert into public.invites (code, max_uses, note, created_by) values (lower(btrim(invite_code)), uses, note, auth.uid());
  perform public.audit('create_invite', null, null, coalesce(note, 'single-use code'));
end; $$;

-- Unused pilot codes would become ordinary codes again (and approve on use), so expire them first.
-- The old redeem_invite approves on redemption, so every code that could still be used is closed first
-- (unused, partly used, revoked or paused alike). Nothing that was redeemed is touched.
update public.invites set expires_at = now()
where uses < max_uses and (expires_at is null or expires_at > now());

alter table public.profiles drop column if exists is_test;
alter table public.invites drop column if exists revoked_at;
alter table public.invites drop column if exists pilot;
drop table if exists public.pilot_settings;

-- Keep the access gate on redeem_invite (29 Dec): where the gate wrapped it, the line above replaced the wrapper,
-- so put the gate back in front of the restored body. Does nothing where the wrapper is intact.
do $$
begin
  if to_regprocedure('public.require_app_access()') is not null  -- only where the gate is installed
     and exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'redeem_invite'
               and p.prosrc not like '%require_app_access%') then
    drop function if exists public.redeem_invite__core(text);
    alter function public.redeem_invite(text) rename to redeem_invite__core;
    revoke all on function public.redeem_invite__core(text) from public, anon, authenticated;
    create function public.redeem_invite(invite_code text) returns boolean
      language plpgsql volatile security definer set search_path = public as
      $f$begin perform public.require_app_access(); return public.redeem_invite__core($1); end$f$;
    revoke all on function public.redeem_invite(text) from public, anon;
    grant execute on function public.redeem_invite(text) to authenticated;
    comment on function public.redeem_invite(text) is
      'Gated by require_app_access (private access gate, 9 Dec 2026). Body: redeem_invite__core';
  end if;
end $$;

commit;
