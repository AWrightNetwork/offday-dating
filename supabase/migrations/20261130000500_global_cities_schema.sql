-- Global cities: search any city in the world; suburbs count as their metro for matching.

alter table public.cities
  add column if not exists geonameid  integer unique,
  add column if not exists ascii_name text,
  add column if not exists population integer not null default 0,
  add column if not exists lat        double precision,
  add column if not exists lon        double precision,
  add column if not exists metro_id   smallint references public.cities (id),
  add column if not exists featured   boolean not null default false;

-- The cities added by hand so far are the featured, always-loaded ones.
update public.cities set featured = true, ascii_name = coalesce(ascii_name, name);

create index if not exists cities_ascii_prefix on public.cities (lower(ascii_name) text_pattern_ops);
create index if not exists cities_pop on public.cities (population desc);

-- A stop is always saved under its metro, so Inglewood and Los Angeles members cross paths.
create or replace function public.stop_city_to_metro() returns trigger
language plpgsql set search_path = '' as $$
declare m smallint;
begin
  select c.metro_id into m from public.cities c where c.id = new.city_id;
  if m is not null then new.city_id := m; end if;
  return new;
end $$;

drop trigger if exists stops_metro on public.stops;
create trigger stops_metro before insert or update of city_id on public.stops
  for each row execute function public.stop_city_to_metro();

-- Type-ahead search: prefix matches first, then larger cities. Returns the metro a city counts as.
create or replace function public.search_cities(q text, max_results integer default 12)
returns table (id smallint, name text, region text, country text, metro_name text, population integer)
language sql stable security invoker set search_path = '' as $$
  with t as (select lower(btrim(q)) as s)
  select c.id, c.name, c.region, c.country, m.name, c.population
  from public.cities c
  left join public.cities m on m.id = c.metro_id
  cross join t
  where length(t.s) >= 2
    and (lower(c.ascii_name) like t.s || '%' or lower(c.name) like t.s || '%'
         or (length(t.s) >= 4 and lower(c.ascii_name) like '% ' || t.s || '%'))
  order by (lower(c.ascii_name) = t.s or lower(c.name) = t.s) desc,
           c.featured desc, c.population desc
  limit least(greatest(coalesce(max_results, 12), 1), 25)
$$;

-- Best guess for place text the app couldn't place ("Echo Ridge Festival Kapolei").
-- Picks the longest whole-word city name found in the text, then the largest city.
create or replace function public.guess_cities(places text[])
returns table (place text, id smallint)
language sql stable security invoker set search_path = '' as $$
  select p.place, g.id
  from unnest(places[1:40]) as p(place)
  cross join lateral (
    select c.id from public.cities c
    where length(c.ascii_name) >= 4
      and position(lower(c.ascii_name) in lower(p.place)) > 0
      and lower(p.place) ~ ('(^|[^a-z])' || regexp_replace(lower(c.ascii_name), '([.*+?^${}()|\[\]\\])', '\\\1', 'g') || '([^a-z]|$)')
    order by length(c.ascii_name) desc, c.featured desc, c.population desc
    limit 1
  ) g
$$;

revoke all on function public.search_cities(text, integer), public.guess_cities(text[]) from public, anon;
grant execute on function public.search_cities(text, integer), public.guess_cities(text[]) to authenticated;
revoke all on function public.stop_city_to_metro() from public, anon, authenticated;
