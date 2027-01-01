-- Like with a note (PRIVATE PROTOTYPE, 1 Jan 2027). Approved for private development only:
-- NOT for production until Aubrey has seen the UI/UX proposal and approves the database change.
--
-- A member can like someone's perfect off day with a short note. Ordinary likes are unchanged.
--   * The note is 2-140 characters, filtered like messages (slurs, threats) and like profiles
--     (no phone numbers, emails, payment handles or other apps: the classic scam opener).
--   * One note per person, and it can't be edited after sending (no repeated pressure).
--   * At most 10 notes a day, on top of the 200-likes-a-day limit.
--   * Optional: the note can name a day the two of them share a city ("Saturday in Denver").
--     Any other date is dropped, so it can't be used to learn someone's schedule.
--   * The recipient sees the note on the sender's card in Discover (my_notes), only while the two can
--     see each other (the one visibility rule: blocks, snooze, pauses, mode, access). Passing on the
--     sender hides it. Ordinary likes stay blind.
--   * When they match, each note becomes the first message in the chat, from its sender.
--   * The recipient gets one quiet notification, no name and no text on the lock screen, and only
--     one unread at a time however many notes arrive.

alter table public.likes add column if not exists note text
  check (note is null or char_length(btrim(note)) between 2 and 140);
alter table public.likes add column if not exists note_day date;
alter table public.likes add column if not exists note_at timestamptz;
create index if not exists likes_note_recent_idx on public.likes (liker_id, note_at desc) where note is not null;

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('match', 'message', 'approved', 'verified', 'plan', 'crossroad', 'urgent_report', 'checkin', 'admin_alert', 'note'));

create or replace function public.like_with_note(target uuid, note text, on_day date default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t text := btrim(coalesce(note, '')); d date := on_day; mid uuid;
begin
  perform public.require_app_access();
  if me is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if target is null or target = me or not public.can_discover(me, target) then raise exception 'not available'; end if;
  if char_length(t) < 2 or char_length(t) > 140 then
    raise exception 'note_invalid: Write a short note, up to 140 characters.' using errcode = 'P0001';
  end if;
  if public.blocked_term_in(t) is not null then
    raise exception 'content_blocked: That includes language that isn''t allowed on Off Day. Hate speech and threats can get an account removed.' using errcode = 'P0001';
  end if;
  if public.contact_info_in(t) then
    raise exception 'content_blocked: Keep phone numbers, emails, payment handles and other apps out of a note. Share them in chat once you match.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.likes l where l.liker_id = me and l.likee_id = target and l.note is not null) then
    raise exception 'note_already: You’ve already sent them a note.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.likes l where l.liker_id = me and l.note_at > now() - interval '1 day') >= 10 then
    raise exception 'rate_limited: You’ve sent a lot of notes today. You can still like people, or send more notes tomorrow.' using errcode = 'P0001';
  end if;
  -- Only a day they genuinely share a city, today or later; anything else is dropped.
  if d is not null and not exists (
    select 1 from public.stops a join public.stops b on b.stop_date = a.stop_date and b.city_id = a.city_id
    where a.user_id = me and b.user_id = target and a.stop_date = d and d >= current_date) then
    d := null;
  end if;

  insert into public.likes (liker_id, likee_id, note, note_day, note_at) values (me, target, t, d, now())
    on conflict (liker_id, likee_id) do update set note = excluded.note, note_day = excluded.note_day, note_at = excluded.note_at;
  mid := public.like_member(target);   -- the usual like: a match if it's mutual (the match trigger moves the note into the chat)
  if mid is null and not exists (select 1 from public.notifications n where n.user_id = target and n.kind = 'note' and n.read_at is null) then
    insert into public.notifications (user_id, kind) values (target, 'note');
  end if;
  return mid;
end; $$;
revoke all on function public.like_with_note(uuid, text, date) from public, anon;
grant execute on function public.like_with_note(uuid, text, date) to authenticated;

-- Notes waiting for me: the sender, their note, and the shared day with my city for it.
create or replace function public.my_notes()
returns table (liker_id uuid, note text, note_day date, note_city text, sent_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  perform public.require_app_access();
  if me is null then raise exception 'not signed in' using errcode = '42501'; end if;
  return query
    select l.liker_id, l.note, l.note_day,
           (select c.name from public.stops s join public.cities c on c.id = s.city_id
             where s.user_id = me and s.stop_date = l.note_day limit 1),
           l.note_at
    from public.likes l
    where l.likee_id = me and l.note is not null
      and public.can_discover(me, l.liker_id)
      and not exists (select 1 from public.passes p where p.user_id = me and p.target_id = l.liker_id)
      and not exists (select 1 from public.matches m where m.user_a = least(me, l.liker_id) and m.user_b = greatest(me, l.liker_id) and m.ended_at is null)
    order by l.note_at desc
    limit 50;
end; $$;
revoke all on function public.my_notes() from public, anon;
grant execute on function public.my_notes() to authenticated;

-- What a first message replied to ('off_day'), so the chat can say "Replying to your perfect off day". Only the match
-- trigger sets it: members can't write it (their insert grant is match_id and body only).
alter table public.messages add column if not exists context text check (context is null or context in ('off_day'));

-- On a match, each side's note opens the chat, in the order sent. The match notification covers it,
-- so the "new message" notifications these create are removed.
create or replace function public.on_match_notes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and not (old.ended_at is not null and new.ended_at is null) then return new; end if;
  insert into public.messages (match_id, sender_id, body, context)
    select new.id, l.liker_id, l.note, 'off_day' from public.likes l
    where l.note is not null
      and ((l.liker_id = new.user_a and l.likee_id = new.user_b) or (l.liker_id = new.user_b and l.likee_id = new.user_a))
    order by l.note_at;
  delete from public.notifications where match_id = new.id and kind = 'message' and read_at is null;
  return new;
end; $$;
revoke all on function public.on_match_notes() from public, anon, authenticated;
drop trigger if exists matches_notes on public.matches;
create trigger matches_notes after insert or update of ended_at on public.matches
  for each row execute function public.on_match_notes();

-- A report keeps the note (1 Jan 2027). Reporting always goes through block_member, and a block deletes the likes
-- between the two members, note included. Without this, the words a member reported were gone before an admin
-- could read them. The reported member's note to the reporter is added to the report's details, marked as added
-- by Off Day, after the reporter's own words. Only block_member's inside changes (the access gate's wrapper
-- stays as it is); the file refuses to run if the gate isn't there.
do $$ begin
  if to_regprocedure('public.block_member__core(uuid, text, text)') is null then
    raise exception 'like_with_note: block_member__core is missing (the access gate, 20261210000300, must be applied first)';
  end if;
end $$;

create or replace function public.block_member__core(target uuid, report_reason text default null, report_details text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); their_note text; said text;
begin
  if me is null then raise exception 'not signed in'; end if;
  if target = me then raise exception 'cannot block yourself'; end if;
  if report_reason is not null then
    select l.note into their_note from public.likes l where l.liker_id = target and l.likee_id = me and l.note is not null;
  end if;
  insert into public.blocks (blocker_id, blocked_id) values (me, target) on conflict do nothing;
  delete from public.likes where (liker_id = me and likee_id = target) or (liker_id = target and likee_id = me);
  update public.matches set ended_at = now(), ended_by = me
    where user_a = least(me, target) and user_b = greatest(me, target) and ended_at is null;
  if report_reason is not null then
    said := nullif(btrim(coalesce(report_details, '')), '');
    if their_note is not null then
      said := left(coalesce(left(said, 1800) || E'\n\n', '') || 'Their note to you (added by Off Day): “' || their_note || '”', 2000);
    end if;
    begin
      insert into public.reports (reporter_id, reported_id, reason, details) values (me, target, left(report_reason, 80), left(said, 2000));
    exception when raise_exception then
      if sqlerrm not like 'rate_limited:%' then raise; end if;
    end;
  end if;
end; $$;
revoke all on function public.block_member__core(uuid, text, text) from public, anon, authenticated;
