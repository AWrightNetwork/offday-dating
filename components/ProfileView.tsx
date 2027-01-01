'use client';
import { YES_TO } from '@/lib/yesTo';
import { offDayQuoteSize } from '@/lib/offDay';
import { useState } from 'react';
import Link from 'next/link';
import type { Card } from '@/lib/format';
import { dayParts, fmtDate } from '@/lib/format';
import { overlapTag, roleLine } from '@/lib/overlap';
import { usePhotoUrls } from './usePhotoUrls';
import { usePhotoFailed } from './usePhotoFailed';

const TONES = ['#46557c', '#6b5a4e', '#4f6458', '#5a6488', '#7a5a6e'];
const LIGHT = ['#d6d2c9', '#cfd3de', '#d9d4cc'];

/** Immersive, photo-led profile (stage 4, approved 19 Dec): the first photo with the name on it, where you cross
 *  paths, their perfect off day, further photos edge to edge, then work. */
// Say yes to (development, 1 Jan 2027): `yes` lists their picks, shared ones highlighted.
export default function ProfileView({ card, preview = false, yes }: { card: Card; preview?: boolean; yes?: { theirs: string[]; shared: string[] } | null }) {
  const urls = usePhotoUrls(card.photo_paths);
  const { shown, watch } = usePhotoFailed();
  // A photo that fails to load drops out: the next one moves up, or the letter shows (as with no photos).
  const photos = card.photo_paths.map((p) => urls[p]).filter(shown);
  const tone = TONES[card.first_name.length % TONES.length];
  const [allDates, setAllDates] = useState(false);
  const role = roleLine(card.role_title, card.role_category);
  const dates = allDates ? card.shared : card.shared.slice(0, 3);
  const first = card.shared[0];
  const firstTag = first ? overlapTag(first.my_day, first.their_day) : null;
  const name = card.first_name;
  return (
    <article className="pv">
      <div className="pv-hero" style={{ background: tone }}>
        {photos[0] ? <img src={photos[0]} alt={`Photo 1 of ${name}`} {...watch(photos[0])} /> : <span className="pv-ini" aria-hidden="true">{name.charAt(0)}</span>}
        <div className="pv-hero-text">
          <div className="pv-hero-chips">
            {firstTag?.on && <span className="pv-chip-blue">Both off · {fmtDate(first!.date)}</span>}
            {card.verified && <span className="pv-chip-green">Work checked</span>}
          </div>
          <h1 className="pv-name">{name} <span>{card.age}</span></h1>
          {(role || card.home_city) && <p className="pv-role">{[role, card.home_city ? `based in ${card.home_city}` : ''].filter(Boolean).join(' · ')}</p>}
        </div>
      </div>

      {card.shared.length > 0 ? (
        <section className="pv-cross" aria-label="Where you cross paths">
          <div className="pv-k">{card.shared.length === 1 ? 'WHERE YOU CROSS PATHS' : `YOU CROSS PATHS ${card.shared.length} TIMES`}</div>
          {dates.map((s) => {
            const tag = overlapTag(s.my_day, s.their_day);
            const p = dayParts(s.date);
            return (
              <Link className="pv-stop" key={s.date} href={`/day/${s.date}`} aria-label={`${s.city}, ${fmtDate(s.date)}, ${tag.text}. Open the day`}>
                <span className="pv-when"><small>{p.dow}</small><b>{p.day}</b></span>
                <span className="pv-where"><b>{s.city}</b><small className={tag.on ? 'on' : ''}>{tag.text}</small></span>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8a8d9c" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
              </Link>
            );
          })}
          {card.shared.length > 3 && !allDates && (
            <button type="button" className="pv-more" onClick={() => setAllDates(true)}>+{card.shared.length - 3} more</button>
          )}
          <p className="pv-lock">Only the days you share are shown, to both of you.</p>
        </section>
      ) : preview ? (
        <section className="pv-preview-note"><div className="pv-k">WHERE YOU CROSS PATHS</div><p>Each member sees only the days you’re both in the same city. Your full schedule is never shown.</p></section>
      ) : (
        <p className="pv-noroute">Not on your route yet</p>
      )}

      {card.bio && (
        <section className="pv-bio">
          <div className="pv-k">{name.toUpperCase()}’S PERFECT OFF DAY</div>
          <p style={{ fontSize: offDayQuoteSize(card.bio)[0], lineHeight: `${offDayQuoteSize(card.bio)[1]}px` }}>“{card.bio}”</p>
        </section>
      )}
      {yes && yes.theirs.length > 0 && (
        <section className="pv-yes" aria-label={`${name} says yes to`}>
          <div className="pv-k">{name.toUpperCase()} SAYS YES TO</div>
          <div className="yes-list">{YES_TO.filter((x) => yes.theirs.includes(x.key)).map((x) => (
            <span key={x.key} className={yes.shared.includes(x.key) ? 'shared' : undefined}>{yes.shared.includes(x.key) ? '✓ ' : ''}{x.label}</span>))}</div>
        </section>
      )}

      {photos.slice(1).map((src, k) => (
        <div className="pv-photo" key={k} style={{ background: LIGHT[k % LIGHT.length] }}><img src={src} alt={`Photo ${k + 2} of ${name}`} {...watch(src)} /></div>
      ))}

      {role && (
        <section className="pv-work">
          <div className="pv-k">WORK</div>
          <div className="pv-work-row">
            {card.verified && <span className="pv-check" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg></span>}
            <div><b>{role}</b>{card.verified && <small>Work checked by the Off Day team</small>}</div>
          </div>
          <small>Tour and company names stay private unless {name} shares them.</small>
        </section>
      )}
    </article>
  );
}
