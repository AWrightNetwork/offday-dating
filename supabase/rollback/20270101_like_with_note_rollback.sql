-- Rollback for 20270101000100_like_with_note.sql (private prototype).
-- Notes already moved into chats stay as ordinary messages; unsent notes are removed with the columns.
-- block_member's inside goes back to its body before the prototype (20261201000200_rate_limits, renamed by the gate).
-- Reports already made keep the note in their details.
create or replace function public.block_member__core(target uuid, report_reason text default null, report_details text default null)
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
revoke all on function public.block_member__core(uuid, text, text) from public, anon, authenticated;
drop trigger if exists matches_notes on public.matches;
drop function if exists public.on_match_notes();
drop function if exists public.my_notes();
drop function if exists public.like_with_note(uuid, text, date);
delete from public.notifications where kind = 'note';
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('match', 'message', 'approved', 'verified', 'plan', 'crossroad', 'urgent_report', 'checkin', 'admin_alert'));
alter table public.messages drop column if exists context;
drop index if exists public.likes_note_recent_idx;
alter table public.likes drop column if exists note_at;
alter table public.likes drop column if exists note_day;
alter table public.likes drop column if exists note;
