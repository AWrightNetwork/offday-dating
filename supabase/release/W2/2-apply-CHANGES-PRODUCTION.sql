-- W2 apply (phone notifications, parts 1-4). CHANGES PRODUCTION. Run only inside the approved window, after
-- 1-preflight shows every *_ok true. One transaction: either all four files apply or none of them does.
-- The bodies between the markers are the four reviewed files, byte for byte and in this order (checked by the rehearsal):
--   1. 20261210000100_device_push_tokens.sql   the phone table and register_device_push
--   2. 20261218000400_device_push_gate.sql     restates both behind the private access gate (right after 1)
--   3. 20261218000500_device_push_release.sql  a phone handed to someone else drops the last member (shared phones)
--   4. 20270101000200_device_push_forget.sql   a phone removes itself after an offline sign-out
-- Adds no member data. Members' phones register the next time they open the app (Build 19 already retries).
begin;
-- ===== migration file starts: 20261210000100_device_push_tokens.sql =====
-- Push notifications for the iOS and Android apps (prepared Dec 10; NOT applied until Aubrey approves).
-- Mirrors push_subscriptions (web push): one row per phone, owned by its member, readable and removable only by
-- them. The token is an Expo push token (Apple APNs / Google FCM underneath). The existing notification trigger
-- and /api/push/dispatch are unchanged in what they decide; dispatch simply also sends to these tokens.
-- No new personal data beyond the token and the platform; deleted with the account.

create table if not exists public.device_push_tokens (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  token       text not null unique check (token ~ '^ExponentPushToken\[[A-Za-z0-9_-]{10,100}\]$'),
  platform    text not null check (platform in ('ios', 'android')),
  created_at  timestamptz not null default now(),
  last_seen   timestamptz not null default now()
);
create index if not exists device_push_tokens_user_idx on public.device_push_tokens (user_id);
alter table public.device_push_tokens enable row level security;
revoke all on public.device_push_tokens from public, anon, authenticated;
grant select, delete on public.device_push_tokens to authenticated;
drop policy if exists device_push_own on public.device_push_tokens;
create policy device_push_own on public.device_push_tokens for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Register (or refresh) this phone for the signed-in member. A phone that changes account drops the old owner's row.
create or replace function public.register_device_push(push_token text, device_platform text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  delete from public.device_push_tokens where token = push_token and user_id <> auth.uid();
  insert into public.device_push_tokens (user_id, token, platform) values (auth.uid(), push_token, device_platform)
  on conflict (token) do update set last_seen = now(), platform = excluded.platform;
end $$;
revoke all on function public.register_device_push(text, text) from public, anon;
grant execute on function public.register_device_push(text, text) to authenticated;
-- ===== migration file ends: 20261210000100_device_push_tokens.sql =====
-- ===== migration file starts: 20261218000400_device_push_gate.sql =====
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
-- ===== migration file ends: 20261218000400_device_push_gate.sql =====
-- ===== migration file starts: 20261218000500_device_push_release.sql =====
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
-- ===== migration file ends: 20261218000500_device_push_release.sql =====
-- ===== migration file starts: 20270101000200_device_push_forget.sql =====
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
-- ===== migration file ends: 20270101000200_device_push_forget.sql =====
insert into supabase_migrations.schema_migrations (version, name) values
  ('20261210000100', 'device_push_tokens'), ('20261218000400', 'device_push_gate'),
  ('20261218000500', 'device_push_release'), ('20270101000200', 'device_push_forget');
commit;
