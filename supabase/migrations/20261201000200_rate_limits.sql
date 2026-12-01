-- Rate limits. Scam rings and bots work by volume, so cap the actions that reach other people.
-- Enforced in the database (triggers), so no app version or direct API call can skip them.
--   likes:    200 a day
--   messages: 20 a minute and 500 a day
--   reports:  10 a day (stops report-bombing; a real emergency is 911, said in the app)
-- Sign-in emails are limited separately by Supabase Auth.

create index if not exists messages_sender_recent_idx on public.messages (sender_id, created_at desc);
create index if not exists likes_liker_recent_idx on public.likes (liker_id, created_at desc);
create index if not exists reports_reporter_recent_idx on public.reports (reporter_id, created_at desc);

create or replace function public.enforce_rate_limits() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'likes' then
    if (select count(*) from public.likes where liker_id = new.liker_id and created_at > now() - interval '1 day') >= 200 then
      raise exception 'rate_limited: You''ve liked a lot of people today. Try again tomorrow.' using errcode = 'P0001';
    end if;
  elsif tg_table_name = 'messages' then
    if (select count(*) from public.messages where sender_id = new.sender_id and created_at > now() - interval '1 minute') >= 20 then
      raise exception 'rate_limited: You''re sending messages very fast. Wait a minute and try again.' using errcode = 'P0001';
    end if;
    if (select count(*) from public.messages where sender_id = new.sender_id and created_at > now() - interval '1 day') >= 500 then
      raise exception 'rate_limited: You''ve hit today''s message limit. Try again tomorrow.' using errcode = 'P0001';
    end if;
  elsif tg_table_name = 'reports' then
    if (select count(*) from public.reports where reporter_id = new.reporter_id and created_at > now() - interval '1 day') >= 10 then
      raise exception 'rate_limited: You''ve sent a lot of reports today. Email hello@offdaydating.com, or call 911 in an emergency.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end; $$;
revoke all on function public.enforce_rate_limits() from public, anon, authenticated;

drop trigger if exists likes_rate on public.likes;
create trigger likes_rate before insert on public.likes for each row execute function public.enforce_rate_limits();
drop trigger if exists messages_rate on public.messages;
create trigger messages_rate before insert on public.messages for each row execute function public.enforce_rate_limits();
drop trigger if exists reports_rate on public.reports;
create trigger reports_rate before insert on public.reports for each row execute function public.enforce_rate_limits();

-- Blocking must always work. Over the report limit, the block still goes through; only the extra report is dropped.
create or replace function public.block_member(target uuid, report_reason text default null, report_details text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not signed in'; end if;
  if target = me then raise exception 'cannot block yourself'; end if;
  insert into public.blocks (blocker_id, blocked_id) values (me, target) on conflict do nothing;
  delete from public.likes where (liker_id = me and likee_id = target) or (liker_id = target and likee_id = me);
  update public.matches set ended_at = now(), ended_by = me
    where user_a = least(me, target) and user_b = greatest(me, target) and ended_at is null;
  if report_reason is not null then
    begin
      insert into public.reports (reporter_id, reported_id, reason, details) values (me, target, left(report_reason, 80), left(report_details, 2000));
    exception when raise_exception then
      if sqlerrm not like 'rate_limited:%' then raise; end if;
    end;
  end if;
end; $$;
