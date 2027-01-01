'use client';
import { notesFirst, type IncomingNote } from '@/lib/notes';
import BreakCard, { useSnoozed } from '@/components/BreakCard';
import { useCallback, useEffect, useRef, useState } from 'react';
import Skeleton from '@/components/Skeleton';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { limitMessage } from '@/lib/errors';
import SwipeDeck from '@/components/SwipeDeck';
import MatchScreen from '@/components/MatchScreen';
import PrivacyLine from '@/components/PrivacyLine';
import { fmtDate, type Card } from '@/lib/format';
import { UNDO_FOR_MS } from '@/lib/swipe';

export default function Discover() {
  const [snoozed, setSnoozed] = useSnoozed();
  const [cards, setCards] = useState<Card[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [noteBy, setNoteBy] = useState<Record<string, string>>({});
  const [match, setMatch] = useState<{ id: string; note?: 'received' | null; name: string; city?: string; date?: string; myDay?: string; theirDay?: string; photo?: string; photoPath?: string | null } | null>(null);
  const [undo, setUndo] = useState<Card | null>(null);   // the last pass, free to take back for 5 seconds
  const undoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const load = useCallback(async () => {
    const sb = createClient();
    const [{ data, error: e }, n] = await Promise.all([sb.rpc('discover_feed', { max_results: 20 }), sb.rpc('my_notes')]);
    // Prototype (1 Jan 2027): people who sent you a note come first, with the note on their card.
    const notes = n.error ? [] : ((n.data ?? []) as IncomingNote[]);
    setNoteBy(Object.fromEntries(notes.map((x) => [x.liker_id, x.note])));
    if (e) setError('Could not load Discover. Pull to refresh or try again shortly.');
    else setCards(notesFirst((data ?? []) as Card[], notes));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function decide(card: Card, like: boolean): Promise<boolean> {
    setBusy(true); setError('');
    const sb = createClient();
    const res = like ? await sb.rpc('like_member', { target: card.id }) : await sb.rpc('pass_member', { target: card.id });
    setBusy(false);
    if (res.error) { setError(limitMessage(res.error) ?? 'That did not save. Try again.'); return false; }
    setCards((c) => (c ?? []).filter((x) => x.id !== card.id));
    clearTimeout(undoTimer.current);
    if (like) setUndo(null);
    else { setUndo(card); undoTimer.current = setTimeout(() => setUndo(null), UNDO_FOR_MS); }
    if (like && res.data) setMatch({ id: res.data as string, note: noteBy[card.id] ? 'received' : null, name: card.first_name, city: card.shared[0]?.city, date: card.shared[0]?.date, myDay: card.shared[0]?.my_day, theirDay: card.shared[0]?.their_day, photoPath: card.photo_paths?.[0] ?? null });
    if ((cards?.length ?? 0) <= 2) load();
    return true;
  }

  const takeBack = useCallback(async () => {
    const card = undo; if (!card) return;
    clearTimeout(undoTimer.current); setUndo(null);
    const sb = createClient();
    const { data: me } = await sb.auth.getUser();
    const { error: e } = await sb.from('passes').delete().eq('user_id', me.user?.id ?? '').eq('target_id', card.id);
    if (e) { setError('Could not undo that pass. Try again.'); return; }
    setCards((c) => [card, ...(c ?? []).filter((x) => x.id !== card.id)]);
  }, [undo]);

  // Desktop: Z takes back the last pass
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || t?.closest('input, textarea, select, [contenteditable], [role=dialog]')) return;
      if (e.key === 'z' || e.key === 'Z') takeBack();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [takeBack]);
  useEffect(() => () => clearTimeout(undoTimer.current), []);

  const lead = cards?.[0]?.shared[0];
  const full = !!cards?.length;
  if (snoozed) return <BreakCard where="Discover" onEnded={() => setSnoozed(false)} />;
  return (
    <div className={full ? 'dz-wrap' : ''}>
      {full ? (
        <div className="dz-head">
          {lead && <div className="dz-dateline">{`${lead.city} · ${fmtDate(lead.date)}`.toUpperCase()}</div>}
          <h1>Discover</h1>
        </div>
      ) : <><h1 className="sr">Discover</h1><PrivacyLine /></>}
      <div className={full ? 'dz-notes' : ''}>
        {error && <div className="note warn" role="alert">{error}</div>}
        {cards && cards.length > 0 && cards[0].shared.length === 0 && (
          <div className="route-divider" role="note">
            <b>That&apos;s everyone on your route for now.</b>
            These people travel for work too, but don&apos;t share a city and date with you yet.
          </div>
        )}
      </div>
      {cards === null ? <Skeleton kind="card" /> : cards.length ? (
        <SwipeDeck cards={cards} notes={noteBy} busy={busy} onDecide={decide} />
      ) : (
        <div className="deck-end">
          <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="6" cy="18" r="2.2" /><circle cx="18" cy="6" r="2.2" /><path d="M8 17c5 0 3-10 8-10" strokeDasharray="2.5 3" /></svg>
          <b>You&apos;ve seen everyone for now</b>
          <p>Add more dates to your route to meet people in more cities. New members show up here as soon as they&apos;re approved.</p>
          <Link className="btn" href="/me/travel">Add travel dates</Link>
        </div>
      )}
      {undo && (
        <div className="undo-toast" role="status">
          <span>Passed on {undo.first_name}</span>
          <button onClick={takeBack}>Undo</button>
        </div>
      )}
      {match && <MatchScreen name={match.name} note={match.note ?? null} city={match.city} date={match.date} myDay={match.myDay} theirDay={match.theirDay} photoPath={match.photoPath} matchId={match.id} onClose={() => setMatch(null)} />}
    </div>
  );
}
