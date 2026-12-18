-- Admin access list (found 18 Dec by the browser test of the new Admin → Access list): giving or removing access
-- failed for anyone who had signed up but not yet made a profile ("violates foreign key constraint
-- admin_audit_member_id_fkey"), which is exactly a waitlisted person being let in. The decision log links to a
-- profile, so it now links only when one exists and otherwise names the email in the note. Admin-only functions;
-- no data changed. Rollback: supabase/rollback/20261218_access_audit_no_profile_rollback.sql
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
  perform public.audit('access_granted', (select p.id from public.profiles p join auth.users u on u.id = p.id where lower(btrim(u.email)) = e limit 1), null,
    case when exists (select 1 from public.profiles p join auth.users u on u.id = p.id where lower(btrim(u.email)) = e) then note else btrim(note) || ' (' || e || ')' end);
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
  perform public.audit('access_revoked', (select p.id from public.profiles p join auth.users u on u.id = p.id where lower(btrim(u.email)) = e limit 1), null,
    case when exists (select 1 from public.profiles p join auth.users u on u.id = p.id where lower(btrim(u.email)) = e) then note else btrim(note) || ' (' || e || ')' end);
  return true;
end $$;
revoke all on function public.admin_revoke_access(text, text) from public, anon;
grant execute on function public.admin_revoke_access(text, text) to authenticated;
