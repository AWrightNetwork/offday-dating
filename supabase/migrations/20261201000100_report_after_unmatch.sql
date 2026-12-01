-- Report after unmatch (lesson from Bumble, 2020): when someone unmatches or blocks you, the chat
-- stays visible to you, read-only, for 30 days so you can still report them. Messages were never
-- deleted (messages_read only checks membership); what was missing was a way back to the chat.

alter table public.matches add column if not exists ended_by uuid references public.profiles (id) on delete set null;

create or replace function public.unmatch(target_match uuid)
returns void language plpgsql security definer set search_path = public as $$
declare m public.matches; other uuid;
begin
  select * into m from public.matches where id = target_match;
  if m.id is null or auth.uid() not in (m.user_a, m.user_b) then raise exception 'not available' using errcode = '42501'; end if;
  other := case when m.user_a = auth.uid() then m.user_b else m.user_a end;
  update public.matches set ended_at = now(), ended_by = auth.uid() where id = target_match and ended_at is null;
  delete from public.likes where (liker_id = auth.uid() and likee_id = other) or (liker_id = other and likee_id = auth.uid());
  insert into public.passes (user_id, target_id) values (auth.uid(), other), (other, auth.uid()) on conflict do nothing;
  update public.notifications set read_at = now() where match_id = target_match and read_at is null;
end $$;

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
    insert into public.reports (reporter_id, reported_id, reason, details) values (me, target, left(report_reason, 80), left(report_details, 2000));
  end if;
end; $$;

-- Chats the OTHER person ended in the last 30 days. Unmatch and block look the same here, so a block
-- isn't revealed. Only a first name: no photo, schedule or profile.
create or replace function public.ended_matches()
returns table (match_id uuid, other_id uuid, first_name text, ended_at timestamptz, reported boolean)
language sql stable security definer set search_path = public as $$
  select m.id, o.id, o.first_name, m.ended_at,
         exists (select 1 from public.reports r where r.reporter_id = auth.uid() and r.reported_id = o.id)
  from public.matches m
  join public.profiles o on o.id = case when m.user_a = auth.uid() then m.user_b else m.user_a end
  where auth.uid() in (m.user_a, m.user_b)
    and m.ended_at is not null and m.ended_at > now() - interval '30 days'
    and m.ended_by is not null and m.ended_by <> auth.uid()
    and not exists (select 1 from public.blocks b where b.blocker_id = auth.uid() and b.blocked_id = o.id)
  order by m.ended_at desc;
$$;
revoke all on function public.ended_matches() from public, anon;
grant execute on function public.ended_matches() to authenticated;
