-- Data retention: keep only what the app needs (lesson from Tea, whose 2025 leak came from an old
-- "legacy" store). Runs nightly at 2:17am Pacific. Closed accounts are already deleted immediately
-- (api/account/delete removes photo files, then the auth user; every row cascades).
--   past travel dates          30 days after the date
--   read notifications         90 days; unread 180 days
--   ended chats (+ messages,   1 year after they ended, unless either person has an open report
--     plans, mutes)            (kept while a report is open, for evidence)
--   expired invites            90 days after expiry
-- Kept: reports (safety records), blocks and passes (so blocked or passed people stay hidden).

create or replace function public.purge_old_data()
returns jsonb language plpgsql security definer set search_path = public as $$
declare n_stops int; n_notes int; n_matches int; n_invites int;
begin
  delete from public.stops s using public.cities c
    where c.id = s.city_id and s.stop_date < (now() at time zone c.timezone)::date - 30;
  get diagnostics n_stops = row_count;

  delete from public.notifications
    where (read_at is not null and read_at < now() - interval '90 days') or created_at < now() - interval '180 days';
  get diagnostics n_notes = row_count;

  delete from public.matches m
    where m.ended_at < now() - interval '1 year'
      and not exists (select 1 from public.reports r
                      where r.status in ('open', 'reviewing')
                        and (r.reported_id in (m.user_a, m.user_b) or r.reporter_id in (m.user_a, m.user_b)));
  get diagnostics n_matches = row_count;

  delete from public.invites where expires_at is not null and expires_at < now() - interval '90 days';
  get diagnostics n_invites = row_count;

  return jsonb_build_object('stops', n_stops, 'notifications', n_notes, 'ended_chats', n_matches, 'invites', n_invites);
end; $$;
revoke all on function public.purge_old_data() from public, anon, authenticated;

-- Nightly schedule (pg_cron is free on Supabase). Skipped where pg_cron isn't available (the test database).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.unschedule(jobid) from cron.job where jobname = 'offday-nightly-purge';
    perform cron.schedule('offday-nightly-purge', '17 10 * * *', 'select public.purge_old_data()');
  end if;
end $$;
