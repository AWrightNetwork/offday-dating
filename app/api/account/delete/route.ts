import { NextResponse } from 'next/server';
import { createClient as createTokenClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { bearerToken } from '@/lib/bearer';
import { crossSite } from '@/lib/sameOrigin';
import { fileRemoved, filePaths } from '@/lib/photoRemove';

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
  if (!bearerToken(req.headers.get('authorization')) && crossSite(req.headers, req.url))
    return NextResponse.json({ error: 'wrong origin' }, { status: 403 });
  const user = await caller(req);
  if (!user) return NextResponse.json({ error: 'not signed in' }, { status: 401 });
  const admin = createAdminClient();
  // Photos first, and stop if they can't be removed: deleting the account while files remain would leave someone's
  // pictures behind with nothing pointing at them. Page through the folder (a listing stops at 1,000) and count what
  // Storage says it removed, since a refused delete comes back with no error (S35).
  for (let round = 0; ; round++) {
    const { data: files, error: listError } = await admin.storage.from('photos').list(user.id, { limit: 1000 });
    if (listError || round >= 20) return NextResponse.json({ error: 'delete failed' }, { status: 500 });
    const paths = filePaths(user.id, files);
    if (!paths.length) break;
    const removed = await admin.storage.from('photos').remove(paths);
    if (!paths.every((p) => fileRemoved(removed, p))) return NextResponse.json({ error: 'delete failed' }, { status: 500 });
  }
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return NextResponse.json({ error: 'delete failed' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
