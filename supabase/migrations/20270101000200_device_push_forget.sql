-- Phone notifications, part 4: a phone can remove itself after an offline sign-out (approved 1 Jan 2027 as part of
-- the held W2 package; NOT APPLIED to production). Apply only together with W2 parts 1-3, never on its own.
--
-- The gap it closes: member A signs out with no signal, so the app can't remove A's phone registration, and nobody
-- else signs in. A's notifications would keep arriving on a phone A no longer uses. Now, when the phone registers,
-- the app keeps a random device code on the phone and the database keeps only its fingerprint (SHA-256). After an
-- offline sign-out the app sends the code the next time it's online, signed in or not, and the row is deleted.
-- The code is useless without the exact phone token, and can only delete that one row; it reads nothing.

alter table public.device_push_tokens add column if not exists forget_hash text;

-- Called by the app right after registering: remembers the fingerprint of this phone's code for the member's own row.
create or replace function public.set_device_push_forget(push_token text, code text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_app_access();
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if code is null or length(code) < 32 then raise exception 'code too short' using errcode = '22023'; end if;
  update public.device_push_tokens set forget_hash = encode(sha256(convert_to(code, 'UTF8')), 'hex')
    where token = push_token and user_id = auth.uid();
end $$;
revoke all on function public.set_device_push_forget(text, text) from public, anon;
grant execute on function public.set_device_push_forget(text, text) to authenticated;

-- Callable signed out (that's the point): deletes this phone's registration if, and only if, the code matches.
-- No access gate, because a signed-out phone has no account; it can only delete the one row its own code unlocks.
create or replace function public.forget_device_push(push_token text, code text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if push_token is null or code is null or length(code) < 32 then return; end if;
  delete from public.device_push_tokens
    where token = push_token and forget_hash is not null and forget_hash = encode(sha256(convert_to(code, 'UTF8')), 'hex');
end $$;
revoke all on function public.forget_device_push(text, text) from public;
grant execute on function public.forget_device_push(text, text) to anon, authenticated;
