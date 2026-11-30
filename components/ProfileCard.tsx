'use client';
import type { Card } from '@/lib/format';
import { fmtDate, DAY_LABEL } from '@/lib/format';
import { usePhotoUrls } from './usePhotoUrls';

export default function ProfileCard({ card, children }: { card: Card; children?: React.ReactNode }) {
  const urls = usePhotoUrls(card.photo_paths.slice(0, 1));
  const main = card.photo_paths[0] ? urls[card.photo_paths[0]] : undefined;
  const next = card.shared[0];
  return (
    <div className="card">
      <div className="photo">
        {main ? <img src={main} alt={`Photo of ${card.first_name}`} /> : <span className="ini">{card.first_name.charAt(0).toUpperCase()}</span>}
        {card.verified && <span className="badge">Verified crew</span>}
        {next && <span className="chip">Same city · {fmtDate(next.date)}{card.shared.length > 1 ? ` +${card.shared.length - 1}` : ''}</span>}
      </div>
      <div className="body">
        <p className="name">{card.first_name}, {card.age}</p>
        <div className="meta">{[card.role_title || card.role_category, card.home_city && `Home base ${card.home_city}`].filter(Boolean).join(' · ')}</div>
        {card.shared.length > 0 ? (
          <div className="strip">
            {card.shared.slice(0, 6).map((s) => (
              <span key={s.date} className="day">{fmtDate(s.date)} · {s.city} · {DAY_LABEL[s.their_day] ?? ''}</span>
            ))}
          </div>
        ) : <div className="meta" style={{ marginTop: 10 }}>No shared cities yet</div>}
        {card.bio && <p className="bio"><b>My perfect off day</b>{card.bio}</p>}
        {children}
      </div>
    </div>
  );
}
