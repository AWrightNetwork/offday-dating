-- W2 rollback. CHANGES PRODUCTION. Only if 3-verify shows a false, or a post-release check fails and Aubrey says roll back.
-- Website first: redeploy the live version before W2 (f1f2c82), so nothing tries to send to phones. Then this, in one
-- transaction, in reverse order. Removes the phone table and every registration in it (phones re-register after a
-- re-release); web push and everything else are untouched. Then run 5-verify-rollback.
begin;
-- ===== 20270101_device_push_forget_rollback.sql =====
-- Rollback for 20270101000200_device_push_forget.sql (W2 part 4).
drop function if exists public.forget_device_push(text, text);
drop function if exists public.set_device_push_forget(text, text);
alter table public.device_push_tokens drop column if exists forget_hash;
-- ===== 20261218_device_push_release_rollback.sql =====
-- Rollback for 20261218000500_device_push_release: removes the function. No data is touched.
-- The app treats a missing function as "nothing to do", so phones keep working.
drop function if exists public.release_device_push(text);
-- ===== 20261210_device_push_tokens_rollback.sql =====
-- Rollback for 20261210000100_device_push_tokens.sql. Phones stop getting push until re-registered after a
-- re-release; web push is unaffected. Roll the app back first (dispatch tolerates the table being absent).
drop function if exists public.register_device_push(text, text);
drop table if exists public.device_push_tokens;
delete from supabase_migrations.schema_migrations
  where version in ('20261210000100', '20261218000400', '20261218000500', '20270101000200');
commit;
