'use client';
import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import ProfileCard from '@/components/ProfileCard';
import MatchScreen from '@/components/MatchScreen';
import { IconX, IconCheck } from '@/components/icons';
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

  async function decide(card: Card, like: boolean) {
    setBusy(true); setError('');
    const sb = createClient();
    const res = like ? await sb.rpc('like_member', { target: card.id }) : await sb.rpc('pass_member', { target: card.id });
    setBusy(false);
    if (res.error) return setError('That did not save. Try again.');
    setCards((c) => (c ?? []).filter((x) => x.id !== card.id));
    if (like && res.data) setMatch({ id: res.data as string, name: card.first_name, city: card.shared[0]?.city });
    if ((cards?.length ?? 0) <= 2) load();
  }

  const card = cards?.[0];
  return (
    <>
      <h1>Discover</h1>
      <p className="sub">People who share a city and a date with you come first.</p>
      {error && <div className="note warn" role="alert">{error}</div>}
      {cards === null ? <p className="meta">Loading…</p> : card ? (
        <ProfileCard card={card}>
          <div className="actions">
            <button className="round" aria-label={`Pass on ${card.first_name}`} disabled={busy} onClick={() => decide(card, false)}><IconX /></button>
            <button className="round like" aria-label={`Like ${card.first_name}`} disabled={busy} onClick={() => decide(card, true)}><IconCheck /></button>
          </div>
        </ProfileCard>
      ) : (
        <div className="empty"><b>You&apos;ve seen everyone for now</b>Add more routing in Me to find people in more cities. New members show up here as soon as they&apos;re approved.</div>
      )}
      {match && <MatchScreen name={match.name} city={match.city} matchId={match.id} onClose={() => setMatch(null)} />}
    </>
  );
}
