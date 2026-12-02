-- "Did you meet?" check-in (approved by Aubrey, Dec 2). The morning after an accepted plan, each person
-- gets one optional question. Answers measure the pilot's main number: how many crossings become meetings.
-- Private: a member sees only their own answers; admins see totals only, never who said what.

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

-- Daily: ask both people about yesterday's accepted plans (yesterday in the plan's city). One question per plan,
-- skipped for anyone who already answered, and never across a block.
create or replace function public.queue_meet_checkins()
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
    and not exists (select 1 from public.blocks b where (b.blocker_id, b.blocked_id) in ((m.user_a, m.user_b), (m.user_b, m.user_a)))
    and not exists (select 1 from public.meet_checkins k where k.plan_id = pl.id and k.user_id = u.uid)
    and not exists (select 1 from public.notifications x where x.user_id = u.uid and x.kind = 'checkin'
                    and x.match_id = pl.match_id and x.about_date = pl.plan_date);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.queue_meet_checkins() from public, anon, authenticated;

-- Pilot numbers for the admin screen: totals only, no names.
create or replace function public.admin_pilot_stats(days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare since date := current_date - greatest(1, least(days, 365)); r jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  with crossings as (
    select distinct least(a.user_id, b.user_id) x, greatest(a.user_id, b.user_id) y, a.city_id, a.stop_date
    from public.stops a join public.stops b on b.city_id = a.city_id and b.stop_date = a.stop_date and b.user_id > a.user_id
    where a.stop_date between since and current_date and public.pair_visible(a.user_id, b.user_id)
  ), past_plans as (
    select pl.id from public.plans pl where pl.status = 'accepted' and pl.plan_date between since and current_date
  ), answers as (
    select k.plan_id, count(*) filter (where k.met) yes, count(*) n from public.meet_checkins k
    where k.plan_date between since and current_date and k.plan_id is not null group by k.plan_id
  )
  select jsonb_build_object(
    'days', current_date - since,
    'overlaps', (select count(*) from crossings),
    'accepted_plans', (select count(*) from past_plans),
    'plans_answered', (select count(*) from answers),
    'met_both_said_yes', (select count(*) from answers where yes = 2),
    'met_one_said_yes', (select count(*) from answers where yes = 1 and n = 1),
    'did_not_meet', (select count(*) from answers where yes = 0)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_pilot_stats(int) from public, anon;
grant execute on function public.admin_pilot_stats(int) to authenticated;

-- Daily at 17:07 UTC (9:07am Pacific, 12:07pm Eastern). Skipped where pg_cron isn't available (the test database).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.unschedule(jobid) from cron.job where jobname = 'offday-meet-checkins';
    perform cron.schedule('offday-meet-checkins', '7 17 * * *', 'select public.queue_meet_checkins()');
  end if;
end $$;
