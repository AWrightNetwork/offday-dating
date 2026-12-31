'use client';
// Snooze is a break from dating, not leaving (31 Dec, Aubrey). While snoozed, Discover and Crossroads say so and
// offer the way back, instead of showing an empty screen that looks broken. Matches and chats are untouched.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

/** true while the signed-in member is snoozed; null until known. */
export function useSnoozed(): [boolean | null, (v: boolean) => void] {
  const [snoozed, setSnoozed] = useState<boolean | null>(null);
  useEffect(() => {
    const sb = createClient();
    sb.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      const { data: p } = await sb.from('profiles').select('snoozed').eq('id', data.user.id).single();
      setSnoozed(!!p?.snoozed);
    });
  }, []);
  return [snoozed, setSnoozed];
}

export default function BreakCard({ where, onEnded }: { where: 'Discover' | 'Crossroads'; onEnded: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function end() {
    setBusy(true); setErr('');
    const sb = createClient();
    const { data } = await sb.auth.getUser();
    const { error } = data.user ? await sb.from('profiles').update({ snoozed: false }).eq('id', data.user.id) : { error: new Error('signed out') };
    setBusy(false);
    if (error) { setErr('Could not end your break. Try again.'); return; }
    onEnded(); router.refresh();
  }
  return (
    <div className="break-card" role="status">
      <h1>You&apos;re taking a break</h1>
      <p>You&apos;re hidden from other members, and {where} is paused for you. Your matches and chats are still here.</p>
      <div className="break-actions">
        <button className="btn" onClick={end} disabled={busy} aria-busy={busy}>{busy ? 'Ending your break…' : 'End my break'}</button>
        <Link className="btn ghost" href="/matches">Go to Messages</Link>
      </div>
      {err && <p className="note bad" role="alert">{err}</p>}
    </div>
  );
}
