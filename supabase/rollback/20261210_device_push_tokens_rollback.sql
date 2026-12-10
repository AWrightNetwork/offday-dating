-- Rollback for 20261210000100_device_push_tokens.sql. Phones stop getting push until re-registered after a
-- re-release; web push is unaffected. Roll the app back first (dispatch tolerates the table being absent).
begin;
drop function if exists public.register_device_push(text, text);
drop table if exists public.device_push_tokens;
commit;
