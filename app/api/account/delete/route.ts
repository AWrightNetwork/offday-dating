import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

// Deletes the signed-in member: photo files first, then the auth user.
// Every table row cascades from auth.users, so profile, routing, likes, matches and messages go with it.
export async function POST() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'not signed in' }, { status: 401 });
  const admin = createAdminClient();
  const { data: files } = await admin.storage.from('photos').list(user.id, { limit: 100 });
  if (files?.length) await admin.storage.from('photos').remove(files.map((f) => `${user.id}/${f.name}`));
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return NextResponse.json({ error: 'delete failed' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
