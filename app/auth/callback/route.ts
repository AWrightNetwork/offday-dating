import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

// Older email links (before the sign-in email used /auth/confirm). These only work
// in the browser that asked for the link, so a failure here usually means the link
// was opened somewhere else: say so on the sign-in page instead of failing silently.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}/crossroads`);
    return NextResponse.redirect(`${origin}/login?error=browser`);
  }
  return NextResponse.redirect(`${origin}/login?error=link`);
}
