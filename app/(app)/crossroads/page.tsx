'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import Avatar from '@/components/Avatar';
import MatchScreen from '@/components/MatchScreen';
import PrivacyLine from '@/components/PrivacyLine';
import { usePhotoUrls } from '@/components/usePhotoUrls';
import { DAY_LABEL } from '@/lib/format';
import { limitMessage } from '@/lib/errors';
import { overlapTag, daysUntil, inDays } from '@/lib/overlap';
import { cityRuns, runDates, heroLine, type RunStop, type CityRun } from '@/lib/cityRuns';

type Filter = 'all' | 'off' | 'matches';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const regionName = (() => {
  let dn: Intl.DisplayNames | null = null;
  try { dn = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { /* older browsers */ }
  return (r: { region: string | null; country: string }) => (r.country === 'US' || r.country === 'CA' ? r.region ?? r.country : dn?.of(r.country) ?? r.country);
})();
const dayName = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };
const short = (s: string) => (s.length > 11 ? s.split(/[\s-]/)[0] : s);
const HEART = <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-8-5.2-8-11.2A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.8C20 15.8 12 21 12 21z" /></svg>;

export default function Crossroads() {
  const [stops, setStops] = useState<RunStop[] | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [liked, setLiked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [match, setMatch] = useState<{ id: string; name: string; city?: string } | null>(null);

  useEffect(() => {
    const sb = createClient();
    sb.rpc('crossroads').then(({ data, error: e }) => {
      if (e) setError('Could not load Crossroads.'); else setStops((data ?? []) as RunStop[]);
    });
    sb.from('likes').select('likee_id').then(({ data }) => setLiked(new Set((data ?? []).map((l) => l.likee_id as string))));
    sb.rpc('mark_crossroads_read'); // opening Crossroads clears its alert
  }, []);

  const urls = usePhotoUrls((stops ?? []).flatMap((s) => s.people.map((p) => p.photo)));
  const runs = useMemo(() => cityRuns(stops ?? []), [stops]);
  const shown = useMemo(() => runs.map((r) => ({
    ...r, people: r.people.filter((p) => filter === 'all' || (filter === 'off' ? p.tier < 2 : !!p.match_id)),
  })).filter((r) => r.people.length > 0), [runs, filter]);
  const next = runs.find((r) => r.people.length > 0);
  const empty = runs.filter((r) => r.people.length === 0).length;

  async function like(personId: string, name: string, city: string) {
    setBusy(personId); setError('');
    const { data, error: e } = await createClient().rpc('like_member', { target: personId });
    setBusy(null);
    if (e) { setError(limitMessage(e) ?? 'That like did not save. Try again.'); return; }
    setLiked((s) => new Set(s).add(personId));
    if (data) {
      setMatch({ id: data as string, name, city });
      setStops((list) => (list ?? []).map((s) => ({ ...s, people: s.people.map((p) => (p.id === personId ? { ...p, match_id: data as string } : p)) })));
    }
  }

  const jump = (key: string) => document.getElementById(`run-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  let lastMonth = '';

  return (
    <>
      <div className="xr-head">
        <div><h1>Crossroads</h1><PrivacyLine /></div>
        <Link className="btn small ghost" href="/me#schedule">Edit my route</Link>
      </div>
      {error && <div className="note warn" role="alert">{error}</div>}

      {stops === null ? <p className="meta">Loading…</p> : stops.length === 0 ? (
        <div className="empty"><b>Add your schedule</b>Upload a tour routing, call sheet or itinerary, and you&apos;ll see who lands in the same city on the same day.
          <div style={{ marginTop: 14 }}><Link className="btn small" href="/me#schedule">Add your dates</Link></div></div>
      ) : (
        <>
          <nav className="route" aria-label="Your route">
            {runs.map((r) => (
              <button key={r.key} type="button" className={`route-stop${r.people.length ? ' has' : ''}${next && r.key === next.key ? ' next' : ''}`}
                onClick={() => r.people.length && jump(r.key)} aria-label={`${r.city_name}, ${runDates(r)}, ${r.people.length} ${r.people.length === 1 ? 'person' : 'people'}`}>
                <span className="dot">{r.people.length || ''}</span>
                <b>{short(r.city_name)}</b><small>{runDates(r)}</small>
              </button>
            ))}
          </nav>

          {next ? (
            <section className="xr-hero">
              <div className="xr-k">YOUR NEXT CROSSROADS · {inDays(daysUntil(next.start)).toUpperCase()}</div>
              <div className="xr-city">{next.city_name}, {runDates(next)}</div>
              <div className="xr-faces">
                {next.people.slice(0, 4).map((p) => <Avatar key={p.id} name={p.first_name} url={p.photo ? urls[p.photo] : undefined} size={56} />)}
                {next.people.length > 4 && <span className="xr-plus">+{next.people.length - 4}</span>}
              </div>
              <p className="xr-line">{heroLine(next)}</p>
              <button type="button" className="btn xr-cta" onClick={() => jump(next.key)}>
                {next.people.some((p) => p.their_day === 'off') ? 'See who’s off with you' : 'See who’s there'}
              </button>
            </section>
          ) : (
            <div className="xr-hero quiet">
              <div className="xr-k">NO CROSSROADS YET</div>
              <div className="xr-when">You have {runs.length} {runs.length === 1 ? 'stop' : 'stops'} ahead. We&apos;ll let you know when someone lands on one.</div>
            </div>
          )}

          <div className="seg" role="group" aria-label="Show">
            {([['all', 'Everyone'], ['off', 'Off days'], ['matches', 'Matches']] as [Filter, string][]).map(([k, label]) => (
              <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>
            ))}
          </div>

          {shown.length === 0 && next && (
            <p className="meta" style={{ textAlign: 'center', margin: '24px 0' }}>
              {filter === 'off' ? 'No off-day overlaps yet.' : 'None of your matches cross your route yet.'}
            </p>
          )}

          {shown.map((r: CityRun) => {
            const [y, m] = r.start.split('-').map(Number);
            const month = `${MONTHS[m - 1]} ${y}`;
            const head = month !== lastMonth ? (lastMonth = month) : null;
            const many = r.people.length > 4 && !open[r.key];
            const kinds = r.days.map((d) => (d.my_day === 'off' ? 'off' : d.my_day === 'show' ? 'working' : 'traveling')).filter((v, i, a) => a.indexOf(v) === i);
            return (
              <div key={r.key}>
                {head && <div className="xr-month">{head}</div>}
                <section className="xr-stop" id={`run-${r.key}`}>
                  <div className="xr-body">
                    <div className="xr-place">
                      <b>{r.city_name}</b><small>{regionName(r)} · {runDates(r)}</small>
                      <span className={`daytag ${r.days.some((d) => d.my_day === 'off') ? 'off' : ''}`}>
                        You: {kinds.length > 1 ? kinds.join(', then ') : DAY_LABEL[r.days[0].my_day]}
                      </span>
                      {r.is_home && <span className="daytag">Home</span>}
                      <div>{r.days.map((d) => (
                        <Link key={d.date} className="xr-open" style={{ marginRight: 12 }} href={`/day/${d.date}`}>
                          {r.days.length === 1 ? 'Open this day →' : `Open ${dayName(d.date)} ${Number(d.date.slice(8))} →`}
                        </Link>))}</div>
                    </div>
                    <ul className="xr-people">
                      {(many ? r.people.slice(0, 4) : r.people).map((x) => {
                        const tag = overlapTag(x.my_day, x.their_day);
                        const when = r.days.length > 1 ? `${dayName(x.date)}: ` : '';
                        return (
                          <li key={x.id}>
                            <Link className="xr-person" href={x.match_id ? `/matches/${x.match_id}` : `/people/${x.id}`}>
                              <span className={x.match_id ? 'xr-ring' : ''}><Avatar name={x.first_name} url={x.photo ? urls[x.photo] : undefined} size={46} /></span>
                              <span className="xr-who">
                                <b>{x.first_name}{x.match_id && <em>Matched</em>}</b>
                                <small>{x.role_title || 'On Off Day'}</small>
                                {(x.crossings > 1 || x.is_local) && (
                                  <small className="xr-extra">
                                    {[x.crossings > 1 ? `You cross ${x.crossings} times` : null, x.is_local ? 'Lives here' : null].filter(Boolean).join(' · ')}
                                  </small>
                                )}
                                <span className={`xr-tag ${tag.on ? 'on' : ''}`}>{when}{tag.text}</span>
                              </span>
                            </Link>
                            {x.match_id ? (
                              <Link className="xr-act msg" href={`/matches/${x.match_id}`} aria-label={`Message ${x.first_name}`}>
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z" /></svg>
                              </Link>
                            ) : liked.has(x.id) ? (
                              <span className="xr-act done" role="img" aria-label={`You liked ${x.first_name}`} title="Liked">{HEART}</span>
                            ) : (
                              <button type="button" className="xr-act like" disabled={busy === x.id} aria-label={`Like ${x.first_name}`} onClick={() => like(x.id, x.first_name, r.city_name)}>{HEART}</button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    {many && <button className="xr-more" onClick={() => setOpen({ ...open, [r.key]: true })}>Show {r.people.length - 4} more</button>}
                  </div>
                </section>
              </div>
            );
          })}

          {empty > 0 && filter === 'all' && (
            <p className="meta xr-foot">
              {empty} more {empty === 1 ? 'stop has' : 'stops have'} nobody yet. They fill in as more people add their schedules.{' '}
              <Link href="/me#schedule">Edit my route</Link>
            </p>
          )}
        </>
      )}
      {match && <MatchScreen name={match.name} city={match.city} matchId={match.id} onClose={() => setMatch(null)} />}
    </>
  );
}
