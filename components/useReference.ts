'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export type City = { id: number; name: string; region: string | null; country: string };
export type RoleCategory = { id: number; name: string; industry: string };
export const cityLabel = (c: City) => [c.name, c.region || c.country].filter(Boolean).join(', ');

export function useReference() {
  const [cities, setCities] = useState<City[]>([]);
  const [roles, setRoles] = useState<RoleCategory[]>([]);
  useEffect(() => {
    const sb = createClient();
    sb.from('cities').select('id, name, region, country').order('name').then(({ data }) => setCities(data ?? []));
    sb.from('role_categories').select('id, name, industry').order('sort').then(({ data }) => setRoles(data ?? []));
  }, []);
  return { cities, roles };
}
