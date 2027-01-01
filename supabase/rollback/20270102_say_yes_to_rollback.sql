-- Rollback for 20270102000100_say_yes_to.sql. Members' picks are removed with the column.
drop function if exists public.yes_to_for(uuid[]);
drop trigger if exists profiles_yes_to on public.profiles;
drop function if exists public.yes_to_clean();
alter table public.profiles drop column if exists yes_to;
drop table if exists public.yes_to_options;
