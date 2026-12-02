-- Stop removed members from coming back with the same email (approved by Aubrey, Dec 2).
-- Off Day signs people in by email only (no phone), so the email is the identity to block.
-- We keep only a one-way fingerprint (SHA-256) of the normalized email, never the email itself,
-- and keep it after the account is deleted: that is exactly when someone would try to rejoin.
-- Normalizing: lower case; drop a "+tag"; for Gmail, also drop dots (they are ignored by Gmail).
-- ID and face duplicate checks come later with Persona.

create or replace function public.email_fingerprint(email text)
returns text language plpgsql immutable set search_path = public as $$
declare e text := lower(btrim(coalesce(email, ''))); local text; domain text;
begin
  if position('@' in e) = 0 then return null; end if;
  local := split_part(e, '@', 1); domain := split_part(e, '@', 2);
  local := split_part(local, '+', 1);
  if domain in ('gmail.com', 'googlemail.com') then local := replace(local, '.', ''); domain := 'gmail.com'; end if;
  if local = '' then return null; end if;
  return encode(sha256(convert_to(local || '@' || domain, 'UTF8')), 'hex');
end $$;
revoke all on function public.email_fingerprint(text) from public, anon, authenticated;

create table if not exists public.banned_emails (
  fingerprint text primary key,
  banned_at   timestamptz not null default now(),
  reason      text not null default 'removed'
);
alter table public.banned_emails enable row level security;
revoke all on public.banned_emails from public, anon, authenticated;  -- server only; no policies

create or replace function public.ban_member_email(target uuid)
returns void language plpgsql security definer set search_path = public as $$
declare fp text;
begin
  select public.email_fingerprint(u.email) into fp from auth.users u where u.id = target;
  if fp is not null then insert into public.banned_emails (fingerprint) values (fp) on conflict do nothing; end if;
end $$;
revoke all on function public.ban_member_email(uuid) from public, anon, authenticated;

-- Removing a member now also blocks their email from rejoining.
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
  perform public.ban_member_email(target);
  perform public.audit('remove', target, null, note);
end; $$;
revoke all on function public.admin_remove_member(uuid, text) from public, anon;
grant execute on function public.admin_remove_member(uuid, text) to authenticated;

-- New profiles from a banned email are refused, with a plain message and no detail about why.
create or replace function public.refuse_banned_profile()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.banned_emails b join auth.users u on b.fingerprint = public.email_fingerprint(u.email)
             where u.id = new.id) then
    raise exception 'account_unavailable: This email can''t be used to join Off Day. If you think this is a mistake, write to hello@offdaydating.com.'
      using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.refuse_banned_profile() from public, anon, authenticated;
drop trigger if exists profiles_refuse_banned on public.profiles;
create trigger profiles_refuse_banned before insert on public.profiles
  for each row execute function public.refuse_banned_profile();

-- Members removed before this change.
insert into public.banned_emails (fingerprint)
select public.email_fingerprint(u.email) from public.profiles p join auth.users u on u.id = p.id
where p.removed_at is not null and public.email_fingerprint(u.email) is not null
on conflict do nothing;
