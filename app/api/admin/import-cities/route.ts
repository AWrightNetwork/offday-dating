import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { crossSite } from '@/lib/sameOrigin';
import data from '@/data/world-cities.json';

export const maxDuration = 300;
type Row = [number, string, string | null, string, string, number, number, number, string, number | string | null];

// Admin-only, idempotent: loads the world city list (GeoNames, CC BY 4.0) and links suburbs to metros.
export async function POST(req: Request) {
  // Cookie sign-in only, and it writes with the service key: refuse a request started from another site.
  if (crossSite(req.headers, req.url)) return NextResponse.json({ error: 'wrong origin' }, { status: 403 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'not signed in' }, { status: 401 });
  const { data: isAdmin } = await supabase.rpc('is_admin');
  if (!isAdmin) return NextResponse.json({ error: 'admins only' }, { status: 403 });

  const admin = createAdminClient();
  const rows = (data as unknown as { cities: Row[] }).cities;
  const curated = (data as unknown as { curated: unknown[] }).curated;
  const step = 2000;
  let inserted = 0, linked = 0;

  const geo = await admin.rpc('set_featured_city_geo', { batch: curated });
  if (geo.error) return NextResponse.json({ error: 'featured: ' + geo.error.message }, { status: 500 });
  for (let i = 0; i < rows.length; i += step) {
    const r = await admin.rpc('import_cities', { batch: rows.slice(i, i + step) });
    if (r.error) return NextResponse.json({ error: `import at ${i}: ${r.error.message}`, inserted }, { status: 500 });
    inserted += r.data as number;
  }
  const pairs = rows.filter((r) => r[9] !== null).map((r) => [r[0], r[9]]);
  for (let i = 0; i < pairs.length; i += step) {
    const r = await admin.rpc('link_city_metros', { batch: pairs.slice(i, i + step) });
    if (r.error) return NextResponse.json({ error: `metros at ${i}: ${r.error.message}`, inserted, linked }, { status: 500 });
    linked += r.data as number;
  }
  const { count } = await admin.from('cities').select('*', { count: 'exact', head: true });
  return NextResponse.json({ ok: true, featured_updated: geo.data, inserted, linked, total_cities: count });
}
