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
