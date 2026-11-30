-- Unmatch (end a match without blocking or reporting) and mute (keep the chat, silence its alerts).

create or replace function public.unmatch(target_match uuid)
returns void language plpgsql security definer set search_path = public as $$
declare m public.matches; other uuid;
begin
  select * into m from public.matches where id = target_match;
  if m.id is null or auth.uid() not in (m.user_a, m.user_b) then raise exception 'not available' using errcode = '42501'; end if;
  other := case when m.user_a = auth.uid() then m.user_b else m.user_a end;
  update public.matches set ended_at = now() where id = target_match and ended_at is null;
  delete from public.likes where (liker_id = auth.uid() and likee_id = other) or (liker_id = other and likee_id = auth.uid());
  -- neither person is shown the other in Discover again
  insert into public.passes (user_id, target_id) values (auth.uid(), other), (other, auth.uid()) on conflict do nothing;
  update public.notifications set read_at = now() where match_id = target_match and read_at is null;
end $$;

create table if not exists public.match_mutes (
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  match_id   uuid not null references public.matches (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, match_id)
);
alter table public.match_mutes enable row level security;
revoke all on public.match_mutes from anon, authenticated;
grant select, delete on public.match_mutes to authenticated;
grant insert (match_id) on public.match_mutes to authenticated;
drop policy if exists mutes_own on public.match_mutes;
create policy mutes_own on public.match_mutes for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.can_send_in(match_id));

-- New messages in a muted chat arrive already read (no unread dot, and no push or email later).
create or replace function public.on_message_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare m public.matches; other uuid; muted boolean;
begin
  select * into m from public.matches where id = new.match_id;
  other := case when m.user_a = new.sender_id then m.user_b else m.user_a end;
  muted := exists (select 1 from public.match_mutes mm where mm.user_id = other and mm.match_id = new.match_id);
  if not exists (select 1 from public.notifications
                 where user_id = other and match_id = new.match_id and kind = 'message' and read_at is null) then
    insert into public.notifications (user_id, kind, match_id, read_at)
    values (other, 'message', new.match_id, case when muted then now() end);
  end if;
  return new;
end; $$;

revoke all on function public.unmatch(uuid) from public, anon;
grant execute on function public.unmatch(uuid) to authenticated;
