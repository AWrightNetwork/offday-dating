import 'server-only';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export type MyProfile = {
  id: string; first_name: string; status: 'pending' | 'profile_setup' | 'in_review' | 'approved' | 'suspended' | 'rejected' | 'removed';
  verification: string; is_founding_member: boolean;
};

// Signed-in member with an approved profile, or a redirect to the right step.
export async function requireMember(opts: { allowPending?: boolean } = {}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { data: profile } = await supabase.from('profiles')
    .select('id, first_name, status, verification, is_founding_member').eq('id', user.id).maybeSingle();
  if (!profile) redirect('/onboarding');
  if (profile.status === 'suspended' || profile.status === 'removed') redirect('/account-review');
  if (profile.status !== 'approved' && !opts.allowPending) redirect('/pending');
  const { data: admin } = await supabase.rpc('is_admin');
  return { supabase, user, profile: profile as MyProfile, isAdmin: admin === true };
}
