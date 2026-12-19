'use client';
import { useEffect, useRef, useState } from 'react';
import { play } from '@/lib/feedback';
import { useRouter } from 'next/navigation';
import type { Card } from '@/lib/format';
import { cardOverlap, roleLine } from '@/lib/overlap';
import { usePhotoUrls } from './usePhotoUrls';
import { IconX } from './icons';
import { prefersReducedMotion, popHeart, markOrigin } from '@/lib/motion';
import { follow, verdict, tilt } from '@/lib/swipe';

const TONES = ['#9fb0f5', '#f2b9a0', '#9fd1bb', '#e3d4f7', '#f5d98f'];

export function overlapLabel(c: Card) {
  const o = cardOverlap(c.shared);
  return o ? `${o.lead}${o.more ? ` · +${o.more} more` : ''}` : null;
}

/** A Tinder/Bumble-style stack: drag or flick right to like, left to pass, tap to open the profile. Arrow keys work on desktop. */
export default function SwipeDeck({ cards, onDecide, busy }: {
  cards: Card[]; busy: boolean; onDecide: (card: Card, like: boolean) => Promise<boolean>;
}) {
  const router = useRouter();
  const top = cards[0];
  const next = cards[1];
  const urls = usePhotoUrls([top?.photo_paths[0], next?.photo_paths[0]]);
  const el = useRef<HTMLDivElement>(null);
  const likeStamp = useRef<HTMLDivElement>(null);
  const passStamp = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; moved: boolean; id: number; lx: number; lt: number; v: number } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const likeBtn = useRef<HTMLButtonElement>(null);

  function paint(dx: number, animate: boolean) {
    const n = el.current; if (!n) return;
    const calm = prefersReducedMotion();
    n.style.transition = animate ? (calm ? 'opacity .12s ease-out' : 'transform .28s cubic-bezier(.2,.8,.2,1)') : 'none';
    n.style.transform = `translateX(${dx}px)${calm ? '' : ` rotate(${tilt(dx)}deg)`}`;
    const w = n.offsetWidth * 0.4;
    if (likeStamp.current) likeStamp.current.style.opacity = String(Math.max(0, Math.min(1, dx / w)));
    if (passStamp.current) passStamp.current.style.opacity = String(Math.max(0, Math.min(1, -dx / w)));
  }

  async function commit(like: boolean) {
    if (!top || leaving || busy) return;
    setLeaving(true);
    if (like) { popHeart(likeBtn.current); play('like'); }
    const calm = prefersReducedMotion();
    if (calm && el.current) { el.current.style.transition = 'opacity .12s ease-out'; el.current.style.opacity = '0'; }
    else paint((like ? 1 : -1) * (window.innerWidth + 200), true);
    const ok = await onDecide(top, like);
    if (el.current) el.current.style.opacity = '';
    if (!ok) paint(0, true);                // save failed: bring the card back
    setLeaving(false);
    requestAnimationFrame(() => paint(0, false));
  }

  function onDown(e: React.PointerEvent) {
    if (leaving || busy) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, dx: 0, moved: false, id: e.pointerId, lx: e.clientX, lt: e.timeStamp, v: 0 };
  }
  function onMove(e: React.PointerEvent) {
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    d.dx = e.clientX - d.x;
    const dt = e.timeStamp - d.lt;
    if (dt > 0) { d.v = 0.7 * ((e.clientX - d.lx) / dt) + 0.3 * d.v; d.lx = e.clientX; d.lt = e.timeStamp; } // smoothed speed
    if (Math.abs(d.dx) > 6) d.moved = true;
    if (d.moved) paint(follow(d.dx, el.current?.offsetWidth ?? 360), false);
  }
  function onUp(e: React.PointerEvent) {
    const d = drag.current; drag.current = null;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved) { if (top) { markOrigin(el.current); router.push(`/people/${top.id}`); } return; }
    const still = e.timeStamp - d.lt > 80;  // finger paused before lifting: not a flick
    const v = verdict(d.dx, still ? 0 : d.v, el.current?.offsetWidth ?? 360);
    if (v) commit(v === 'like'); else paint(0, true);
  }

  // Desktop: ← pass, → like. Ignored while typing or when a sheet is open.
  const keyRef = useRef(commit); keyRef.current = commit;
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || t?.closest('input, textarea, select, [contenteditable], [role=dialog]')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); keyRef.current(true); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); keyRef.current(false); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!top) return null;
  const topPhoto = top.photo_paths[0] ? urls[top.photo_paths[0]] : undefined;
  const nextPhoto = next?.photo_paths[0] ? urls[next.photo_paths[0]] : undefined;
  const label = overlapLabel(top);
  return (
    <div className="deck">
      <div className="deck-stack">
        {next && (
          <div className="swipe-card behind" aria-hidden="true" style={{ background: TONES[(next.first_name.length + 2) % TONES.length] }}>
            {nextPhoto && <img src={nextPhoto} alt="" />}
          </div>
        )}
        <div ref={el} key={top.id} className="swipe-card" style={{ background: TONES[top.first_name.length % TONES.length] }}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { drag.current = null; paint(0, true); }}
          role="group" aria-roledescription="profile card" aria-label={`${top.first_name}, ${top.age}. Swipe right to like, left to pass, or tap to open.`}>
          {topPhoto ? <img src={topPhoto} alt={`Photo of ${top.first_name}`} draggable={false} />
            : <span className="swipe-ini" aria-hidden="true">{top.first_name.charAt(0).toUpperCase()}</span>}
          {top.verified && <span className="badge">Work checked</span>}
          <div ref={likeStamp} className="stamp like" aria-hidden="true">LIKE</div>
          <div ref={passStamp} className="stamp pass" aria-hidden="true">PASS</div>
          <div className="swipe-info">
            {label ? <span className="overlap">{label}</span> : <span className="overlap off-route">Not on your route yet</span>}
            <div className="swipe-name" aria-label={`${top.first_name}, ${top.age}`}>{top.first_name}<span className="swipe-age">{top.age}</span></div>
            <div className="swipe-role">{roleLine(top.role_title, top.role_category)}</div>
            {top.home_city && <div className="swipe-home">Based in {top.home_city}</div>}
          </div>
        </div>
      </div>
      <div className="actions">
        <button className="round" aria-label={`Pass on ${top.first_name}`} disabled={busy || leaving} onClick={() => commit(false)}><IconX /></button>
        <button className="round info" aria-label={`Open ${top.first_name}'s profile`} onClick={() => { markOrigin(el.current); router.push(`/people/${top.id}`); }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 11v6M12 7.5v.01" /><circle cx="12" cy="12" r="9.5" /></svg>
        </button>
        <button ref={likeBtn} className="round like" aria-label={`Like ${top.first_name}`} disabled={busy || leaving} onClick={() => commit(true)}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-8-5.2-8-11.2A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.8C20 15.8 12 21 12 21z" /></svg>
        </button>
      </div>
    </div>
  );
}
