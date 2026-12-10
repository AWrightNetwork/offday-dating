-- Rollback for 20261210000300_private_access_gate.sql.
-- Restores every original member function, removes the gate policies and the admin tools.
-- The app_access table is KEPT (it is the record of who had access); drop it by hand only
-- if asked. Re-running the migration afterwards works.
do $$
declare f record; orig text;
begin
  for f in
    select p.proname, pg_get_function_identity_arguments(p.oid) idargs
    from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
    where ns.nspname = 'public' and p.proname like '%\_\_core'
  loop
    orig := left(f.proname, length(f.proname) - 6);
    execute format('drop function if exists public.%I(%s)', orig, f.idargs);
    execute format('alter function public.%I(%s) rename to %I', f.proname, f.idargs, orig);
    execute format('revoke all on function public.%I(%s) from public, anon', orig, f.idargs);
    execute format('grant execute on function public.%I(%s) to authenticated', orig, f.idargs);
  end loop;
end $$;

do $$
declare t record;
begin
  for t in select tablename from pg_policies where schemaname = 'public' and policyname = 'private_access_gate' loop
    execute format('drop policy private_access_gate on public.%I', t.tablename);
  end loop;
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists private_access_gate_photos on storage.objects';
  end if;
end $$;

drop function if exists public.admin_access_list();
drop function if exists public.admin_revoke_access(text, text);
drop function if exists public.admin_grant_access(text, text);
drop function if exists public.require_app_access();
drop function if exists public.has_app_access();
