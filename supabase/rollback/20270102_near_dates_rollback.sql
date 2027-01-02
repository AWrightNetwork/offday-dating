-- Rollback for 20270102000200_near_dates.sql (development only). Removes the read and the switch; members' switch
-- values go with the column, which is intended (nothing else depends on it).
begin;
drop function if exists public.near_dates();
alter table public.profiles drop column if exists show_near_dates;
commit;
