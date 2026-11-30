-- Server-side loader for the world city list (data/world-cities.json), run in batches by an admin
-- through /api/admin/import-cities with the service role. Idempotent: rows are keyed by geonameid.

create or replace function public.import_cities(batch jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into public.cities (geonameid, name, ascii_name, region, country, timezone, population, lat, lon)
  select (r->>0)::int, r->>1, coalesce(nullif(r->>8, ''), r->>1),
         nullif(r->>2, ''), r->>3, r->>4, (r->>5)::int, (r->>6)::float8, (r->>7)::float8
  from jsonb_array_elements(batch) r
  where (r->>4) in (select name from pg_timezone_names)
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Rows: [geonameid, name, region, country, timezone, population, lat, lon, ascii_name, metro].
-- Metro links: [geonameid, metro] where metro is another geonameid or "Name|Region|Country" of a featured city.
create or replace function public.link_city_metros(batch jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.cities c set metro_id = m.id
  from jsonb_array_elements(batch) r
  join public.cities m on (
       m.geonameid = case when jsonb_typeof(r->1) = 'number' then (r->>1)::int end
    or (jsonb_typeof(r->1) = 'string' and m.featured
        and m.name = split_part(r->>1, '|', 1)
        and coalesce(m.region, '') = split_part(r->>1, '|', 2)
        and m.country = split_part(r->>1, '|', 3)))
  where c.geonameid = (r->>0)::int and m.id <> c.id and c.metro_id is distinct from m.id;
  get diagnostics n = row_count;
  return n;
end $$;

-- Coordinates and population for the featured (hand-added) cities: [name, region, country, geonameid, pop, lat, lon].
create or replace function public.set_featured_city_geo(batch jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.cities c set geonameid = (r->>3)::int, population = (r->>4)::int,
         lat = (r->>5)::float8, lon = (r->>6)::float8
  from jsonb_array_elements(batch) r
  where c.featured and c.name = r->>0 and coalesce(c.region, '') = coalesce(r->>1, '') and c.country = r->>2
    and c.geonameid is null
    and not exists (select 1 from public.cities x where x.geonameid = (r->>3)::int);
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.import_cities(jsonb), public.link_city_metros(jsonb), public.set_featured_city_geo(jsonb)
  from public, anon, authenticated;
grant execute on function public.import_cities(jsonb), public.link_city_metros(jsonb), public.set_featured_city_geo(jsonb)
  to service_role;
