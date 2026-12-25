'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Sheet from './Sheet';
import ActionButton from './ActionButton';
import { createClient } from '@/lib/supabase/client';
import { dangerLine } from '@/lib/emergency';
import { localToday } from '@/lib/format';

const REASONS = ['Assault, violence or threats', 'Harassment or abuse', 'Fake profile or not in the industry', 'Under 18', 'Inappropriate photos', 'Spam or scam', 'Made me feel unsafe', 'Other'];

/** One slide-up menu for every safety action: Share My Date, mute, unmatch, block, report. */
export default function ActionMenu({ open, onClose, name, otherId, matchId, onShareDate, startWith = 'menu' }: {
  open: boolean; onClose: () => void; name: string; otherId: string; matchId?: string;
  onShareDate?: () => void; startWith?: 'menu' | 'report' | 'confirm-unmatch';
}) {
  const router = useRouter();
  const [mode, setMode] = useState<'menu' | 'report' | 'confirm-unmatch' | 'confirm-block' | 'reported'>(startWith);
  const [muted, setMuted] = useState(false);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [today, setToday] = useState<{ name: string; country: string } | null>(null);

  useEffect(() => { if (open) { setMode(startWith); setErr(''); } }, [open, startWith]);
  // Where the member is today, for the danger line's number (their own stop; nobody else's).
  useEffect(() => {
    if (!open) return;
    createClient().from('stops').select('city:cities(name, country)').eq('stop_date', localToday()).maybeSingle()
      .then(({ data }) => setToday((data?.city as unknown as { name: string; country: string } | null) ?? null));
  }, [open]);
  useEffect(() => {
    if (!open || !matchId) return;
    createClient().from('match_mutes').select('match_id').eq('match_id', matchId).then(({ data }) => setMuted(!!data?.length));
  }, [open, matchId]);

  const done = () => { onClose(); router.replace('/matches'); router.refresh(); };
  async function run(fn: () => PromiseLike<{ error: unknown }>, after: () => void) {
    setBusy(true); setErr('');
    const { error } = await fn();
    setBusy(false);
    if (error) { setErr('That did not go through. Try again.'); return false; }
    after(); return true;
  }
  const sb = () => createClient();
  const toggleMute = () => run(
    () => muted ? sb().from('match_mutes').delete().eq('match_id', matchId!) : sb().from('match_mutes').insert({ match_id: matchId }),
    () => { setMuted(!muted); onClose(); });
  const unmatch = () => run(() => sb().rpc('unmatch', { target_match: matchId }), done);
  const block = (withReport: boolean) => run(() => sb().rpc('block_member', {
    target: otherId, report_reason: withReport ? reason : null, report_details: withReport ? details.trim() || null : null,
  }), withReport ? () => setMode('reported') : done);

  return (
    <Sheet open={open} onClose={mode === 'reported' ? done : onClose} title={mode === 'reported' ? 'Report sent' : `Options for ${name}`}>
      {err && <div className="note warn" role="alert">{err}</div>}
      {mode === 'menu' && (
        <>
          <div className="menu-group">
            {onShareDate && <button className="menu-item" onClick={() => { onClose(); onShareDate(); }}>Share My Date with a friend</button>}
            {matchId && <button className="menu-item" disabled={busy} onClick={toggleMute}>{muted ? 'Unmute' : 'Mute'} notifications</button>}
            {matchId && <button className="menu-item" onClick={() => setMode('confirm-unmatch')}>Unmatch</button>}
          </div>
          <div className="menu-group danger">
            <button className="menu-item" onClick={() => setMode('confirm-block')}>Block {name}</button>
            <button className="menu-item" onClick={() => setMode('report')}>Report {name}</button>
          </div>
          <p className="meta">{name} won&apos;t be told you blocked or reported them.</p>
          <button className="btn ghost" onClick={onClose}>Cancel</button>
        </>
      )}
      {mode === 'confirm-unmatch' && (
        <>
          <h2 style={{ marginTop: 0 }}>Unmatch {name}?</h2>
          <p className="meta">The chat closes for both of you and you won&apos;t see each other in Discover again. Nobody is reported.</p>
          <div className="stack"><ActionButton className="btn danger" onAction={unmatch}>Unmatch</ActionButton>
            <button className="btn ghost" onClick={() => setMode('menu')}>Back</button></div>
        </>
      )}
      {mode === 'confirm-block' && (
        <>
          <h2 style={{ marginTop: 0 }}>Block {name}?</h2>
          <p className="meta">You won&apos;t see each other anywhere in Off Day, and any chat or plan ends.</p>
          <div className="stack"><ActionButton className="btn danger" onAction={() => block(false)}>Block</ActionButton>
            <button className="btn ghost" onClick={() => setMode('report')}>Block and report instead</button>
            <button className="btn ghost" onClick={() => setMode('menu')}>Back</button></div>
        </>
      )}
      {mode === 'reported' && (
        <div role="status">
          <h2 style={{ marginTop: 0 }}>Thanks for telling us</h2>
          <p>We&apos;ve blocked {name}, so you won&apos;t see each other anywhere in Off Day. {name} isn&apos;t told who reported them.</p>
          <p>The Off Day team reviews every report. Reports about safety are looked at first.</p>
          <p className="meta">{dangerLine(today)}</p>
          <button className="btn" onClick={done}>Done</button>
        </div>
      )}
      {mode === 'report' && (
        <form onSubmit={(e) => e.preventDefault()}>
          <h2 style={{ marginTop: 0 }}>Report {name}</h2>
          <p className="meta" style={{ marginTop: -6 }}>Reports go only to the Off Day team. Reporting also blocks {name}.</p>
          <label className="field" htmlFor="reason"><span>What happened?</span>
            <select id="reason" required value={reason} onChange={(e) => setReason(e.target.value)}><option value="">Choose one</option>{REASONS.map((r) => <option key={r}>{r}</option>)}</select>
          </label>
          <label className="field" htmlFor="details"><span>Details (optional)</span>
            <textarea id="details" maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)} />
          </label>
          <p className="meta">{dangerLine(today)}</p>
          <div className="stack"><ActionButton type="submit" className="btn danger" disabled={!reason} onAction={() => block(true)}>Report and block</ActionButton>
            <button type="button" className="btn ghost" onClick={() => setMode('menu')}>Back</button></div>
        </form>
      )}
    </Sheet>
  );
}
