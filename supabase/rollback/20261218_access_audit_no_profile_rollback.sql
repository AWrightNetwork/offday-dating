-- Rollback for 20261218000300_access_audit_no_profile.sql: the two functions as in 20261210000300.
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
