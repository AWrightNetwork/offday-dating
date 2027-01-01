-- Rollback for 20261218000500_device_push_release: removes the function. No data is touched.
-- The app treats a missing function as "nothing to do", so phones keep working.
drop function if exists public.release_device_push(text);
