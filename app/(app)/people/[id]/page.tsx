'use client';
import { NO_BACKGROUND_CHECKS } from '@/lib/legal';
import Link from 'next/link';
import { use, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import ProfileCard from '@/components/ProfileCard';
import MatchScreen from '@/components/MatchScreen';
import SafetyActions from '@/components/SafetyActions';
import { IconX, IconCheck, IconBack } from '@/components/icons';
import type { Card } from '@/lib/format';

export default function Person({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [card, setCard] = useState<Card | null | undefined>(undefined);
  const [liked, setLiked] = useState(false);
  const [match, setMatch] = useState<string | null>(null);
  useEffect(() => {
    const sb = createClient();
    sb.rpc('get_profile_card', { target: id }).then(({ data }) => setCard(((data ?? []) as Card[])[0] ?? null));
    sb.from('likes').select('likee_id').eq('likee_id', id).then(({ data }) => setLiked(!!data?.length));
  }, [id]);
  async function like() {
    const { data, error } = await createClient().rpc('like_member', { target: id });
    if (!error) { setLiked(true); if (data) setMatch(data as string); }
  }
  async function pass() { await createClient().rpc('pass_member', { target: id }); history.back(); }
  if (card === undefined) return <p className="meta">Loading…</p>;
  if (card === null) return <div className="empty"><b>Profile not available</b>This person isn&apos;t visible to you right now.</div>;
  return (
    <>
      <div className="top"><button className="back" aria-label="Back" onClick={() => history.back()}><IconBack /></button></div>
      <ProfileCard card={card}>
        {card.match_id ? <Link className="btn" style={{ marginTop: 16 }} href={`/matches/${card.match_id}`}>Message {card.first_name}</Link>
          : liked ? <p className="meta" style={{ marginTop: 14 }}>You liked {card.first_name}. If they like you back, you&apos;ll match.</p>
          : <div className="actions">
              <button className="round" aria-label={`Pass on ${card.first_name}`} onClick={pass}><IconX /></button>
              <button className="round like" aria-label={`Like ${card.first_name}`} onClick={like}><IconCheck /></button>
            </div>}
      </ProfileCard>
      <SafetyActions id={card.id} name={card.first_name} />
      <p className="disclosure small">{NO_BACKGROUND_CHECKS} <Link href="/safety">Safety tips</Link></p>
      {match && <MatchScreen name={card.first_name} city={card.shared[0]?.city} matchId={match} onClose={() => setMatch(null)} />}
    </>
  );
}
