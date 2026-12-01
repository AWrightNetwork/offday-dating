'use client';
/* eslint-disable @next/next/no-img-element */
import { useState } from 'react';
import type { Card } from '@/lib/format';
import { fmtDate } from '@/lib/format';
import { overlapTag, roleLine, daysUntil, inDays } from '@/lib/overlap';
import { usePhotoUrls } from './usePhotoUrls';

const TONES = ['#9fb0f5', '#f2b9a0', '#9fd1bb', '#e3d4f7', '#f5d98f'];

/** Full, scrolling profile: photos alternate with what people say about themselves. */
export default function ProfileView({ card }: { card: Card }) {
  const urls = usePhotoUrls(card.photo_paths);
  const photos = card.photo_paths.map((p) => urls[p]).filter(Boolean) as string[];
  const tone = TONES[card.first_name.length % TONES.length];
  const [allDates, setAllDates] = useState(false);
  const role = roleLine(card.role_title, card.role_category);
  const dates = allDates ? card.shared : card.shared.slice(0, 3);
  const Photo = ({ i, tall }: { i: number; tall?: boolean }) => (
    <div className={tall ? 'pv-photo hero' : 'pv-photo'} style={{ background: tone }}>
      {photos[i] ? <img src={photos[i]} alt={`Photo ${i + 1} of ${card.first_name}`} /> : <span>{card.first_name.charAt(0)}</span>}
      {i === 0 && card.verified && <span className="badge">Verified</span>}
    </div>
  );
  return (
    <article className="pv">
      <Photo i={0} tall />
      <h1 className="pv-name">{card.first_name}, {card.age}</h1>
      {card.shared.length > 0 ? (
        <section className="pv-cross" aria-label="Where you cross paths">
          <div className="pv-k">{card.shared.length === 1 ? 'WHERE YOU CROSS PATHS' : `YOU CROSS PATHS ${card.shared.length} TIMES`}</div>
          {dates.map((s) => {
            const tag = overlapTag(s.my_day, s.their_day);
            return (
              <div className="pv-stop" key={s.date}>
                <div><b>{s.city}</b><small>{fmtDate(s.date)} · {inDays(daysUntil(s.date))}</small></div>
                <span className={tag.on ? 'tag on' : 'tag'}>{tag.text}</span>
              </div>
            );
          })}
          {card.shared.length > 3 && !allDates && (
            <button type="button" className="pv-more" onClick={() => setAllDates(true)}>+{card.shared.length - 3} more</button>
          )}
        </section>
      ) : (
        <p className="pv-noroute">Not on your route yet</p>
      )}
      <div className="pv-chips">
        {role && <span>{role}</span>}
        {card.home_city && <span>{card.home_city}</span>}
        <span>Here for: {card.mode === 'date' ? 'Dating' : card.mode === 'crew' ? 'Friends' : 'Dating and friends'}</span>
      </div>
      {card.bio && <section className="pv-prompt"><small>My perfect off day</small><p>{card.bio}</p></section>}
      {photos.slice(1).map((_, k) => <Photo key={k} i={k + 1} />)}
    </article>
  );
}
