'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import Avatar from '@/components/Avatar';
import { usePhotoUrls } from '@/components/usePhotoUrls';
import { DAY_LABEL, localToday } from '@/lib/format';

type Person = {
  id: string; first_name: string; role_title: string | null; their_day: string; photo: string | null;
  match_id: string | null; is_local: boolean; crossings: number; tier: 0 | 1 | 2;
};
type Stop = {
  stop_date: string; city_name: string; region: string | null; country: string; my_day: string;
  is_home: boolean; people: Person[];
};
type Filter = 'all' | 'off' | 'matches';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const parts = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return { y, m, d, wd: WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] }; };
const daysFrom = (iso: string) => Math.round((Date.UTC(...(iso.split('-').map(Number) as [number, number, number])) - Date.UTC(...(localToday().split('-').map(Number) as [number, number, number]))) / 864e5);
const inDays = (n: number) => (n <= 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`);
const regionName = (() => {
  let dn: Intl.DisplayNames | null = null;
  try { dn = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { /* older browsers */ }
  return (s: Stop) => (s.country === 'US' || s.country === 'CA' ? s.region ?? s.country : dn?.of(s.country) ?? s.country);
})();
const tierTag = (p: Person, myDay: string) =>
  p.tier === 0 ? { t: 'Both off', cls: 'on' } : p.their_day === 'off' ? { t: 'They’re off', cls: '' }
    : myDay === 'off' ? { t: 'You’re off', cls: '' } : { t: DAY_LABEL[p.their_day] ?? 'Working', cls: 'muted' };

export default function Crossroads() {
  const [stops, setStops] = useState<Stop[] | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const sb = createClient();
    sb.rpc('crossroads').then(({ data, error: e }) => {
      if (e) setError('Could not load Crossroads.'); else setStops((data ?? []) as Stop[]);
    });
    sb.rpc('mark_crossroads_read'); // opening Crossroads clears its alert
  }, []);

  const urls = usePhotoUrls((stops ?? []).flatMap((s) => s.people.map((p) => p.photo)));

  const shown = useMemo(() => (stops ?? []).map((s) => ({
    ...s,
    people: s.people.filter((p) => filter === 'all' || (filter === 'off' ? p.tier < 2 : !!p.match_id)),
  })).filter((s) => s.people.length > 0), [stops, filter]);

  const stats = useMemo(() => {
    const all = stops ?? [];
    const withPeople = all.filter((s) => s.people.length);
    return {
      dates: all.length,
      crossroads: withPeople.length,
      bothOff: all.reduce((n, s) => n + s.people.filter((p) => p.tier === 0).length, 0),
      empty: all.length - withPeople.length,
    };
  }, [stops]);

  const next = shown[0];
  let lastMonth = '';

  return (
    <>
      <h1>Crossroads</h1>
      <p className="sub">Your route, and who&apos;s on it.</p>
      {error && <div className="note warn" role="alert">{error}</div>}

      {stops === null ? <p className="meta">Loading…</p> : stops.length === 0 ? (
        <div className="empty"><b>Add your schedule</b>Upload a tour routing, call sheet or itinerary, and you&apos;ll see who lands in the same city on the same day.
          <div style={{ marginTop: 14 }}><Link className="btn small" href="/me#schedule">Add your dates</Link></div></div>
      ) : (
        <>
          {next ? (
            <a className="xr-hero" href={`#d-${next.stop_date}`}>
              <div className="xr-k">NEXT CROSSROADS</div>
              <div className="xr-city">{next.city_name}</div>
              <div className="xr-when">{parts(next.stop_date).wd}, {MONTHS[parts(next.stop_date).m - 1].slice(0, 3)} {parts(next.stop_date).d} · {inDays(daysFrom(next.stop_date))}</div>
              <div className="xr-row">
                <span className="xr-stack">
                  {next.people.slice(0, 4).map((p) => <Avatar key={p.id} name={p.first_name} url={p.photo ? urls[p.photo] : undefined} size={30} />)}
                </span>
                <span>
                  {next.people.length} {next.people.length === 1 ? 'person' : 'people'}
                  {next.people.some((p) => p.tier === 0) && ` · ${next.people.filter((p) => p.tier === 0).length} both off`}
                </span>
              </div>
            </a>
          ) : (
            <div className="xr-hero quiet">
              <div className="xr-k">NO CROSSROADS YET</div>
              <div className="xr-when">You have {stats.dates} {stats.dates === 1 ? 'date' : 'dates'} ahead. We&apos;ll let you know when someone lands on one.</div>
            </div>
          )}

          <div className="xr-stats">
            <div><b>{stats.dates}</b><small>Dates ahead</small></div>
            <div><b>{stats.crossroads}</b><small>Crossroads</small></div>
            <div><b>{stats.bothOff}</b><small>Both off</small></div>
          </div>

          <div className="seg" role="group" aria-label="Show">
            {([['all', 'Everyone'], ['off', 'Off days'], ['matches', 'Matches']] as [Filter, string][]).map(([k, label]) => (
              <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>
            ))}
          </div>

          {shown.length === 0 && stats.crossroads > 0 && (
            <p className="meta" style={{ textAlign: 'center', margin: '24px 0' }}>
              {filter === 'off' ? 'No off-day overlaps yet.' : 'None of your matches cross your route yet.'}
            </p>
          )}

          {shown.map((s) => {
            const p = parts(s.stop_date);
            const month = `${MONTHS[p.m - 1]} ${p.y}`;
            const head = month !== lastMonth ? (lastMonth = month) : null;
            const many = s.people.length > 4 && !open[s.stop_date];
            return (
              <div key={s.stop_date}>
                {head && <div className="xr-month">{head}</div>}
                <section className="xr-stop" id={`d-${s.stop_date}`}>
                  <div className="xr-date"><small>{p.wd}</small><b>{p.d}</b></div>
                  <div className="xr-body">
                    <div className="xr-place">
                      <b>{s.city_name}</b><small>{regionName(s)}</small>
                      <span className={`daytag ${s.my_day === 'off' ? 'off' : ''}`}>You: {DAY_LABEL[s.my_day]}</span>
                      {s.is_home && <span className="daytag">Home</span>}
                    </div>
                    <ul className="xr-people">
                      {(many ? s.people.slice(0, 4) : s.people).map((x) => {
                        const tag = tierTag(x, s.my_day);
                        return (
                          <li key={x.id}>
                            <Link href={x.match_id ? `/matches/${x.match_id}` : `/people/${x.id}`}>
                              <Avatar name={x.first_name} url={x.photo ? urls[x.photo] : undefined} size={40} />
                              <span className="xr-who">
                                <b>{x.first_name}{x.match_id && <em>Matched</em>}</b>
                                <small>{x.role_title || 'On Off Day'}</small>
                                {(x.crossings > 1 || x.is_local) && (
                                  <small className="xr-extra">
                                    {[x.crossings > 1 ? `You cross ${x.crossings} times` : null, x.is_local ? 'Lives here' : null].filter(Boolean).join(' · ')}
                                  </small>
                                )}
                              </span>
                              <span className={`xr-tag ${tag.cls}`}>{tag.t}</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                    {many && <button className="xr-more" onClick={() => setOpen({ ...open, [s.stop_date]: true })}>Show {s.people.length - 4} more</button>}
                  </div>
                </section>
              </div>
            );
          })}

          {stats.empty > 0 && filter === 'all' && (
            <p className="meta xr-foot">
              {stats.empty} more {stats.empty === 1 ? 'date has' : 'dates have'} nobody yet. They fill in as more people add their schedules.{' '}
              <Link href="/me#schedule">Edit your dates</Link>
            </p>
          )}
        </>
      )}
    </>
  );
}

