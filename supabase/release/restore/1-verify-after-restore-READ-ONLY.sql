-- After any restore of the production database (a Supabase backup, or the do-it-yourself export below): a single SELECT.
-- It reads and cannot change anything, and shows no member content (only whether rules exist, and row counts).
-- Expect every *_ok column true. A false means a privacy rule is missing: keep the website in maintenance (or the
-- emergency pause on) and run 2-repair-after-logical-restore-CHANGES-PRODUCTION.sql, then this check again.
-- A Supabase backup restore copies the whole database, so these should all be true there; the do-it-yourself export
-- leaves out the auth and storage parts, which is what the repair script puts back.
select
  -- Photos: a private bucket with the size and type limits
  (select count(*) = 1 from storage.buckets
     where id = 'photos' and public = false and file_size_limit = 8388608
       and allowed_mime_types @> array['image/jpeg','image/png','image/webp']) as photo_bucket_private_ok,
  -- Photos: members write only in their own folder, read only whom they may see, and only with access
  (select count(*) = 5 from pg_policies where schemaname = 'storage' and tablename = 'objects'
     and policyname in ('photos_owner_insert','photos_owner_update','photos_owner_delete',
                        'photos_viewer_read','private_access_gate_photos'))           as photo_rules_ok,
  coalesce((select permissive = 'RESTRICTIVE' from pg_policies where schemaname = 'storage' and tablename = 'objects'
     and policyname = 'private_access_gate_photos'), false)                            as photo_access_gate_ok,
  -- Security alert for every new account (admins are told)
  (select count(*) = 1 from pg_trigger t where t.tgrelid = 'auth.users'::regclass
     and t.tgname = 'security_new_account' and t.tgenabled = 'O'
     and t.tgfoid = to_regprocedure('public.on_new_account()'))                          as new_account_alert_ok,
  -- Live chat updates: messages and notifications reach the other person as they happen
  (select count(*) = 2 from pg_publication_tables where pubname = 'supabase_realtime'
     and schemaname = 'public' and tablename in ('messages','notifications'))        as live_updates_ok,
  -- Every member table keeps its privacy rules switched on
  (select coalesce(bool_and(c.relrowsecurity), false) from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r')                                   as row_rules_on_ok,
  -- The private access gate is there and every member function goes through it
  (to_regprocedure('public.require_app_access()') is not null)                         as access_gate_ok,
  (select count(*) = 0 from pg_proc w join pg_namespace n on n.oid = w.pronamespace
     where n.nspname = 'public'
       and exists (select 1 from pg_proc c where c.pronamespace = w.pronamespace and c.proname = w.proname || '__core')
       and w.prosrc not like '%require_app_access%')                                   as functions_gated_ok,
  -- Which migrations the database says it has (compare with the list before the restore)
  (select count(*) from supabase_migrations.schema_migrations)                         as migrations_recorded,
  (select max(version) from supabase_migrations.schema_migrations)                     as latest_migration,
  -- Row counts only (compare with the counts written down before the restore)
  (select count(*) from auth.users)                                                    as accounts,
  (select count(*) from public.profiles)                                               as profiles,
  (select count(*) from public.photos)                                                 as photo_rows,
  (select count(*) from storage.objects where bucket_id = 'photos')                    as photo_files,
  (select count(*) from public.messages)                                               as messages;
