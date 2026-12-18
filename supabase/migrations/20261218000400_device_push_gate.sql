-- Phone push (W2) behind the private access gate, whatever order the two arrive in (18 Dec 2026).
-- In production the gate (20261210000300) is live but the phone-push table (20261210000100) is not. Applied after
-- the gate, 20261210000100 on its own would add a member function that skips the access check and a member table
-- without the gate policy (the gate only wraps what exists when it runs). This restates both, gated, and is safe in
-- either order: on a fresh database the gate's wrapper and its __core copy are replaced by one function that checks
-- access itself, as every new member function must. Apply in the same window as 20261210000100, right after it.
-- Rollback: supabase/rollback/20261210_device_push_tokens_rollback.sql removes the table and the function.
drop function if exists public.register_device_push__core(text, text);

create or replace function public.register_device_push(push_token text, device_platform text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_app_access();
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  delete from public.device_push_tokens where token = push_token and user_id <> auth.uid();
  insert into public.device_push_tokens (user_id, token, platform) values (auth.uid(), push_token, device_platform)
  on conflict (token) do update set last_seen = now(), platform = excluded.platform;
end $$;
revoke all on function public.register_device_push(text, text) from public, anon;
grant execute on function public.register_device_push(text, text) to authenticated;
comment on function public.register_device_push(text, text) is 'Gated by require_app_access (checks access itself, 18 Dec 2026).';

drop policy if exists private_access_gate on public.device_push_tokens;
create policy private_access_gate on public.device_push_tokens as restrictive for all to authenticated
  using (public.has_app_access()) with check (public.has_app_access());
