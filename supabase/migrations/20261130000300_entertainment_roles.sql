-- Broaden Off Day from touring crew to people in entertainment (and others who travel for work).
-- Existing categories are kept (profiles reference them) and grouped by industry.

alter table public.role_categories add column if not exists industry text not null default 'Touring and live music';

update public.role_categories set industry = 'Touring and live music', sort = sort
  where name in ('Tour management','Production','Audio','Lighting','Video','Backline','Rigging and staging',
                 'Wardrobe, hair and makeup','Merch','Security','Transport (bus and truck)','Catering','Artist or band');
update public.role_categories set industry = 'Festivals and live events', sort = 310 where name = 'Festival crew';
update public.role_categories set name = 'Other work travel', industry = 'Other travel for work', sort = 900
  where name = 'Other traveling career';

insert into public.role_categories (name, industry, sort) values
  ('Film and TV crew',                  'Film and TV', 200),
  ('Film and TV cast',                  'Film and TV', 210),
  ('Film and TV production office',     'Film and TV', 220),
  ('Event production and staging',      'Festivals and live events', 300),
  ('Corporate and brand events',        'Festivals and live events', 320),
  ('Sports team staff',                 'Sports', 400),
  ('Sports broadcast and production',   'Sports', 410),
  ('Theater and Broadway tours',        'Theater and touring shows', 500),
  ('Cruise and resort entertainment',   'Theater and touring shows', 510),
  ('Artist team (management, PR, label)','Artist and talent teams', 600),
  ('Aviation and charter crew',         'Other travel for work', 800)
on conflict (name) do nothing;

-- Make the sort match the grouping: touring roles first, then the new industries.
update public.role_categories set sort = least(sort, 199) where industry = 'Touring and live music';

-- Terms and safety-notice acceptance, recorded when a profile is created.
alter table public.profiles
  add column if not exists terms_version     text,
  add column if not exists terms_accepted_at timestamptz;

create or replace function public.stamp_terms_acceptance() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.terms_version is null or btrim(new.terms_version) = '' then
    raise exception 'terms_required' using errcode = 'check_violation';
  end if;
  new.terms_accepted_at := now();   -- server time, never the client's
  return new;
end $$;

drop trigger if exists profiles_terms on public.profiles;
create trigger profiles_terms before insert on public.profiles
  for each row execute function public.stamp_terms_acceptance();

grant insert (terms_version) on public.profiles to authenticated;
