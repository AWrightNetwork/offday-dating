-- People you've blocked, so you can unblock someone. First name and date only.
-- Unblocking doesn't restore a match or a like: the other person just becomes visible again.
create or replace function public.my_blocks()
returns table (blocked_id uuid, first_name text, blocked_at timestamptz)
language sql stable security definer set search_path = public as $$
  select b.blocked_id, p.first_name, b.created_at
  from public.blocks b join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by b.created_at desc;
$$;
revoke all on function public.my_blocks() from public, anon;
grant execute on function public.my_blocks() to authenticated;
