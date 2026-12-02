'use client';
import Link from 'next/link';
import { play, buzz } from '@/lib/feedback';
import { useEffect, useRef } from 'react';
import { fmtDate } from '@/lib/format';
import { prefersReducedMotion } from '@/lib/motion';

/**
 * The match moment: "Your paths cross". Two route lines draw in and meet at the shared city and date,
 * a dot lands where they meet, then both faces arrive. Under a second; a still picture under reduced motion.
 */
export default function MatchScreen({ name, city, date, matchId, onClose }: {
  name: string; city?: string; date?: string; matchId: string; onClose: () => void;
}) {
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
      <svg className="mx-art" width="260" height="150" viewBox="0 0 260 150" aria-hidden="true">
        <path className="mx-line" d="M0 120 C60 120 80 70 130 70" fill="none" stroke="#c8f169" strokeWidth="6" strokeLinecap="round" />
        <path className="mx-line" d="M260 30 C200 30 180 70 130 70" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
        <circle className="mx-dot" cx="130" cy="70" r="11" fill="#fff" />
        <g className="mx-faces">
          <circle cx="98" cy="70" r="24" fill="#9fb0f5" stroke="#fff" strokeWidth="4" />
          <text x="98" y="77" textAnchor="middle" fontSize="18" fontWeight="800" fill="#1f35b8">You</text>
          <circle cx="162" cy="70" r="24" fill="#f2b9a0" stroke="#fff" strokeWidth="4" />
          <text x="162" y="78" textAnchor="middle" fontSize="22" fontWeight="800" fill="#7a2e14">{name.charAt(0).toUpperCase()}</text>
        </g>
        {where && <text x="130" y="132" fill="#fff" fontSize="15" fontWeight="800" textAnchor="middle">{where}</text>}
      </svg>
      <div className="mx-text">
        <div className="mx-k">It&apos;s a match</div>
        <h2>Your paths cross</h2>
        <p>{city ? `You and ${name} are both in ${city}.` : `You and ${name} liked each other.`}</p>
        <Link ref={plan} className="btn" href={`/matches/${matchId}`}>Plan the off day</Link>
        <button className="btn ghost" onClick={onClose}>Keep looking</button>
      </div>
    </div>
  );
}
