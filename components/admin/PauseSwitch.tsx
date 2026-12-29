'use client';
import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { PAUSE_DEFAULT_MIDDLE, pauseBanner } from '@/lib/pause';
import { recheckPause } from '@/components/usePauseState';
import { when } from './types';

type Status = { paused: boolean; member_message: string | null; reason: string | null; set_at: string | null; set_by_name: string | null };

/**
 * Emergency pause (definition, 29 Dec 2026): freezes everything between members on website and app at once. Reports,
 * blocking, deletion and privacy switches keep working; admins aren't paused. Every admin is alerted when it starts and
 * ends, and reminded every 12 hours while it lasts. Use it when continuing would put members at risk, not for one bad
 * actor (use a safety hold) or an ordinary outage.
 */
export default function PauseSwitch({ onMessage }: { onMessage: (m: string) => void }) {
  const [st, setSt] = useState<Status | null>(null);
  const [why, setWhy] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    createClient().rpc('admin_pause_status').then(({ data, error }) => setSt(error ? null : ((data ?? [])[0] as Status) ?? null));
  }, []);
  useEffect(() => { load(); }, [load]);

  const pause = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!window.confirm('Pause Off Day for every member?')) return;
    setBusy(true);
    const { data, error } = await createClient().rpc('admin_pause', { reason: why.trim(), member_message: note.trim() || null });
    setBusy(false);
    onMessage(error ? `Could not pause (${error.message}).` : data ? 'Off Day is paused for every member. Every admin has been alerted. Logged.' : 'Off Day was already paused.');
    if (!error) { setWhy(''); setNote(''); }
    load(); recheckPause();
  };
  const resume = async () => {
    const reason = window.prompt('Resume Off Day for every member?\n\nReason (goes in the decision log):');
    if (reason === null) return;
    const { data, error } = await createClient().rpc('admin_resume', { note: reason.trim() });
    onMessage(error ? (error.message === 'add a short reason' ? 'Add a short reason (at least 5 characters).' : `Could not resume (${error.message}).`)
      : data ? 'Off Day is running again. Every admin has been alerted. Logged.' : 'Off Day was not paused.');
    load(); recheckPause();
  };

  if (!st) return null;   // the database change isn't live yet, or not an admin
  if (st.paused) {
    return (
      <section className="pause-admin on" aria-label="Emergency pause">
        <h2>Off Day is paused</h2>
        <p>Since {when(st.set_at!)}{st.set_by_name ? `, by ${st.set_by_name}` : ''}. Reason: {st.reason}</p>
        <p className="meta">Members see: “{pauseBanner(st.member_message)}”</p>
        <button className="btn small" onClick={resume}>Resume Off Day</button>
      </section>
    );
  }
  const valid = why.trim().length >= 5 && note.trim().length <= 200;
  return (
    <section className="pause-admin" aria-label="Emergency pause">
      <h2>Emergency pause</h2>
      <p className="meta">Stops messages, likes, plans, profile and date changes and sign-up for every member, on the website and the app. Reports, blocking, account deletion and privacy switches keep working. For a risk to members, not for one person (use a hold) or an outage.</p>
      <form onSubmit={pause} aria-label="Pause Off Day">
        <label className="field" htmlFor="pause-why"><span>Reason (goes in the decision log; members don’t see it)</span>
          <input id="pause-why" required minLength={5} maxLength={500} value={why} onChange={(e) => setWhy(e.target.value)} /></label>
        <label className="field" htmlFor="pause-note"><span>Message to members (optional, replaces “{PAUSE_DEFAULT_MIDDLE}”)</span>
          <input id="pause-note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <button className="btn small danger" disabled={busy || !valid}>Pause Off Day</button>
      </form>
    </section>
  );
}
