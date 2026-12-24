-- Reference data: canonical cities (so "NYC" and "New York" are the same stop) and role categories.
insert into public.cities (name, region, country, timezone) values
  ('Atlanta', 'GA', 'US', 'America/New_York'),
  ('Austin', 'TX', 'US', 'America/Chicago'),
  ('Baltimore', 'MD', 'US', 'America/New_York'),
  ('Boston', 'MA', 'US', 'America/New_York'),
  ('Charlotte', 'NC', 'US', 'America/New_York'),
  ('Chicago', 'IL', 'US', 'America/Chicago'),
  ('Cincinnati', 'OH', 'US', 'America/New_York'),
  ('Cleveland', 'OH', 'US', 'America/New_York'),
  ('Columbus', 'OH', 'US', 'America/New_York'),
  ('Dallas', 'TX', 'US', 'America/Chicago'),
  ('Denver', 'CO', 'US', 'America/Denver'),
  ('Detroit', 'MI', 'US', 'America/Detroit'),
  ('Houston', 'TX', 'US', 'America/Chicago'),
  ('Indianapolis', 'IN', 'US', 'America/Indiana/Indianapolis'),
  ('Kansas City', 'MO', 'US', 'America/Chicago'),
  ('Las Vegas', 'NV', 'US', 'America/Los_Angeles'),
  ('Los Angeles', 'CA', 'US', 'America/Los_Angeles'),
  ('Louisville', 'KY', 'US', 'America/Kentucky/Louisville'),
  ('Miami', 'FL', 'US', 'America/New_York'),
  ('Milwaukee', 'WI', 'US', 'America/Chicago'),
  ('Minneapolis', 'MN', 'US', 'America/Chicago'),
  ('Nashville', 'TN', 'US', 'America/Chicago'),
  ('New Orleans', 'LA', 'US', 'America/Chicago'),
  ('New York', 'NY', 'US', 'America/New_York'),
  ('Oklahoma City', 'OK', 'US', 'America/Chicago'),
  ('Omaha', 'NE', 'US', 'America/Chicago'),
  ('Orlando', 'FL', 'US', 'America/New_York'),
  ('Philadelphia', 'PA', 'US', 'America/New_York'),
  ('Phoenix', 'AZ', 'US', 'America/Phoenix'),
  ('Pittsburgh', 'PA', 'US', 'America/New_York'),
  ('Portland', 'OR', 'US', 'America/Los_Angeles'),
  ('Raleigh', 'NC', 'US', 'America/New_York'),
  ('Sacramento', 'CA', 'US', 'America/Los_Angeles'),
  ('Salt Lake City', 'UT', 'US', 'America/Denver'),
  ('San Antonio', 'TX', 'US', 'America/Chicago'),
  ('San Diego', 'CA', 'US', 'America/Los_Angeles'),
  ('San Francisco', 'CA', 'US', 'America/Los_Angeles'),
  ('Seattle', 'WA', 'US', 'America/Los_Angeles'),
  ('St. Louis', 'MO', 'US', 'America/Chicago'),
  ('Tampa', 'FL', 'US', 'America/New_York'),
  ('Tulsa', 'OK', 'US', 'America/Chicago'),
  ('Washington', 'DC', 'US', 'America/New_York'),
  ('Toronto', 'ON', 'CA', 'America/Toronto'),
  ('Vancouver', 'BC', 'CA', 'America/Vancouver'),
  ('Montreal', 'QC', 'CA', 'America/Toronto'),
  ('Mexico City', null, 'MX', 'America/Mexico_City'),
  ('London', null, 'GB', 'Europe/London'),
  ('Manchester', null, 'GB', 'Europe/London'),
  ('Dublin', null, 'IE', 'Europe/Dublin'),
  ('Amsterdam', null, 'NL', 'Europe/Amsterdam'),
  ('Paris', null, 'FR', 'Europe/Paris'),
  ('Berlin', null, 'DE', 'Europe/Berlin'),
  ('Sydney', 'NSW', 'AU', 'Australia/Sydney'),
  ('Melbourne', 'VIC', 'AU', 'Australia/Melbourne'),
  ('Tokyo', null, 'JP', 'Asia/Tokyo')
on conflict do nothing;

insert into public.role_categories (name, sort) values
  ('Tour management', 10), ('Production', 20), ('Audio', 30), ('Lighting', 40), ('Video', 50),
  ('Backline', 60), ('Rigging and staging', 70), ('Wardrobe, hair and makeup', 80), ('Merch', 90),
  ('Security', 100), ('Transport (bus and truck)', 110), ('Catering', 120), ('Artist or band', 130),
  ('Festival crew', 140), ('Other traveling career', 200)
on conflict do nothing;

-- The test backend (supabase start / db reset) runs every migration first and this seed last, so the role renames
-- above in the migrations (20261130000300, 20261201000600) found nothing and the test database showed
-- "Festival crew" and "Other traveling career" under Touring. Production got these rows before the migrations ran.
-- Replay the same renames here so the test database matches production. Only runs once the industry column exists
-- (i.e. not in the PGlite replay of production's order, where the migrations do it); safe to run twice.
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'role_categories' and column_name = 'industry') then
    update public.role_categories set name = 'Festival production', industry = 'Festivals and live events', sort = 310
      where name = 'Festival crew' and not exists (select 1 from public.role_categories where name = 'Festival production');
    delete from public.role_categories r where r.name = 'Festival crew'
      and not exists (select 1 from public.profiles p where p.role_category_id = r.id);
    update public.role_categories set name = 'Other work travel', industry = 'Other travel for work', sort = 900
      where name = 'Other traveling career' and not exists (select 1 from public.role_categories where name = 'Other work travel');
    delete from public.role_categories r where r.name = 'Other traveling career'
      and not exists (select 1 from public.profiles p where p.role_category_id = r.id);
  end if;
  -- Same trap for cities: 20261130000500 marks the hand-added cities featured and fills ascii_name, but on the
  -- test backend this seed's cities arrive after it, so they stayed unfeatured with no ascii_name (the schedule
  -- reader and guess_cities skipped Denver, Chicago and the rest). Hand-added cities are the ones with no geonameid.
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'cities' and column_name = 'featured') then
    update public.cities set featured = true, ascii_name = coalesce(ascii_name, name)
      where geonameid is null and (not featured or ascii_name is null);
  end if;
end $$;
