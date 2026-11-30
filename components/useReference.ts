'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export type City = { id: number; name: string; region: string | null; country: string };
export type RoleCategory = { id: number; name: string; industry: string };

let regionNames: Intl.DisplayNames | null = null;
function countryName(code: string) {
  try { regionNames ??= new Intl.DisplayNames(['en'], { type: 'region' }); return regionNames.of(code) ?? code; }
  catch { return code; }
}
/** "Austin, TX", "Toronto, ON", "Paris, France". */
export const cityLabel = (c: { name: string; region: string | null; country: string }) =>
  `${c.name}, ${c.region && ['US', 'CA', 'AU'].includes(c.country) ? c.region : countryName(c.country)}`;

// Cities the schedule reader matches on the device: the featured list plus every large metro.
// Anything else is found by the server (guess_cities) or by searching.
let cache: City[] | null = null;
async function loadCities(): Promise<City[]> {
  if (cache) return cache;
  const sb = createClient();
  const out: City[] = [];
  for (let from = 0; from < 6000; from += 1000) {
    const { data } = await sb.from('cities').select('id, name, region, country')
      .is('metro_id', null).or('featured.eq.true,population.gte.400000')
      .order('id').range(from, from + 999);
    out.push(...((data ?? []) as City[]));
    if (!data || data.length < 1000) break;
  }
  return (cache = out);
}

export function useReference(withCities = false) {
  const [cities, setCities] = useState<City[]>(cache ?? []);
  const [roles, setRoles] = useState<RoleCategory[]>([]);
  useEffect(() => {
    if (withCities) loadCities().then(setCities);
    createClient().from('role_categories').select('id, name, industry').order('sort').then(({ data }) => setRoles(data ?? []));
  }, [withCities]);
  return { cities, roles };
}
