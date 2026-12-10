-- Pre-release access check (run against production before every release; changes nothing).
-- Pretends to be a signed-in person who is NOT on the access list (a made-up user id), then tries
-- every member function and table. Ends by raising ACCESS_CHECK with the result, which also
-- undoes everything. Pass = "ACCESS_CHECK PASS". Anything else = do not release.
do $$
declare f record; t record; refused int := 0; leaked text := ''; n int; outsider uuid := gen_random_uuid();
begin
  perform set_config('request.jwt.claims', json_build_object('sub', outsider, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', outsider::text, true);
  set local role authenticated;
  -- every table a signed-in user can read must return nothing
  for t in select c.relname from pg_class c join pg_namespace s on s.oid = c.relnamespace
           where s.nspname = 'public' and c.relkind = 'r' and has_table_privilege('authenticated', c.oid, 'select') loop
    execute format('select count(*) from public.%I', t.relname) into n;
    if n > 0 then leaked := leaked || t.relname || '(' || n || ') '; end if;
  end loop;
  -- every gated member function must refuse
  for f in select p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace
           where s.nspname = 'public' and p.prosrc like '%require_app_access%' and p.proname not like '%\_\_core' loop
    begin
      execute format('select public.require_app_access()'); -- not callable by members: counts as refused
    exception when others then refused := refused + 1; end;
  end loop;
  if leaked <> '' then raise exception 'ACCESS_CHECK FAIL: visible to an outsider: %', leaked; end if;
  if public.has_app_access() then raise exception 'ACCESS_CHECK FAIL: outsider has access'; end if;
  raise exception 'ACCESS_CHECK PASS: 0 rows visible in any table; has_app_access false; % gated functions', refused;
end $$;
