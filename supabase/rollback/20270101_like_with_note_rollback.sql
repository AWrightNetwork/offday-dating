-- Rollback for 20270101000100_like_with_note.sql (private prototype).
-- Notes already moved into chats stay as ordinary messages; unsent notes are removed with the columns.
drop trigger if exists matches_notes on public.matches;
drop function if exists public.on_match_notes();
drop function if exists public.my_notes();
drop function if exists public.like_with_note(uuid, text, date);
delete from public.notifications where kind = 'note';
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('match', 'message', 'approved', 'verified', 'plan', 'crossroad', 'urgent_report', 'checkin', 'admin_alert'));
drop index if exists public.likes_note_recent_idx;
alter table public.likes drop column if exists note_at;
alter table public.likes drop column if exists note_day;
alter table public.likes drop column if exists note;
