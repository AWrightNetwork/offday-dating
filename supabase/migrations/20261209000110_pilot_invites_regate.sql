-- Keeps the private access gate on redeem_invite after the 9 Dec pilot-tools change (29 Dec 2026, for approval).
--
-- Why: production received the access gate (20261210000300) before the 9 Dec change. The gate renamed
-- redeem_invite to redeem_invite__core and put a wrapper in front of it that calls require_app_access().
-- The 9 Dec change then does `create or replace function public.redeem_invite`, which would replace the
-- wrapper with an ungated body. This file puts the gate back in exactly the gate's own way.
-- Where the gate is not installed yet, or its wrapper survived (test backends, where 9 Dec runs before the gate), it does nothing.
-- Apply in the same window, straight after 20261209000100. Rollback: run the 9 Dec rollback (it restores
-- the gated original), see supabase/rollback/20261209_pilot_invites_rollback.sql.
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
