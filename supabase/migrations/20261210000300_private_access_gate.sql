-- Private access gate (9 Dec 2026, launch-blocking).
-- Off Day is private until Aubrey approves invitations. Only people on the internal access
-- list (Aubrey, Krista, admins and named test accounts) may use any member function or data.
-- Everyone else, including accounts created before this change and their existing sessions,
-- is refused by the database itself, whatever screen, URL or API they use.
--
-- 1. public.app_access: the allowlist, by email. Rows are revoked, never deleted (audit trail).
-- 2. public.has_app_access() / require_app_access(): one check used everywhere.
-- 3. A RESTRICTIVE policy on every member table and on the photos bucket: rows are invisible
--    and unwritable without access, on top of the existing privacy rules.
-- 4. Every member function (security definer, callable by signed-in users) is wrapped so it
--    calls require_app_access() first. The original body is kept as <name>__core, which
--    signed-in users cannot call directly.
-- Nothing is deleted. Waitlisted accounts and their data stay exactly as they are.
-- Rollback: supabase/rollback/20261210_private_access_gate_rollback.sql

create table if not exists public.app_access (
  email text primary key check (email = lower(btrim(email)) and email like '%_@_%'),
  note text not null,
  added_at timestamptz not null default now(),
  added_by uuid,
  revoked_at timestamptz,
  revoked_by uuid,
  revoke_note text
);
alter table public.app_access enable row level security;
revoke all on public.app_access from public, anon, authenticated;

-- Team accounts in use today keep working: every admin and every approved member.
insert into public.app_access (email, note)
select distinct lower(btrim(u.email)), 'Team account at access-gate rollout (admin or approved on 9 Dec 2026)'
from auth.users u
where u.email is not null
  and (exists (select 1 from public.admins a where a.user_id = u.id)
       or exists (select 1 from public.profiles p where p.id = u.id and p.status = 'approved'))
on conflict (email) do nothing;

create or replace function public.has_app_access()
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    exists (select 1 from public.admins a where a.user_id = auth.uid())
    or exists (
      select 1 from public.app_access x
      join auth.users u on lower(btrim(u.email)) = x.email
      where u.id = auth.uid() and x.revoked_at is null));
$$;
revoke all on function public.has_app_access() from public, anon;
grant execute on function public.has_app_access() to authenticated;

create or replace function public.require_app_access()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_app_access() then
    raise exception 'Off Day is in private testing. This account is on the waitlist.' using errcode = '42501';
  end if;
end $$;
revoke all on function public.require_app_access() from public, anon, authenticated;

-- ---------------------------------------------------------------- admin tools (audited)
create or replace function public.admin_grant_access(member_email text, note text)
returns boolean language plpgsql security definer set search_path = public as $$
#variable_conflict use_variable
declare e text := lower(btrim(coalesce(member_email, '')));
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if char_length(btrim(coalesce(note, ''))) < 5 then raise exception 'add a short reason'; end if;
  insert into public.app_access (email, note, added_by) values (e, btrim(note), auth.uid())
  on conflict (email) do update set note = excluded.note, added_at = now(), added_by = auth.uid(),
    revoked_at = null, revoked_by = null, revoke_note = null;
  perform public.audit('access_granted', (select id from auth.users where lower(btrim(email)) = e limit 1), null, note);
  return true;
end $$;
revoke all on function public.admin_grant_access(text, text) from public, anon;
grant execute on function public.admin_grant_access(text, text) to authenticated;

create or replace function public.admin_revoke_access(member_email text, note text)
returns boolean language plpgsql security definer set search_path = public as $$
#variable_conflict use_variable
declare e text := lower(btrim(coalesce(member_email, '')));
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if char_length(btrim(coalesce(note, ''))) < 5 then raise exception 'add a short reason'; end if;
  update public.app_access set revoked_at = now(), revoked_by = auth.uid(), revoke_note = btrim(note)
  where email = e and revoked_at is null;
  if not found then return false; end if;
  perform public.audit('access_revoked', (select id from auth.users where lower(btrim(email)) = e limit 1), null, note);
  return true;
end $$;
revoke all on function public.admin_revoke_access(text, text) from public, anon;
grant execute on function public.admin_revoke_access(text, text) to authenticated;

create or replace function public.admin_access_list()
returns table (email text, note text, added_at timestamptz, revoked_at timestamptz, has_account boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return query select x.email, x.note, x.added_at, x.revoked_at,
    exists (select 1 from auth.users u where lower(btrim(u.email)) = x.email)
  from public.app_access x order by x.revoked_at nulls first, x.added_at;
end $$;
revoke all on function public.admin_access_list() from public, anon;
grant execute on function public.admin_access_list() to authenticated;

-- ---------------------------------------------------------------- tables: restrictive gate
do $$
declare t record;
begin
  for t in
    select c.oid, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
      and has_table_privilege('authenticated', c.oid, 'select,insert,update,delete')
  loop
    execute format('drop policy if exists private_access_gate on public.%I', t.relname);
    execute format('create policy private_access_gate on public.%I as restrictive for all to authenticated
                    using (public.has_app_access()) with check (public.has_app_access())', t.relname);
  end loop;
end $$;

-- Photos bucket (Supabase Storage). Skipped where the storage schema does not exist (tests).
do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists private_access_gate_photos on storage.objects';
    execute $p$create policy private_access_gate_photos on storage.objects as restrictive for all to authenticated
               using (bucket_id <> 'photos' or public.has_app_access())
               with check (bucket_id <> 'photos' or public.has_app_access())$p$;
  end if;
end $$;

-- ---------------------------------------------------------------- functions: wrap with the gate
-- Exempt: admin_* (admin-only, and admins are always on the list), helpers used inside
-- privacy rules, the gate itself, public city lookups, and trigger functions.
do $$
declare
  f record; core text; call_args text; body text; vol text; n int;
begin
  for f in
    select p.oid, p.proname, p.proretset, p.provolatile, p.pronargs,
           pg_get_function_arguments(p.oid) args, pg_get_function_identity_arguments(p.oid) idargs,
           pg_get_function_result(p.oid) res
    from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
    where ns.nspname = 'public' and p.prokind = 'f' and p.prosecdef
      and has_function_privilege('authenticated', p.oid, 'execute')
      and p.prorettype <> 'trigger'::regtype
      and p.proname not like 'admin\_%'
      and p.proname not like '%\_\_core'
      and p.proname not in ('is_admin', 'has_app_access', 'require_app_access', 'can_send_in',
                            'can_view_photo_owner', 'search_cities', 'guess_cities')
  loop
    core := f.proname || '__core';
    call_args := (select coalesce(string_agg('$' || i, ', ' order by i), '') from generate_series(1, f.pronargs) i);
    vol := case f.provolatile when 'i' then 'immutable' when 's' then 'stable' else 'volatile' end;
    if f.proretset then
      body := format('return query select * from public.%I(%s);', core, call_args);
    elsif f.res = 'void' then
      body := format('perform public.%I(%s);', core, call_args);
    else
      body := format('return public.%I(%s);', core, call_args);
    end if;
    execute format('alter function public.%I(%s) rename to %I', f.proname, f.idargs, core);
    execute format('revoke all on function public.%I(%s) from public, anon, authenticated', core, f.idargs);
    execute format('create function public.%I(%s) returns %s language plpgsql %s security definer set search_path = public as %L',
                   f.proname, f.args, f.res, vol,
                   'begin perform public.require_app_access(); ' || body || ' end');
    execute format('revoke all on function public.%I(%s) from public, anon', f.proname, f.idargs);
    execute format('grant execute on function public.%I(%s) to authenticated', f.proname, f.idargs);
    execute format('comment on function public.%I(%s) is %L', f.proname, f.idargs,
                   'Gated by require_app_access (private access gate, 9 Dec 2026). Body: ' || core);
  end loop;
end $$;
