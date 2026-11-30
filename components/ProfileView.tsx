'use client';
/* eslint-disable @next/next/no-img-element */
import type { Card } from '@/lib/format';
import { fmtDate } from '@/lib/format';
import { usePhotoUrls } from './usePhotoUrls';

const TONES = ['#9fb0f5', '#f2b9a0', '#9fd1bb', '#e3d4f7', '#f5d98f'];
const dayTag = (s: Card['shared'][number]) =>
  s.my_day === 'off' && s.their_day === 'off' ? { t: 'Both off', on: true }
    : s.their_day === 'off' ? { t: 'They’re off', on: false } : s.my_day === 'off' ? { t: 'You’re off', on: false } : { t: 'Show days', on: false };

/** Full, scrolling profile: photos alternate with what people say about themselves. */
export default function ProfileView({ card }: { card: Card }) {
  const urls = usePhotoUrls(card.photo_paths);
  const photos = card.photo_paths.map((p) => urls[p]).filter(Boolean) as string[];
  const tone = TONES[card.first_name.length % TONES.length];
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
      <div className="pv-chips">
        {card.role_title && <span>{card.role_title}</span>}
        {card.role_category && <span>{card.role_category}</span>}
        {card.home_city && <span>{card.home_city}</span>}
        <span>Here for: {card.mode === 'date' ? 'Dating' : card.mode === 'crew' ? 'Industry friends' : 'Dating and friends'}</span>
      </div>
      {card.shared.length > 0 && (
        <section className="pv-cross">
          <div className="pv-k">WHERE YOU CROSS PATHS</div>
          {card.shared.slice(0, 6).map((s) => {
            const tag = dayTag(s);
            return (
              <div className="pv-stop" key={s.date}>
                <div><b>{s.city}</b><small>{fmtDate(s.date)}</small></div>
                <span className={tag.on ? 'tag on' : 'tag'}>{tag.t}</span>
              </div>
            );
          })}
        </section>
      )}
      {card.bio && <section className="pv-prompt"><small>My perfect off day</small><p>{card.bio}</p></section>}
      {photos.slice(1).map((_, k) => <Photo key={k} i={k + 1} />)}
    </article>
  );
}
