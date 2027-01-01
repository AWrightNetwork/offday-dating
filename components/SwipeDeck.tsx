'use client';
import { yesLabel } from '@/lib/yesTo';
import { useEffect, useRef, useState } from 'react';
import { play } from '@/lib/feedback';
import { useRouter } from 'next/navigation';
import type { Card } from '@/lib/format';
import { cardOverlap, overlapTag, roleLine } from '@/lib/overlap';
import { fmtDate } from '@/lib/format';
import { isSmallScreen, layerFor, photoFit, stepPhoto } from '@/lib/discoverPhoto';
import { usePhotoUrls } from './usePhotoUrls';
import { usePhotoFailed } from './usePhotoFailed';
import { IconX } from './icons';
import { prefersReducedMotion, popHeart, markOrigin } from '@/lib/motion';
import { follow, verdict, tilt } from '@/lib/swipe';

const TONES = ['#46557c', '#6b5a4e', '#4f6458', '#5a6488', '#7a5a6e'];

export function overlapLabel(c: Card) {
  const o = cardOverlap(c.shared);
  return o ? `${o.lead}${o.more ? ` · +${o.more} more` : ''}` : null;
}

/** Full-screen Discover (approved 19 Dec): drag or flick right to like, left to pass; tap the photo's right side for the
 *  next photo, its left side to go back; Full profile opens the profile. Arrow keys like and pass on desktop. */
export default function SwipeDeck({ cards, shared = {}, onDecide, busy }: {
  cards: Card[]; shared?: Record<string, string[]>; busy: boolean; onDecide: (card: Card, like: boolean) => Promise<boolean>;
}) {
  const router = useRouter();
  const top = cards[0];
  const next = cards[1];
  const urls = usePhotoUrls([...(top?.photo_paths ?? []), next?.photo_paths[0]]);
  const [at, setAt] = useState<{ id?: string; i: number }>({ i: 0 });     // which photo of the top card is showing
  const { shown, watch } = usePhotoFailed();                              // a photo that fails shows the letter
  const [shapes, setShapes] = useState<Record<string, number>>({});        // width / height, read from each image as it loads
  const [small, setSmall] = useState(false);
  useEffect(() => { const on = () => setSmall(isSmallScreen(window.innerHeight)); on(); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, []);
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
    if (!d.moved) {   // a tap: step through the photos
      if (top && el.current) { const r = el.current.getBoundingClientRect(); setAt({ id: top.id, i: stepPhoto(at.id === top.id ? at.i : 0, top.photo_paths.length, e.clientX - r.left, r.width) }); }
      return;
    }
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
  const paths = top.photo_paths;
  const i = at.id === top.id ? Math.min(at.i, Math.max(0, paths.length - 1)) : 0;
  const label = overlapLabel(top);
  const layer = layerFor(i, top.shared.length > 0);
  const role = roleLine(top.role_title, top.role_category);
  const nShared = small ? 1 : 2;
  const photo = (uri: string | undefined, tone: string, initial: string, alt: string) => {
    if (!shown(uri)) return <div className="dz-photo" style={{ background: tone }}><span className="swipe-ini" aria-hidden="true">{initial}</span></div>;
    const fit = shapes[uri] ? photoFit(shapes[uri], 1) : 'fill';
    return (
      <div className={`dz-photo ${fit === 'card' ? 'is-card' : ''}`} style={{ background: fit === 'card' ? '#141a2e' : tone }}>
        <img src={uri} alt={alt} draggable={false} {...watch(uri)} onLoad={(e) => { const im = e.currentTarget; if (im.naturalWidth) setShapes((m) => ({ ...m, [uri]: im.naturalWidth / im.naturalHeight })); }} />
      </div>
    );
  };
  return (
    <div className={`deck dz ${small ? 'small' : ''}`}>
      {next && <div className="swipe-card behind" aria-hidden="true">{photo(next.photo_paths[0] ? urls[next.photo_paths[0]] : undefined, TONES[next.first_name.length % TONES.length], next.first_name.charAt(0), '')}</div>}
      <div ref={el} key={top.id} className="swipe-card"
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { drag.current = null; paint(0, true); }}
        role="group" aria-roledescription="profile card" aria-label={`${top.first_name}, ${top.age}. Photo ${i + 1} of ${Math.max(1, paths.length)}. Swipe right to like, left to pass.`}>
        {photo(paths[i] ? urls[paths[i]] : undefined, TONES[top.first_name.length % TONES.length], top.first_name.charAt(0).toUpperCase(), `Photo ${i + 1} of ${top.first_name}`)}
        <div className="dz-fade-top" aria-hidden="true" /><div className="dz-fade" aria-hidden="true" />
        {paths.length > 1 && <div className="dz-bars" aria-hidden="true">{paths.map((_, k) => <span key={k} className={k === i ? 'on' : ''} />)}</div>}
        <div ref={likeStamp} className="stamp like" aria-hidden="true">LIKE</div>
        <div ref={passStamp} className="stamp pass" aria-hidden="true">PASS</div>
        <div className="dz-words">
          {layer === 'identity' ? <>
            <div className="dz-chips">
              {label ? <span className="overlap">{label}</span> : <span className="overlap off-route">Not on your route yet</span>}
              {top.verified && <span className="dz-green">Work checked</span>}
            </div>
            <div className="swipe-name" aria-label={`${top.first_name}, ${top.age}`}>{top.first_name}<span className="swipe-age">{top.age}</span></div>
            {(role || top.home_city) && <div className="swipe-role">{[role, top.home_city ? `based in ${top.home_city}` : ''].filter(Boolean).join(' · ')}</div>}
            {shared[top.id]?.length ? <div className="dz-yes" aria-label={`You both say yes to ${shared[top.id].map(yesLabel).join(', ')}`}>
              <b>YOU BOTH</b>{shared[top.id].slice(0, 2).map((k) => <span key={k}>{yesLabel(k)}</span>)}{shared[top.id].length > 2 && <span>+{shared[top.id].length - 2}</span>}</div> : null}
            {top.bio && <><div className="dz-k">{top.first_name.toUpperCase()}’S PERFECT OFF DAY</div><p className="dz-quote">“{top.bio}”</p></>}
          </> : <>
            <div className="dz-name2">{top.first_name} <span>{top.age}{label && layer === 'name' ? ` · ${label}` : ''}</span></div>
            {layer === 'cross' && <div className="dz-glass">
              <div className="dz-k">WHERE YOU CROSS PATHS</div>
              {top.shared.slice(0, nShared).map((d) => { const t = overlapTag(d.my_day, d.their_day); return (
                <div className="dz-cross" key={d.date}><span><b>{d.city}</b> · {fmtDate(d.date)}</span><span className={t.on ? 'on' : ''}>{t.on ? 'Both off' : t.text}</span></div>); })}
              {top.shared.length > nShared && <div className="dz-more">+{top.shared.length - nShared} more</div>}
            </div>}
          </>}
        </div>
      </div>
      <div className="dz-actions">
        <button className="round" aria-label={`Pass on ${top.first_name}`} disabled={busy || leaving} onClick={() => commit(false)}><IconX /></button>
        <button className="dz-full" aria-label={`Open ${top.first_name}'s profile`} onClick={() => { markOrigin(el.current); router.push(`/people/${top.id}`); }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg>Full profile
        </button>
        <button ref={likeBtn} className="round like" aria-label={`Like ${top.first_name}`} disabled={busy || leaving} onClick={() => commit(true)}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-8-5.2-8-11.2A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.8C20 15.8 12 21 12 21z" /></svg>
        </button>
      </div>
    </div>
  );
}
