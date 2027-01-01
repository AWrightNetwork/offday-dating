'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Brand from '@/components/Brand';
import PushToggle from '@/components/PushToggle';
import SignOutButton from '@/components/SignOutButton';
import { CONTACT_EMAIL } from '@/lib/legal';
import { createClient } from '@/lib/supabase/client';
import { fmtDate, localDateOf } from '@/lib/format';
import { ONBOARDING_STEP_KEY, savedStep } from '@/lib/onboardingStep';

type Mine = { status: string; reapply_after: string | null; reapply_blocked: boolean } | null;

// The waiting screen for everyone with access who is not (yet) an approved member.
// No time promises and no reasons: the wording follows the agreed membership model (9 Dec 2026).
export default function Pending() {
  const router = useRouter();
  const [me, setMe] = useState<Mine>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [dates, setDates] = useState<number | null>(null);
  useEffect(() => {
    const sb = createClient();
    sb.auth.getUser().then(async ({ data }) => {
      if (!data.user) return router.replace('/login');
      const { data: p } = await sb.from('profiles').select('status, reapply_after, reapply_blocked').eq('id', data.user.id).maybeSingle();
      if (!p) return router.replace('/onboarding');
      if (p.status === 'approved') return router.replace('/crossroads');
      // Same as the app (31 Dec): a suspended or removed member is never told their profile is being reviewed.
      if (p.status === 'suspended' || p.status === 'removed') return router.replace('/account-review');
      // Left part-way through setup in this browser: carry on with the guided steps, not this page.
      if (p.status === 'profile_setup') {
        let step = NaN; try { step = savedStep(localStorage.getItem(ONBOARDING_STEP_KEY), data.user.id); } catch {}
        if (Number.isFinite(step) && step >= 1) return router.replace('/onboarding');
      }
      setMe(p);
      const { count } = await sb.from('stops').select('id', { count: 'exact', head: true }).eq('user_id', data.user.id);
      setDates(count ?? 0);
    });
  }, [router]);
  async function submit() {
    setBusy(true); setMsg('');
    const { error } = await createClient().rpc('submit_for_review');
    setBusy(false);
    if (error) return setMsg(/photo|name|reapply|available/i.test(error.message) ? error.message.charAt(0).toUpperCase() + error.message.slice(1) + '.' : 'Something went wrong. Try again.');
    setMe((m) => (m ? { ...m, status: 'in_review' } : m));
  }
  const canReapply = me?.status === 'rejected' && !me.reapply_blocked && (!me.reapply_after || new Date(me.reapply_after) <= new Date());
  return (
    <main className="shell">
      <Brand right={<span className="pill">Founding beta</span>} />
      {!me ? <p className="sub">Loading…</p> : me.status === 'profile_setup' ? (
        <>
          <h1>Finish your profile</h1>
          <p className="sub">Add your name and at least one photo, then send it to the team for review.</p>
          {msg && <div className="note warn" role="alert">{msg}</div>}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <a className="btn ghost" href="/me/profile">Edit profile</a>
            <button className="btn" onClick={submit} disabled={busy}>{busy ? 'Sending…' : 'Send for review'}</button>
          </div>
        </>
      ) : me.status === 'rejected' ? (
        <>
          <h1>Thanks for applying</h1>
          <p className="sub">We can&apos;t offer membership right now.</p>
          {me.reapply_blocked ? <p className="meta">Reapplying isn&apos;t available for this account.</p>
            : canReapply ? (<>{msg && <div className="note warn" role="alert">{msg}</div>}<button className="btn" onClick={submit} disabled={busy}>{busy ? 'Sending…' : 'Apply again'}</button></>)
            : me.reapply_after ? <p className="meta">You can apply again from {fmtDate(localDateOf(me.reapply_after))}.</p> : null}
        </>
      ) : (
        <>
          <h1>We&apos;re reviewing your profile</h1>
          <p className="sub">Off Day is invite-only while we build with our founding members. You&apos;ll get a notification when you&apos;re in.</p>
          <ol className="review-steps" aria-label="Your progress">
            <li className="done">Profile sent</li>
            {dates ? <li className="done">Travel dates added</li> : <li><span><a href="/me/travel">Add your travel dates</a> so people on your route are ready when you&apos;re in</span></li>}
            <li className="now">Review by the Off Day team</li>
          </ol>
          {/* The page promises a notification when they're in: offer it here, where they're waiting for it (31 Dec). */}
          <div className="notify-ask" style={{ marginTop: 16 }}>
            <h2>Know the moment you&apos;re in</h2>
            <p>We&apos;ll tell you when your profile is approved, then about new crossroads, matches and messages. Message text never shows on your lock screen.</p>
            <PushToggle />
          </div>
        </>
      )}
      <p className="meta" style={{ marginTop: 20 }}>Questions? Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>
      {/* The only screen an applicant can reach: sign out here, as in the app (shared computers, wrong account). */}
      <div style={{ marginTop: 12 }}><SignOutButton /></div>
    </main>
  );
}
