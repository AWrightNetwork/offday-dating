-- Rollback for 20270101000200_device_push_forget.sql (W2 part 4).
drop function if exists public.forget_device_push(text, text);
drop function if exists public.set_device_push_forget(text, text);
alter table public.device_push_tokens drop column if exists forget_hash;
