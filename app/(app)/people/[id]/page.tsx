'use client';
import NoteSheet from '@/components/NoteSheet';
import { noteDayLine, type IncomingNote } from '@/lib/notes';
import { NO_BACKGROUND_CHECKS } from '@/lib/legal';
import { play } from '@/lib/feedback';
import Skeleton from '@/components/Skeleton';
import Link from 'next/link';
import { use, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { limitMessage } from '@/lib/errors';
import ProfileView from '@/components/ProfileView';
import MatchScreen from '@/components/MatchScreen';
import { popHeart } from '@/lib/motion';
import ActionMenu from '@/components/ActionMenu';
import { IconBack } from '@/components/icons';
import type { Card } from '@/lib/format';

export default function Person({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [card, setCard] = useState<Card | null | undefined>(undefined);
  const [liked, setLiked] = useState(false);
  const [match, setMatch] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [likeErr, setLikeErr] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const [sentNote, setSentNote] = useState(false);
  const [incoming, setIncoming] = useState<IncomingNote | null>(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > Math.min(window.innerHeight * 0.78, 660) - 80);
    on(); window.addEventListener('scroll', on, { passive: true }); return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => {
    const sb = createClient();
    sb.rpc('get_profile_card', { target: id }).then(({ data }) => setCard(((data ?? []) as Card[])[0] ?? null));
    sb.from('likes').select('likee_id').eq('likee_id', id).then(({ data }) => setLiked(!!data?.length));
    sb.rpc('my_notes').then(({ data, error }) => { if (!error) setIncoming(((data ?? []) as IncomingNote[]).find((n) => n.liker_id === id) ?? null); });
  }, [id]);
  async function like() {
    const { data, error } = await createClient().rpc('like_member', { target: id });
    if (error) { setLikeErr(limitMessage(error) ?? 'That did not save. Try again.'); return; }
    setLikeErr(''); setLiked(true); if (data) setMatch(data as string);
  }
  async function pass() { await createClient().rpc('pass_member', { target: id }); history.back(); }
  if (card === undefined) return <Skeleton kind="profile" />;
  if (card === null) return <div className="empty"><b>Profile not available</b>This person isn&apos;t visible to you right now.</div>;
  return (
    <>
      <div className={scrolled ? 'profile-top solid' : 'profile-top'}>
        <button className="back" aria-label="Back" onClick={() => history.back()}><IconBack /></button>
        <button className="more" aria-label={`Options for ${card.first_name}`} onClick={() => setMenu(true)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
        </button>
      </div>
      <ProfileView card={card} incoming={incoming ? { note: incoming.note, day: noteDayLine(incoming) } : null}
        onReply={!card.match_id && !liked && card.bio ? () => setNoteOpen(true) : undefined} />
      {card.bio && <NoteSheet open={noteOpen} onClose={() => setNoteOpen(false)} targetId={card.id} name={card.first_name} bio={card.bio}
        shared={(card.shared ?? []).map((d) => ({ date: d.date, city: d.city }))}
        onSent={(m) => { setNoteOpen(false); setLiked(true); setSentNote(true); setLikeErr(''); if (m) setMatch(m); }} />}
      <div className="pv-safety" style={{ padding: '24px 6px 140px' }}>
        <p className="disclosure small" style={{ margin: 0 }}>{NO_BACKGROUND_CHECKS}</p>
        <p style={{ display: 'flex', gap: 20, margin: 0 }}>
          <button type="button" className="linklike" style={{ minHeight: 44, border: 0, background: 'none', font: 'inherit', fontWeight: 700, padding: 0 }} onClick={() => setMenu(true)}>Report or block {card.first_name}</button>
          <Link href="/safety" style={{ minHeight: 44, display: 'flex', alignItems: 'center', fontWeight: 700 }}>Safety tips</Link>
        </p>
      </div>
      <div className="profile-bar">
        {likeErr && <div className="note warn" role="alert" style={{ marginBottom: 10 }}>{likeErr}</div>}
        {card.match_id ? <Link className="btn" href={`/matches/${card.match_id}`}>Message {card.first_name}</Link>
          : liked ? <p className="meta" style={{ margin: 0, textAlign: 'center' }}>{sentNote ? `You sent ${card.first_name} a note. If they like you back, it starts your chat.` : `You liked ${card.first_name}. If they like you back, you’ll match.`}</p>
          : <div className="actions" style={{ margin: 0 }}>
              <button className="pb-pass" aria-label={`Pass on ${card.first_name}`} onClick={pass}>Pass</button>
              <button className="pb-like" aria-label={`Like ${card.first_name}`} onClick={(e) => { popHeart(e.currentTarget); play('like'); like(); }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-8-5.2-8-11.2A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.8C20 15.8 12 21 12 21z" /></svg>
                Like {card.first_name}
              </button>
            </div>}
      </div>
      <ActionMenu open={menu} onClose={() => setMenu(false)} name={card.first_name} otherId={card.id} matchId={card.match_id ?? undefined} />
      {match && <MatchScreen name={card.first_name} note={sentNote ? 'sent' : incoming ? 'received' : null} city={card.shared[0]?.city} date={card.shared[0]?.date} myDay={card.shared[0]?.my_day} theirDay={card.shared[0]?.their_day} photoPath={card.photo_paths?.[0]} matchId={match} onClose={() => setMatch(null)} />}
    </>
  );
}
