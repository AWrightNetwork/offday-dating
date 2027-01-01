'use client';
/* eslint-disable @next/next/no-img-element */
import { offDayOk } from '@/lib/offDay';
import Link from 'next/link';
import { usePhotoUrls } from './usePhotoUrls';
import { usePhotoFailed } from './usePhotoFailed';
import { roleLine } from '@/lib/overlap';
import type { Card } from '@/lib/format';

type Stop = { stop_date: string; day_type: string; city: string };
const SHORT = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); const dt = new Date(Date.UTC(y, m - 1, d));
  return `${['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][dt.getUTCDay()]}, ${['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][m - 1]} ${d}`; };
const KIND: Record<string, string> = { off: 'Off day', show: 'Work day', travel: 'Travel day' };

/** You, at the top of Me (stage 5): your main photo with your name, Preview, Edit profile and your next travel days. */
export default function MeHero({ card, stops }: { card: Card; stops: Stop[] }) {
  const urls = usePhotoUrls(card.photo_paths.slice(0, 1));
  const photo = card.photo_paths[0] ? urls[card.photo_paths[0]] : undefined;
  const role = roleLine(card.role_title, card.role_category);
  const { shown, watch } = usePhotoFailed();
  return (
    <section className="me-you" aria-label="You">
      <div className="me-hero">
        {shown(photo) ? <img src={photo} alt="Your main photo" {...watch(photo)} /> : <span className="pv-ini" aria-hidden="true">{card.first_name.charAt(0)}</span>}
        <Link href="/me/preview" className="me-preview">Preview</Link>
        <div className="me-hero-text">
          <div className="me-name">{card.first_name} <span>{card.age}</span></div>
          {(role || card.home_city) && <div className="me-role">{[role, card.home_city].filter(Boolean).join(' · ')}</div>}
          {card.verified && <span className="pv-chip-green me-check">Work checked</span>}
        </div>
      </div>
      <a className="btn" href="/me/profile">Edit profile</a>
      {/* Members who joined before the written prompt was required (31 Dec): a gentle nudge, nothing blocked. */}
      {!offDayOk(card.bio) && <a className="me-nudge" href="/me/profile#bio"><b>Add your perfect off day</b>
        It’s the first thing people read on your profile, and the easiest thing for them to message you about.<br /><span>Write yours</span></a>}
      <div className="me-sched">
        <div className="me-sched-head"><span className="pv-k">MY TRAVEL SCHEDULE</span><a href="/me/travel">Edit</a></div>
        {stops.length === 0 ? <p className="meta">No dates coming up. Add where you’ll be.</p> : stops.map((s) => (
          <div className="me-stop" key={s.stop_date}><small>{SHORT(s.stop_date)}</small><b>{s.city}</b><span className={s.day_type === 'off' ? 'on' : ''}>{KIND[s.day_type] ?? ''}</span></div>
        ))}
        <p className="pv-lock">Private. Others only see the days you share a city with them.</p>
      </div>
    </section>
  );
}
