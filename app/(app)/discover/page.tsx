'use client';
import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { limitMessage } from '@/lib/errors';
import SwipeDeck from '@/components/SwipeDeck';
import MatchScreen from '@/components/MatchScreen';
import PrivacyLine from '@/components/PrivacyLine';
import type { Card } from '@/lib/format';

export default function Discover() {
  const [cards, setCards] = useState<Card[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [match, setMatch] = useState<{ id: string; name: string; city?: string } | null>(null);
  const load = useCallback(async () => {
    const { data, error: e } = await createClient().rpc('discover_feed', { max_results: 20 });
    if (e) setError('Could not load Discover. Pull to refresh or try again shortly.');
    else setCards((data ?? []) as Card[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function decide(card: Card, like: boolean): Promise<boolean> {
    setBusy(true); setError('');
    const sb = createClient();
    const res = like ? await sb.rpc('like_member', { target: card.id }) : await sb.rpc('pass_member', { target: card.id });
    setBusy(false);
    if (res.error) { setError(limitMessage(res.error) ?? 'That did not save. Try again.'); return false; }
    setCards((c) => (c ?? []).filter((x) => x.id !== card.id));
    if (like && res.data) setMatch({ id: res.data as string, name: card.first_name, city: card.shared[0]?.city });
    if ((cards?.length ?? 0) <= 2) load();
    return true;
  }

  return (
    <>
      <h1 className="sr">Discover</h1>
      <PrivacyLine />
      {error && <div className="note warn" role="alert">{error}</div>}
      {cards && cards.length > 0 && cards[0].shared.length === 0 && (
        <div className="route-divider" role="note">
          <b>That&apos;s everyone on your route for now.</b>
          These people travel for work too, but don&apos;t share a city and date with you yet.
        </div>
      )}
      {cards === null ? <div className="loader"><span className="meta">Loading…</span></div> : cards.length ? (
        <SwipeDeck cards={cards} busy={busy} onDecide={decide} />
      ) : (
        <div className="empty"><b>You&apos;ve seen everyone for now</b>Add more dates to your route to meet people in more cities. New members show up here as soon as they&apos;re approved.</div>
      )}
      {match && <MatchScreen name={match.name} city={match.city} matchId={match.id} onClose={() => setMatch(null)} />}
    </>
  );
}
