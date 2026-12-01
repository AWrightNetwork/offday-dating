-- Content filter (Apple App Store rule 1.2: apps with user content must filter objectionable material).
-- Enforced in the database so every path is covered: messages, profile text and off-day plans.
--   1. Hate slurs and threats are refused everywhere.
--   2. Profiles can't carry phone numbers, emails, payment handles or Telegram/WhatsApp-style
--      contact moves: the classic bot and scam profile. People share those in chat once they match.
-- The term list lives in a table (server-only) so it can grow without a code release.
-- Softer things (insults, crude requests) get an "Are you sure?" nudge in the app instead of a block,
-- and incoming scam signals get a warning there; see lib/safetyText.ts.

create table if not exists public.blocked_terms (
  term     text primary key check (term = lower(term)),
  kind     text not null check (kind in ('slur', 'threat')),
  added_at timestamptz not null default now()
);
alter table public.blocked_terms enable row level security;
revoke all on public.blocked_terms from public, anon, authenticated;

insert into public.blocked_terms (term, kind) values
  ('nigger', 'slur'), ('niggers', 'slur'), ('nigga', 'slur'), ('niggas', 'slur'), ('faggot', 'slur'), ('faggots', 'slur'), ('fag', 'slur'), ('fags', 'slur'),
  ('retard', 'slur'), ('retards', 'slur'), ('retarded', 'slur'), ('tranny', 'slur'), ('trannies', 'slur'), ('chink', 'slur'), ('chinks', 'slur'), ('spic', 'slur'), ('spics', 'slur'),
  ('kike', 'slur'), ('kikes', 'slur'), ('wetback', 'slur'), ('wetbacks', 'slur'), ('gook', 'slur'), ('gooks', 'slur'), ('raghead', 'slur'),
  ('towelhead', 'slur'), ('beaner', 'slur'), ('beaners', 'slur'), ('sandnigger', 'slur'),
  ('kill yourself', 'threat'), ('kys', 'threat'), ('i will kill you', 'threat'), ('i''ll kill you', 'threat'), ('ill kill you', 'threat'),
  ('im going to kill you', 'threat'), ('i''m going to kill you', 'threat'), ('i will rape you', 'threat'), ('rape you', 'threat'),
  ('i know where you live', 'threat'), ('i will find you', 'threat')
on conflict do nothing;

-- Lowercase, undo common letter swaps (n1gg3r, f@g), and join letters split by dots or stars (f.a.g).
create or replace function public.normalize_text(t text) returns text
language sql immutable set search_path = public as $$
  select regexp_replace(
           regexp_replace(translate(lower(coalesce(t, '')), '0134578@$!|’', 'oieastbasil'''), '([a-z])[\.\*_\-]+(?=[a-z])', '\1', 'g'),
           '\s+', ' ', 'g');
$$;

create or replace function public.blocked_term_in(t text) returns text
language sql stable security definer set search_path = public as $$
  select b.term from public.blocked_terms b
  where public.normalize_text(t) ~ ('(^|[^a-z])' || regexp_replace(b.term, '([^a-z ])', '\\\1', 'g') || '($|[^a-z])')
  limit 1;
$$;

create or replace function public.contact_info_in(t text) returns boolean
language sql immutable set search_path = public as $$
  select regexp_replace(coalesce(t, ''), '[\s().-]', '', 'g') ~ '\d{10,13}'                -- phone numbers (10+ digits, any spacing)
      or coalesce(t, '') ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'                       -- emails
      or coalesce(t, '') ~* '(cash ?app|\$[a-z][a-z0-9_]{2,}|venmo|zelle|paypal\.me)'     -- payment handles
      or coalesce(t, '') ~* '(telegram|whats ?app|wechat|kik me|snap ?chat|onlyfans)';    -- off-app moves
$$;

create or replace function public.enforce_content_rules() returns trigger
language plpgsql security definer set search_path = public as $$
declare txt text; profile_text text;
begin
  if tg_table_name = 'messages' then
    txt := new.body;
  elsif tg_table_name = 'plans' then
    txt := concat_ws(' ', new.place, new.note);
  elsif tg_table_name = 'profiles' then
    profile_text := concat_ws(' ', new.first_name, new.role_title, new.bio, new.tour_name, new.company);
    txt := profile_text;
    if public.contact_info_in(concat_ws(' ', new.bio, new.role_title, new.tour_name, new.company, new.first_name)) then
      raise exception 'content_blocked: Keep phone numbers, emails, payment handles and other apps out of your profile. Share them in chat once you match.' using errcode = 'P0001';
    end if;
  end if;
  if public.blocked_term_in(txt) is not null then
    raise exception 'content_blocked: That includes language that isn''t allowed on Off Day. Hate speech and threats can get an account removed.' using errcode = 'P0001';
  end if;
  return new;
end; $$;

revoke all on function public.normalize_text(text) from public, anon, authenticated;
revoke all on function public.blocked_term_in(text) from public, anon, authenticated;
revoke all on function public.contact_info_in(text) from public, anon, authenticated;
revoke all on function public.enforce_content_rules() from public, anon, authenticated;

drop trigger if exists messages_content on public.messages;
create trigger messages_content before insert on public.messages for each row execute function public.enforce_content_rules();
drop trigger if exists plans_content on public.plans;
create trigger plans_content before insert or update of place, note on public.plans for each row execute function public.enforce_content_rules();
drop trigger if exists profiles_content on public.profiles;
create trigger profiles_content before insert or update of first_name, role_title, bio, tour_name, company on public.profiles
  for each row execute function public.enforce_content_rules();
