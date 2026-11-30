-- "Plan our off day": a matched pair proposes and accepts a meetup on a date they share.
-- Only the two people in the match can see a plan. Plans are made through RPCs, never direct writes.

create table if not exists public.plans (
  id           uuid primary key default gen_random_uuid(),
  match_id     uuid not null references public.matches (id) on delete cascade,
  proposer_id  uuid not null references public.profiles (id) on delete cascade,
  plan_date    date not null,
  city_id      smallint not null references public.cities (id),
  slot         text not null check (slot in ('morning', 'afternoon', 'evening', 'late')),
  start_time   time,
  kind         text not null check (kind in ('coffee', 'food', 'drinks', 'walk', 'show', 'other')),
  place        text not null check (char_length(btrim(place)) between 2 and 120),
  note         text check (note is null or char_length(note) <= 300),
  status       text not null default 'proposed' check (status in ('proposed', 'accepted', 'declined', 'cancelled')),
  responded_at timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists plans_match_idx on public.plans (match_id, created_at);

alter table public.plans enable row level security;
revoke all on public.plans from anon, authenticated;
grant select on public.plans to authenticated;

drop policy if exists plans_members_read on public.plans;
create policy plans_members_read on public.plans for select to authenticated
  using (public.can_send_in(match_id));  -- caller is in the match, it is active and nobody blocked anyone

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('match', 'message', 'approved', 'verified', 'plan'));

-- Propose: caller must be in an active, unblocked match, and both must be in the same city that day.
create or replace function public.propose_plan(target_match uuid, on_date date, at_slot text, at_time time,
                                               what text, at_place text, plan_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare m public.matches; other uuid; c smallint; pid uuid;
begin
  select * into m from public.matches where id = target_match;
  if m.id is null or m.ended_at is not null or auth.uid() not in (m.user_a, m.user_b)
     or public.is_blocked_between(m.user_a, m.user_b) then
    raise exception 'not available' using errcode = '42501';
  end if;
  other := case when m.user_a = auth.uid() then m.user_b else m.user_a end;
  select s.city_id into c from public.shared_stops(auth.uid(), other) s where s.stop_date = on_date limit 1;
  if c is null then raise exception 'no shared city on that date' using errcode = '22023'; end if;
  if (select count(*) from public.plans p where p.match_id = target_match and p.status = 'proposed') >= 3 then
    raise exception 'too many open plans' using errcode = '22023';
  end if;
  insert into public.plans (match_id, proposer_id, plan_date, city_id, slot, start_time, kind, place, note)
  values (target_match, auth.uid(), on_date, c, at_slot, at_time, what, btrim(at_place), nullif(btrim(plan_note), ''))
  returning id into pid;
  insert into public.notifications (user_id, kind, match_id) values (other, 'plan', target_match);
  return pid;
end $$;

-- Respond: only the other person can accept or decline a proposed plan; either person can cancel.
create or replace function public.respond_plan(target_plan uuid, new_status text)
returns void language plpgsql security definer set search_path = public as $$
declare p public.plans; m public.matches; other uuid;
begin
  select * into p from public.plans where id = target_plan;
  select * into m from public.matches where id = p.match_id;
  if p.id is null or m.ended_at is not null or auth.uid() not in (m.user_a, m.user_b)
     or public.is_blocked_between(m.user_a, m.user_b) then
    raise exception 'not available' using errcode = '42501';
  end if;
  if new_status in ('accepted', 'declined') then
    if p.status <> 'proposed' or p.proposer_id = auth.uid() then raise exception 'not allowed' using errcode = '42501'; end if;
  elsif new_status = 'cancelled' then
    if p.status not in ('proposed', 'accepted') then raise exception 'not allowed' using errcode = '42501'; end if;
  else
    raise exception 'bad status' using errcode = '22023';
  end if;
  update public.plans set status = new_status, responded_at = now() where id = target_plan;
  other := case when m.user_a = auth.uid() then m.user_b else m.user_a end;
  insert into public.notifications (user_id, kind, match_id) values (other, 'plan', p.match_id);
end $$;

revoke all on function public.propose_plan(uuid, date, text, time, text, text, text), public.respond_plan(uuid, text) from public, anon;
grant execute on function public.propose_plan(uuid, date, text, time, text, text, text), public.respond_plan(uuid, text) to authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.plans; exception when duplicate_object then null; end;
  end if;
end $$;
