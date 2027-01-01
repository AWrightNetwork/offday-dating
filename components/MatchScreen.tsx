'use client';
import Link from 'next/link';
import { play, buzz } from '@/lib/feedback';
import { useEffect, useRef, useState } from 'react';
import { matchLine } from '@/lib/overlap';
import Avatar from '@/components/Avatar';
import { createClient } from '@/lib/supabase/client';
import { usePhotoUrls } from '@/components/usePhotoUrls';
import { fmtDate } from '@/lib/format';
import { prefersReducedMotion } from '@/lib/motion';

/**
 * The match moment: "Your paths cross". Two route lines draw in and meet at the shared city and date,
 * a dot lands where they meet, then both faces arrive. Under a second; a still picture under reduced motion.
 */
// `note` (prototype, 1 Jan): a note already started this chat, so the action opens it rather than asking for a hello.
export default function MatchScreen({ name, city, date, matchId, myDay, theirDay, photo, photoPath, onClose, note }: {
  note?: 'sent' | 'received' | null;
  name: string; city?: string; date?: string; matchId: string; myDay?: string; theirDay?: string; photo?: string; photoPath?: string | null; onClose: () => void;
}) {
  // Your own first photo, for the two faces that meet.
  const [mine, setMine] = useState<string | null>(null);
  useEffect(() => {
    const sb = createClient();
    sb.auth.getUser().then(({ data }) => {
      if (!data.user) return;
      sb.from('photos').select('storage_path').eq('user_id', data.user.id).order('position').limit(1)
        .then(({ data: p }) => setMine((p?.[0]?.storage_path as string) ?? null));
    });
  }, []);
  const signed = usePhotoUrls([mine, photoPath ?? null]);
  const myUrl = signed[mine ?? ''];
  // The other person's photo: a ready link, or their photo's storage path (every caller has one of the two).
  const theirUrl = photo ?? (photoPath ? signed[photoPath] : undefined);
  const root = useRef<HTMLDivElement>(null);
  const plan = useRef<HTMLAnchorElement>(null);
  const chimed = useRef(false);
  useEffect(() => {
    plan.current?.focus({ preventScroll: true });
    if (!chimed.current) { chimed.current = true; play('match'); buzz('match'); } // once, even if React mounts twice
    const r = root.current; if (!r) return;
    if (prefersReducedMotion()) { r.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120 }); return; }
    const ease = 'cubic-bezier(.2,0,0,1)', land = 'cubic-bezier(.05,.7,.1,1)';
    r.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
    r.querySelectorAll<SVGPathElement>('.mx-line').forEach((p) => {
      const L = p.getTotalLength(); p.style.strokeDasharray = `${L}`;
      p.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: 520, easing: ease, fill: 'both' });
    });
    r.querySelector('.mx-dot')?.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 300, delay: 480, fill: 'both', easing: land });
    r.querySelector('.mx-faces')?.animate([{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 320, delay: 620, fill: 'both', easing: land });
    r.querySelector('.mx-text')?.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: 700, fill: 'both', easing: land });
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  const where = [city, date ? fmtDate(date) : ''].filter(Boolean).join(' · ');
  return (
    <div ref={root} className="match" role="dialog" aria-modal="true" aria-label={`New match with ${name}`}>
      <div className="mx-stage">
      <svg className="mx-art" width="260" height="150" viewBox="0 0 260 150" aria-hidden="true">
        <path className="mx-line" d="M0 120 C60 120 80 70 130 70" fill="none" stroke="#c8f169" strokeWidth="6" strokeLinecap="round" />
        <path className="mx-line" d="M260 30 C200 30 180 70 130 70" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
        <circle className="mx-dot" cx="130" cy="70" r="11" fill="#fff" />
        {where && <text x="130" y="132" fill="#fff" fontSize="15" fontWeight="800" textAnchor="middle">{where}</text>}
      </svg>
      {/* Both photos come together where the routes meet (initials when there is no photo yet). */}
      <div className="mx-faces" aria-hidden="true"><Avatar name="You" url={myUrl} size={56} /><Avatar name={name} url={theirUrl} size={56} /></div>
      </div>
      <div className="mx-text">
        <div className="mx-k">It&apos;s a match</div>
        <h2>Your paths cross</h2>
        <p>{matchLine(myDay, theirDay, city, date)}</p>
        {note && <p className="mx-note">{note === 'received' ? `${name} replied to your perfect off day` : `You replied to ${name}’s perfect off day`}</p>}
        <Link ref={plan} className="btn" href={`/matches/${matchId}`}>{note ? 'Open your chat' : `Say hello to ${name}`}</Link>
        <button className="btn ghost" onClick={onClose}>Keep looking</button>
      </div>
    </div>
  );
}
