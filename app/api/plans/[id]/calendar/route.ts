import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { planIcs } from '@/lib/calendar';
import type { Plan } from '@/lib/plans';

// Add to calendar on iPhone, iPad and Mac: a real calendar file that Safari opens in Calendar.
// Uses the member's own session, so the database only returns plans they are part of.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse('Not found', { status: 404 });
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return new NextResponse('Sign in to add this plan', { status: 401 });
  const { data: plan } = await sb.from('plans').select('*, city:cities(name, region, country, timezone)').eq('id', id).maybeSingle();
  if (!plan || plan.status !== 'accepted') return new NextResponse('Not found', { status: 404 });
  const { data: m } = await sb.from('matches').select('user_a, user_b').eq('id', plan.match_id).maybeSingle();
  const other = m ? (m.user_a === user.id ? m.user_b : m.user_a) : null;
  const { data: card } = other ? await sb.rpc('get_profile_card', { target: other }) : { data: null };
  const name = ((card ?? []) as { first_name?: string }[])[0]?.first_name ?? 'your match';
  return new NextResponse(planIcs(plan as unknown as Plan, name), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `inline; filename="off-day-plan-${plan.plan_date}.ics"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
