-- A phone handed to someone else never keeps the last member's notifications (31 Dec 2026, for approval: proposed as
-- a third file in the W2 window, applied right after 20261218000400; NOT APPLIED).
-- Signing out removes this phone's token (the app deletes its own row first). If that delete fails, for example
-- signing out with no signal, the row stays and the last member's notifications would keep arriving on a phone
-- someone else is now using, if that person never turns notifications on themselves (turning them on already moves
-- the token, in register_device_push). On every sign-in the app calls this with the phone's token: it removes any
-- other member's row for that token and adds nothing for the person signing in.
-- Only rows for the token the caller holds are touched; a token is never visible to other members.
-- Gated like register_device_push. Emergency pause: belongs in the "keeps working" list (privacy, like sign-out).
-- Rollback: supabase/rollback/20261218_device_push_release_rollback.sql.
create or replace function public.release_device_push(push_token text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_app_access();
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if push_token is null or length(push_token) < 10 then return; end if;
  delete from public.device_push_tokens where token = push_token and user_id <> auth.uid();
end $$;
revoke all on function public.release_device_push(text) from public, anon;
grant execute on function public.release_device_push(text) to authenticated;
comment on function public.release_device_push(text) is 'Gated by require_app_access (checks access itself, 31 Dec 2026).';
