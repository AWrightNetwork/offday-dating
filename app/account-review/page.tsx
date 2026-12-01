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
  if (p.status !== 'suspended') redirect('/crossroads');
  const removed = !!p.removed_at;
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
          <h1>Your account is under review</h1>
          <p className="sub">While we review it, you can&apos;t use Discover, Crossroads or your chats. We&apos;ll email you when it&apos;s done.</p>
        </>
      )}
      <p className="meta">Questions? Email <a href="mailto:hello@offdaydating.com">hello@offdaydating.com</a>.</p>
      <SignOutButton />
    </main>
  );
}
