'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import Avatar from '@/components/Avatar';
import { usePhotoUrls } from '@/components/usePhotoUrls';
import { fmtDate, DAY_LABEL } from '@/lib/format';

type Person = { id: string; first_name: string; their_day: string; photo: string | null };
type Stop = { stop_date: string; city_name: string; my_day: string; people: Person[] };

export default function Crossroads() {
  const [stops, setStops] = useState<Stop[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    createClient().rpc('crossroads').then(({ data, error: e }) => {
      if (e) setError('Could not load Crossroads.'); else setStops((data ?? []) as Stop[]);
    });
  }, []);
  const urls = usePhotoUrls((stops ?? []).flatMap((s) => s.people.map((p) => p.photo)));
  return (
    <>
      <h1>Crossroads</h1>
      <p className="sub">Who will be in the same city on the same day as you.</p>
      {error && <div className="note warn" role="alert">{error}</div>}
      {stops === null ? <p className="meta">Loading…</p> : stops.length === 0 ? (
        <div className="empty"><b>No upcoming dates</b>Add your travel dates in Me to see who you&apos;ll cross paths with.
          <div style={{ marginTop: 14 }}><Link className="btn small" href="/me#schedule">Add dates</Link></div></div>
      ) : stops.map((s) => (
        <div className="stopcard" key={s.stop_date}>
          <div className="when">{fmtDate(s.stop_date)}<span className={`daytag ${s.my_day === 'off' ? 'off' : ''}`}>{DAY_LABEL[s.my_day]}</span></div>
          <div className="city">{s.city_name}</div>
          {s.people.length ? (
            <div className="faces">
              {s.people.map((p) => (
                <Link key={p.id} className="face" href={`/people/${p.id}`}>
                  <Avatar name={p.first_name} url={p.photo ? urls[p.photo] : undefined} size={32} />
                  {p.first_name}<span className={`daytag ${p.their_day === 'off' ? 'off' : ''}`}>{DAY_LABEL[p.their_day]}</span>
                </Link>
              ))}
            </div>
          ) : <div className="meta" style={{ marginTop: 6 }}>No one else yet</div>}
        </div>
      ))}
    </>
  );
}
