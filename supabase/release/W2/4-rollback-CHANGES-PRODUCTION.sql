-- W2 rollback. CHANGES PRODUCTION. Run only if 3-verify shows a false, or the live check fails.
-- Undoes part 4, then part 3, then parts 1-2, in one transaction. The bodies between the markers are the three
-- reviewed rollback files, byte for byte. The last one has its own begin/commit: inside this transaction its begin
-- only prints a warning, and its commit ends the whole rollback at once.
-- Loses only the phone registrations made since W2 (phones register again when W2 is re-applied). Web push is untouched.
begin;
-- ===== rollback file starts: 20270101_device_push_forget_rollback.sql =====
-- Rollback for 20270101000200_device_push_forget.sql (W2 part 4).
drop function if exists public.forget_device_push(text, text);
drop function if exists public.set_device_push_forget(text, text);
alter table public.device_push_tokens drop column if exists forget_hash;
-- ===== rollback file ends: 20270101_device_push_forget_rollback.sql =====
-- ===== rollback file starts: 20261218_device_push_release_rollback.sql =====
-- Rollback for 20261218000500_device_push_release: removes the function. No data is touched.
-- The app treats a missing function as "nothing to do", so phones keep working.
drop function if exists public.release_device_push(text);
-- ===== rollback file ends: 20261218_device_push_release_rollback.sql =====
delete from supabase_migrations.schema_migrations where version in ('20261210000100', '20261218000400', '20261218000500', '20270101000200');
-- ===== rollback file starts: 20261210_device_push_tokens_rollback.sql =====
-- Rollback for 20261210000100_device_push_tokens.sql. Phones stop getting push until re-registered after a
-- re-release; web push is unaffected. Roll the app back first (dispatch tolerates the table being absent).
begin;
drop function if exists public.register_device_push(text, text);
drop table if exists public.device_push_tokens;
commit;
-- ===== rollback file ends: 20261210_device_push_tokens_rollback.sql =====
