import { NextResponse } from 'next/server';
import { FAILURE_REASONS, recordSigninFailure, type FailureReason } from '@/lib/signinFailure';

// The sign-in page reports a wrong code here. Only known reasons are accepted; nothing is returned.
export async function POST(req: Request) {
  const body = await req.json().catch(() => null) as { email?: unknown; reason?: unknown } | null;
  const reason = typeof body?.reason === 'string' && (FAILURE_REASONS as readonly string[]).includes(body.reason)
    ? (body.reason as FailureReason) : null;
  if (!reason) return NextResponse.json({ ok: false }, { status: 400 });
  await recordSigninFailure(reason, typeof body?.email === 'string' ? body.email : null);
  return NextResponse.json({ ok: true });
}
