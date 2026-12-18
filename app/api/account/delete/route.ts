import { NextResponse } from 'next/server';
import { createClient as createTokenClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { bearerToken } from '@/lib/bearer';

// Deletes the signed-in member: photo files first, then the auth user.
// Every table row cascades from auth.users, so profile, routing, likes, matches and messages go with it.
// The website signs in with its cookie; the app sends its access token as a Bearer header.
async function caller(req: Request) {
  const bearer = bearerToken(req.headers.get('authorization'));
  if (bearer) {
    const sb = createTokenClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
    return (await sb.auth.getUser(bearer)).data.user;
  }
  return (await (await createClient()).auth.getUser()).data.user;
}

export async function POST(req: Request) {
  // Cookie sign-ins only: refuse a request started from another site (defence in depth on top of SameSite cookies).
  const origin = req.headers.get('origin');
  if (!bearerToken(req.headers.get('authorization')) && origin && new URL(origin).host !== new URL(req.url).host)
    return NextResponse.json({ error: 'wrong origin' }, { status: 403 });
  const user = await caller(req);
  if (!user) return NextResponse.json({ error: 'not signed in' }, { status: 401 });
  const admin = createAdminClient();
  // Photos first, and stop if they can't be removed: deleting the account while files remain would leave someone's
  // pictures behind with nothing pointing at them.
  const { data: files, error: listError } = await admin.storage.from('photos').list(user.id, { limit: 1000 });
  if (listError) return NextResponse.json({ error: 'delete failed' }, { status: 500 });
  if (files?.length) {
    const { error: removeError } = await admin.storage.from('photos').remove(files.map((f) => `${user.id}/${f.name}`));
    if (removeError) return NextResponse.json({ error: 'delete failed' }, { status: 500 });
  }
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return NextResponse.json({ error: 'delete failed' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
