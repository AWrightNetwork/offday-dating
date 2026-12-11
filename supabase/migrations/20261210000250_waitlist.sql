-- Private waitlist, separate from member accounts (9 Dec 2026).
-- Joining the waitlist never creates an account, a profile or any access.
-- Holds only an email address, where it came from and when. Nobody but the server can read it.
create table if not exists public.waitlist (
  email text primary key check (email = lower(btrim(email)) and email like '%_@_%'),
  source text not null,
  signed_up_at timestamptz,
  added_at timestamptz not null default now(),
  note text
);
alter table public.waitlist enable row level security;
revoke all on public.waitlist from public, anon, authenticated;
comment on table public.waitlist is 'Private waitlist (emails only). Not member accounts. No access granted by being here.';
