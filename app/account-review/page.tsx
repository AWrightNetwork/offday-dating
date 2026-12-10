import { redirect } from 'next/navigation';
import Brand from '@/components/Brand';
import SignOutButton from '@/components/SignOutButton';
import { createClient } from '@/lib/supabase/server';

// Where a suspended or removed member lands. Wording from the report playbook: never says who reported them or why.
export default async function AccountReview() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { data: p } = await supabase.from('profiles').select('status, removed_at').eq('id', user.id).maybeSingle();
  if (!p) redirect('/onboarding');
  if (p.status !== 'suspended' && p.status !== 'removed') redirect('/crossroads');
  const removed = p.status === 'removed' || !!p.removed_at;
  return (
    <main className="shell">
      <Brand />
      {removed ? (
        <>
          <h1>Your account has been removed</h1>
          <p className="sub">Your Off Day account has been removed for breaking our community rules. This decision is final.</p>
        </>
      ) : (
        <>
          <h1>Your account is temporarily restricted</h1>
          <p className="sub">Your account is temporarily restricted while we review something. You can&apos;t use Off Day during this time. If you think this is a mistake or want to share information, email us.</p>
        </>
      )}
      <p className="meta">Questions? Email <a href="mailto:hello@offdaydating.com">hello@offdaydating.com</a>.</p>
      <SignOutButton />
    </main>
  );
}
