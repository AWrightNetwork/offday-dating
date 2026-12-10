import { NextResponse } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { recordSigninFailure } from '@/lib/signinFailure';

// Email links land here. Unlike /auth/callback, this works whichever browser or
// device opens the link: it carries a one-time token hash, not a code that needs
// a secret saved in the browser that asked for the link.
const TYPES: EmailOtpType[] = ['email', 'magiclink', 'signup', 'invite', 'recovery', 'email_change'];

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;
  if (tokenHash && type && TYPES.includes(type)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error) return NextResponse.redirect(`${origin}/crossroads`);
    await recordSigninFailure('link_expired');
    return NextResponse.redirect(`${origin}/login?error=expired`);
  }
  await recordSigninFailure('link_incomplete');
  return NextResponse.redirect(`${origin}/login?error=link`);
}
