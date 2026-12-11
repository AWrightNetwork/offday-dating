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
  const user = await caller(req);
  if (!user) return NextResponse.json({ error: 'not signed in' }, { status: 401 });
  const admin = createAdminClient();
  const { data: files } = await admin.storage.from('photos').list(user.id, { limit: 100 });
  if (files?.length) await admin.storage.from('photos').remove(files.map((f) => `${user.id}/${f.name}`));
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return NextResponse.json({ error: 'delete failed' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
