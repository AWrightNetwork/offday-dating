-- "Did you meet?" check-in (approved by Aubrey, Dec 2). The morning after an accepted plan, each person
-- gets one optional question. Answers measure the pilot's main number: how many crossings become meetings.
-- Private: a member sees only their own answers, never the other person's; admins see totals only.
-- Answers are kept one year, then deleted (and with the account, if it is deleted sooner).

create table if not exists public.meet_checkins (
  id          bigint generated always as identity primary key,
  plan_id     uuid references public.plans (id) on delete set null,  -- kept as a count if the chat is later purged
  user_id     uuid not null references public.profiles (id) on delete cascade,
  plan_date   date not null,
  city_id     smallint not null references public.cities (id),
  met         boolean not null,
  answered_at timestamptz not null default now(),
  unique (plan_id, user_id)
);
alter table public.meet_checkins enable row level security;
revoke all on public.meet_checkins from public, anon, authenticated;
grant select on public.meet_checkins to authenticated;
drop policy if exists meet_checkins_own on public.meet_checkins;
create policy meet_checkins_own on public.meet_checkins for select to authenticated using (user_id = auth.uid());

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('match', 'message', 'approved', 'verified', 'plan', 'crossroad', 'urgent_report', 'checkin'));

-- Answer (or change an answer) for an accepted plan you were part of, from its day until 14 days after.
create or replace function public.answer_meet_checkin(target_plan uuid, did_meet boolean)
returns void language plpgsql security definer set search_path = public as $$
declare p record; today date;
begin
  select pl.id, pl.match_id, pl.plan_date, pl.city_id, pl.status, m.user_a, m.user_b, c.timezone
    into p from public.plans pl join public.matches m on m.id = pl.match_id join public.cities c on c.id = pl.city_id
    where pl.id = target_plan;
  if p.id is null or auth.uid() is null or auth.uid() not in (p.user_a, p.user_b) then raise exception 'not allowed'; end if;
  if p.status <> 'accepted' then raise exception 'only accepted plans'; end if;
  today := (now() at time zone p.timezone)::date;
  if p.plan_date > today then raise exception 'not yet'; end if;
  if p.plan_date < today - 14 then raise exception 'too late'; end if;
  insert into public.meet_checkins (plan_id, user_id, plan_date, city_id, met)
    values (p.id, auth.uid(), p.plan_date, p.city_id, did_meet)
    on conflict (plan_id, user_id) do update set met = excluded.met, answered_at = now();
  update public.notifications set read_at = now()
    where user_id = auth.uid() and kind = 'checkin' and match_id = p.match_id and read_at is null;
end $$;
revoke all on function public.answer_meet_checkin(uuid, boolean) from public, anon;
grant execute on function public.answer_meet_checkin(uuid, boolean) to authenticated;

-- Hourly: at 10am in each plan's city, ask both people about yesterday's accepted plan. One question per person
-- per plan, skipped for anyone who already answered, and never across a block. Also deletes answers over a year old.
create or replace function public.queue_meet_checkins(force boolean default false)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into public.notifications (user_id, kind, match_id, about_date, about_city)
  select u.uid, 'checkin', pl.match_id, pl.plan_date, pl.city_id
  from public.plans pl
  join public.matches m on m.id = pl.match_id
  join public.cities c on c.id = pl.city_id
  cross join lateral (values (m.user_a), (m.user_b)) as u(uid)
  where pl.status = 'accepted'
    and pl.plan_date = (now() at time zone c.timezone)::date - 1
    and (force or extract(hour from now() at time zone c.timezone) = 10)
    and not exists (select 1 from public.blocks b where (b.blocker_id, b.blocked_id) in ((m.user_a, m.user_b), (m.user_b, m.user_a)))
    and not exists (select 1 from public.meet_checkins k where k.plan_id = pl.id and k.user_id = u.uid)
    and not exists (select 1 from public.notifications x where x.user_id = u.uid and x.kind = 'checkin'
                    and x.match_id = pl.match_id and x.about_date = pl.plan_date);
  get diagnostics n = row_count;
  delete from public.meet_checkins where answered_at < now() - interval '1 year';
  return n;
end $$;
revoke all on function public.queue_meet_checkins(boolean) from public, anon, authenticated;

-- Pilot numbers for the admin screen: totals only, no names. Definitions (all within the last `days`, max 30):
--   crossings        distinct pairs who can see each other now, with a stop in the same city on the same date
--                    (up to today; travel dates are deleted 30 days after they pass, so 30 days is the limit)
--   accepted_plans   accepted plans whose date has passed in the plan's city
--   both_yes / one_yes_one_no / both_no   both people answered
--   one_answer_yes / one_answer_no         only one person answered
--   no_answers       neither answered (never counted as "did not meet")
create or replace function public.admin_pilot_stats(days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d int := greatest(1, least(coalesce(days, 30), 30)); since date := current_date - d; r jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  with crossings as (
    select distinct a.user_id x, b.user_id y, a.city_id, a.stop_date
    from public.stops a join public.stops b on b.city_id = a.city_id and b.stop_date = a.stop_date and b.user_id > a.user_id
    where a.stop_date between since and current_date and public.pair_visible(a.user_id, b.user_id)
  ), past as (
    select pl.id from public.plans pl join public.cities c on c.id = pl.city_id
    where pl.status = 'accepted' and pl.plan_date >= since and pl.plan_date < (now() at time zone c.timezone)::date
  ), tally as (
    select p.id, count(k.id) n, count(k.id) filter (where k.met) yes
    from past p left join public.meet_checkins k on k.plan_id = p.id group by p.id
  )
  select jsonb_build_object(
    'days', d,
    'overlaps', (select count(*) from crossings),
    'accepted_plans', (select count(*) from tally),
    'both_yes', (select count(*) from tally where n = 2 and yes = 2),
    'one_yes_one_no', (select count(*) from tally where n = 2 and yes = 1),
    'both_no', (select count(*) from tally where n = 2 and yes = 0),
    'one_answer_yes', (select count(*) from tally where n = 1 and yes = 1),
    'one_answer_no', (select count(*) from tally where n = 1 and yes = 0),
    'no_answers', (select count(*) from tally where n = 0)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_pilot_stats(int) from public, anon;
grant execute on function public.admin_pilot_stats(int) to authenticated;

-- Every hour at :07; the function only asks where it is 10am in the plan's city. Skipped where pg_cron isn't
-- available (the test database).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.unschedule(jobid) from cron.job where jobname = 'offday-meet-checkins';
    perform cron.schedule('offday-meet-checkins', '7 * * * *', 'select public.queue_meet_checkins()');
  end if;
end $$;
