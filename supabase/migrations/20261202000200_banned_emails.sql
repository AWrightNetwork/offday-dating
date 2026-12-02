-- Stop removed members from coming back with the same email (approved by Aubrey, Dec 2).
-- Off Day signs people in by email only (no phone), so the email is the identity to block.
--
-- What is stored: an HMAC-SHA256 of the normalized email, keyed with a random secret kept in Supabase Vault
-- ("offday_ban_key"). Never the email itself. Without the key, a stored value cannot be checked against a
-- guessed email, unlike a plain hash.
-- Normalizing: lower case; drop a "+tag"; for Gmail, also drop dots and treat googlemail.com as gmail.com.
-- Kept until an admin unblocks it, including after the account is deleted (that is when someone would rejoin).
-- Logged: every block and unblock goes to the admin decision log. Refused sign-ups are not stored anywhere.
-- ID and face duplicate checks come later with Persona.

-- HMAC-SHA256 (RFC 2104) using Postgres's built-in sha256(), so no extra extension is needed.
create or replace function public.hmac_sha256(k bytea, msg bytea)
returns bytea language plpgsql immutable set search_path = public as $$
declare kp bytea; ipad bytea; opad bytea; i int;
begin
  if length(k) > 64 then k := sha256(k); end if;
  kp := k || decode(repeat('00', 64 - length(k)), 'hex');
  ipad := kp; opad := kp;
  for i in 0..63 loop
    ipad := set_byte(ipad, i, get_byte(kp, i) # 54);   -- 0x36
    opad := set_byte(opad, i, get_byte(kp, i) # 92);   -- 0x5c
  end loop;
  return sha256(opad || sha256(ipad || msg));
end $$;
revoke all on function public.hmac_sha256(bytea, bytea) from public, anon, authenticated;

-- One random key, created once and kept in Vault. Skipped where Vault isn't available (the test database
-- creates its own stand-in).
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'vault')
     and not exists (select 1 from vault.decrypted_secrets where name = 'offday_ban_key') then
    perform vault.create_secret(replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
                                'offday_ban_key', 'Key for banned-email fingerprints. Rotating it unblocks everyone.');
  end if;
end $$;

create or replace function public.ban_key()
returns bytea language sql stable security definer set search_path = public as $$
  select convert_to(decrypted_secret, 'UTF8') from vault.decrypted_secrets where name = 'offday_ban_key' limit 1;
$$;
revoke all on function public.ban_key() from public, anon, authenticated;

create or replace function public.email_fingerprint(email text)
returns text language plpgsql stable security definer set search_path = public as $$
declare e text := lower(btrim(coalesce(email, ''))); local text; domain text; k bytea := public.ban_key();
begin
  if k is null or position('@' in e) = 0 then return null; end if;
  local := split_part(e, '@', 1); domain := split_part(e, '@', 2);
  local := split_part(local, '+', 1);
  if domain in ('gmail.com', 'googlemail.com') then local := replace(local, '.', ''); domain := 'gmail.com'; end if;
  if local = '' then return null; end if;
  return encode(public.hmac_sha256(k, convert_to(local || '@' || domain, 'UTF8')), 'hex');
end $$;
revoke all on function public.email_fingerprint(text) from public, anon, authenticated;

create table if not exists public.banned_emails (
  fingerprint text primary key,
  banned_at   timestamptz not null default now(),
  reason      text not null default 'removed'
);
alter table public.banned_emails enable row level security;
revoke all on public.banned_emails from public, anon, authenticated;  -- server only; no policies

-- Returns true when the email was blocked. A missing key is an error, so a removal never silently skips the block.
create or replace function public.ban_member_email(target uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare fp text; addr text;
begin
  if public.ban_key() is null then raise exception 'ban key missing: create the offday_ban_key secret in Vault'; end if;
  select u.email into addr from auth.users u where u.id = target;
  fp := public.email_fingerprint(addr);
  if fp is null then return false; end if;
  insert into public.banned_emails (fingerprint) values (fp) on conflict do nothing;
  return true;
end $$;
revoke all on function public.ban_member_email(uuid) from public, anon, authenticated;

-- Removing a member now also blocks their email from rejoining, and says so in the decision log.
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
  perform public.audit('remove', target, null, note);
  if public.ban_member_email(target) then
    perform public.audit('email_blocked', target, null, 'Email blocked from rejoining');
  else
    perform public.audit('email_not_blocked', target, null, 'No email on the account to block');
  end if;
end; $$;
revoke all on function public.admin_remove_member(uuid, text) from public, anon;
grant execute on function public.admin_remove_member(uuid, text) to authenticated;

-- Undo a mistaken block. The admin types the email; it is used once to find the fingerprint and is not stored.
create or replace function public.admin_unblock_email(email text, note text)
returns boolean language plpgsql security definer set search_path = public as $$
declare fp text;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if char_length(btrim(coalesce(note, ''))) < 5 then raise exception 'add a short reason'; end if;
  fp := public.email_fingerprint(email);
  if fp is null then return false; end if;
  delete from public.banned_emails where fingerprint = fp;
  if not found then return false; end if;
  perform public.audit('email_unblocked', null, null, note);
  return true;
end $$;
revoke all on function public.admin_unblock_email(text, text) from public, anon;
grant execute on function public.admin_unblock_email(text, text) to authenticated;

-- New profiles from a blocked email are refused, with a plain message and no detail about why.
create or replace function public.refuse_banned_profile()
returns trigger language plpgsql security definer set search_path = public as $$
declare fp text;
begin
  select public.email_fingerprint(u.email) into fp from auth.users u where u.id = new.id;
  if fp is not null and exists (select 1 from public.banned_emails b where b.fingerprint = fp) then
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
select fp from (select public.email_fingerprint(u.email) fp from public.profiles p join auth.users u on u.id = p.id
                where p.removed_at is not null) x
where fp is not null
on conflict do nothing;
