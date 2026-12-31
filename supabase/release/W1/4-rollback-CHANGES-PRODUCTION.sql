-- W1 rollback. CHANGES PRODUCTION. Run only if 3-verify shows a false, or the team-account test fails.
-- One transaction. The body between the markers is supabase/rollback/20261211_plan_suggest_time_rollback.sql, byte for byte.
-- Loses: which plans were counter-suggestions (they stay as ordinary plans) and the "countered" mark (those become declined).
begin;
-- ===== rollback file starts =====
-- Rollback for 20261211000100_plan_suggest_time.sql. Countered plans become declined (the closest old meaning:
-- the receiver did not take that time), then the function (the wrapper members call and its core), the column and
-- the status are removed. Nothing else calls these, so the emergency pause, if live, keeps every other function.
drop function if exists public.suggest_plan_time(uuid, date, text, time, text, text, text);
drop function if exists public.suggest_plan_time__core(uuid, date, text, time, text, text, text);
update public.plans set status = 'declined' where status = 'countered';
alter table public.plans drop column if exists replaces;
alter table public.plans drop constraint if exists plans_status_check;
alter table public.plans add constraint plans_status_check check (status in ('proposed', 'accepted', 'declined', 'cancelled'));
-- ===== rollback file ends =====
delete from supabase_migrations.schema_migrations where version = '20261211000100' and name = 'plan_suggest_time';
commit;
