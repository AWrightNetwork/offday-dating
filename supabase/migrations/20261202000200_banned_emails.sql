-- Stop people removed for safety or abuse from coming back with the same email (approved in principle Dec 2;
-- revised Dec 9 after Aubrey's review). Off Day signs people in by email only, so the email is the identity.
--
-- What is stored: an HMAC-SHA256 fingerprint of the normalized email, keyed with a random secret kept in
-- Supabase Vault. Never the email itself, and never the key. A fingerprint is pseudonymous personal data (it
-- can be matched against an email by anyone holding the key), so it is kept only as long as the block applies.
--
-- Normalizing (deliberately narrow, so a legitimate person is never refused because of someone else):
--   every address: surrounding spaces removed, lower case.
--   gmail.com and googlemail.com only: dots in the name removed, anything after "+" removed, googlemail.com
--   treated as gmail.com. Google documents that these all reach the same inbox.
--   every other provider: the address is kept exactly as typed (after lower-casing). A "+" or a dot elsewhere
--   may be a different mailbox, so it is never stripped.
--
-- When an email is blocked: only when an admin removes a member AND ticks "block this email", choosing a
-- reason (safety, abuse, scam or fraud, under 18, ban evasion). Removing someone does not block by default.
-- Reversal: an admin types the email in Admin -> Unblock an email, with a reason; logged in the decision log.
-- Appeal: the refusal message tells the person to write to hello@offdaydating.com.
-- Retention: kept until unblocked; the admin summary shows blocks older than a year for review.
-- Keys are versioned (key 1 = Vault secret "offday_ban_key", key n = "offday_ban_key_v<n>"). New blocks use
-- the newest key; checks use every key still referenced, so adding a new key never lifts an existing block.
-- A key must never be deleted while blocks reference it (the admin summary shows this).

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

-- Key 1, created once. Skipped where Vault isn't available (the test database creates its own stand-in).
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'vault')
     and not exists (select 1 from vault.decrypted_secrets where name = 'offday_ban_key') then
    perform vault.create_secret(replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
                                'offday_ban_key', 'Key 1 for banned-email fingerprints. Never delete while blocks use it.');
  end if;
end $$;

create or replace function public.ban_key(version int)
returns bytea language sql stable security definer set search_path = public as $$
  select convert_to(decrypted_secret, 'UTF8') from vault.decrypted_secrets
  where name = case when version = 1 then 'offday_ban_key' else 'offday_ban_key_v' || version end limit 1;
$$;
revoke all on function public.ban_key(int) from public, anon, authenticated;

-- The newest key that exists (used for new blocks).
create or replace function public.ban_key_current()
returns int language sql stable security definer set search_path = public as $$
  select max(case when name = 'offday_ban_key' then 1 else substring(name from '_v([0-9]+)$')::int end)
  from vault.decrypted_secrets where name ~ '^offday_ban_key(_v[0-9]+)?$';
$$;
revoke all on function public.ban_key_current() from public, anon, authenticated;

create or replace function public.normalize_email(email text)
returns text language plpgsql immutable set search_path = public as $$
declare e text := lower(regexp_replace(coalesce(email, ''), '^\s+|\s+$', '', 'g')); local text; domain text;
begin
  if e !~ '^[^@\s]+@[^@\s]+$' then return null; end if;
  local := split_part(e, '@', 1); domain := split_part(e, '@', 2);
  if domain in ('gmail.com', 'googlemail.com') then
    local := replace(split_part(local, '+', 1), '.', '');
    domain := 'gmail.com';
  end if;
  if local = '' then return null; end if;
  return local || '@' || domain;
end $$;
revoke all on function public.normalize_email(text) from public, anon, authenticated;

create or replace function public.email_fingerprint(email text, version int)
returns text language plpgsql stable security definer set search_path = public as $$
declare n text := public.normalize_email(email); k bytea := public.ban_key(version);
begin
  if k is null or n is null then return null; end if;
  return encode(public.hmac_sha256(k, convert_to(n, 'UTF8')), 'hex');
end $$;
revoke all on function public.email_fingerprint(text, int) from public, anon, authenticated;

create table if not exists public.banned_emails (
  key_version smallint not null default 1,
  fingerprint text not null,
  reason      text not null check (reason in ('safety', 'abuse', 'scam', 'underage', 'ban_evasion')),
  banned_at   timestamptz not null default now(),
  primary key (key_version, fingerprint)
);
alter table public.banned_emails enable row level security;
revoke all on public.banned_emails from public, anon, authenticated;  -- server only; no policies

-- Is this email blocked under any key still in use?
create or replace function public.is_email_banned(email text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from (select distinct key_version from public.banned_emails) v
    join public.banned_emails b on b.key_version = v.key_version
      and b.fingerprint = public.email_fingerprint(email, v.key_version)
  );
$$;
revoke all on function public.is_email_banned(text) from public, anon, authenticated;

-- Returns 'blocked', 'no_email' or 'key_missing'. Never raises for a missing key, so removing a dangerous
-- member can never be stopped by a Vault problem; the caller logs and reports the outcome instead.
create or replace function public.ban_member_email(target uuid, why text)
returns text language plpgsql security definer set search_path = public as $$
declare v int := public.ban_key_current(); fp text; addr text;
begin
  if v is null or public.ban_key(v) is null then return 'key_missing'; end if;
  select u.email into addr from auth.users u where u.id = target;
  fp := public.email_fingerprint(addr, v);
  if fp is null then return 'no_email'; end if;
  insert into public.banned_emails (key_version, fingerprint, reason) values (v, fp, why) on conflict do nothing;
  return 'blocked';
end $$;
revoke all on function public.ban_member_email(uuid, text) from public, anon, authenticated;

-- Removing a member: unchanged, plus an optional email block that needs a reason category.
-- Returns 'removed', 'removed_email_blocked', 'removed_no_email' or 'removed_key_missing'. The removal always
-- happens; a failed block is logged and shown to the admin, never a reason to keep the member.
drop function if exists public.admin_remove_member(uuid, text);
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
revoke all on function public.admin_remove_member(uuid, text, boolean, text) from public, anon;
grant execute on function public.admin_remove_member(uuid, text, boolean, text) to authenticated;

-- Undo a mistaken block (after an appeal or a review). The typed email is used once and not stored.
create or replace function public.admin_unblock_email(email text, note text)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int := 0; k int;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if char_length(btrim(coalesce(note, ''))) < 5 then raise exception 'add a short reason'; end if;
  for k in select distinct key_version from public.banned_emails loop
    delete from public.banned_emails where key_version = k and fingerprint = public.email_fingerprint(email, k);
    n := n + (case when found then 1 else 0 end);
  end loop;
  if n = 0 then return false; end if;
  perform public.audit('email_unblocked', null, null, note);
  return true;
end $$;
revoke all on function public.admin_unblock_email(text, text) from public, anon;
grant execute on function public.admin_unblock_email(text, text) to authenticated;

-- For the yearly review and key safety: counts only, never fingerprints.
create or replace function public.admin_banned_summary()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return jsonb_build_object(
    'total', (select count(*) from public.banned_emails),
    'by_reason', coalesce((select jsonb_object_agg(reason, n) from (select reason, count(*) n from public.banned_emails group by reason) x), '{}'::jsonb),
    'older_than_a_year', (select count(*) from public.banned_emails where banned_at < now() - interval '1 year'),
    'keys_in_use', coalesce((select jsonb_agg(jsonb_build_object('version', key_version, 'key_present', public.ban_key(key_version) is not null))
                             from (select distinct key_version from public.banned_emails) v), '[]'::jsonb),
    'current_key', public.ban_key_current());
end $$;
revoke all on function public.admin_banned_summary() from public, anon;
grant execute on function public.admin_banned_summary() to authenticated;

-- New profiles from a blocked email are refused, with a plain message and no detail about why.
create or replace function public.refuse_banned_profile()
returns trigger language plpgsql security definer set search_path = public as $$
declare addr text;
begin
  select u.email into addr from auth.users u where u.id = new.id;
  if addr is not null and public.is_email_banned(addr) then
    raise exception 'account_unavailable: This email can''t be used to join Off Day. If you think this is a mistake, write to hello@offdaydating.com.'
      using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.refuse_banned_profile() from public, anon, authenticated;
drop trigger if exists profiles_refuse_banned on public.profiles;
create trigger profiles_refuse_banned before insert on public.profiles
  for each row execute function public.refuse_banned_profile();

-- No backfill: earlier removals had no block reason, and there are none in production (checked Dec 9).
