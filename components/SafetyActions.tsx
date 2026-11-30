'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

const REASONS = ['Harassment or abuse', 'Fake profile or not in the industry', 'Under 18', 'Inappropriate photos', 'Spam or scam', 'Other'];

export default function SafetyActions({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<'idle' | 'report'>('idle');
  const [reason, setReason] = useState(REASONS[0]);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function block(withReport: boolean) {
    setBusy(true); setErr('');
    const { error } = await createClient().rpc('block_member', {
      target: id, report_reason: withReport ? reason : null, report_details: withReport ? details || null : null,
    });
    setBusy(false);
    if (error) return setErr('That did not go through. Try again.');
    router.replace('/matches'); router.refresh();
  }
  return (
    <div className="stack" style={{ marginTop: 16 }}>
      {err && <div className="note warn" role="alert">{err}</div>}
      {mode === 'report' ? (
        <form onSubmit={(e) => { e.preventDefault(); block(true); }}>
          <label className="field" htmlFor="reason"><span>What happened?</span>
            <select id="reason" value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS.map((r) => <option key={r}>{r}</option>)}</select>
          </label>
          <label className="field" htmlFor="details"><span>Details (optional)</span>
            <textarea id="details" maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)} />
          </label>
          <div className="stack">
            <button className="btn danger" disabled={busy}>Report and block {name}</button>
            <button type="button" className="btn ghost" onClick={() => setMode('idle')}>Cancel</button>
          </div>
        </form>
      ) : (
        <>
          <button className="btn ghost" disabled={busy} onClick={() => block(false)}>Block {name}</button>
          <button className="btn ghost" disabled={busy} onClick={() => setMode('report')}>Report {name}</button>
        </>
      )}
    </div>
  );
}
