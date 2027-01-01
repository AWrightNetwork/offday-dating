'use client';
import { sharedPicks } from '@/lib/yesToFetch';
import { crossroadsIdea } from '@/lib/yesTo';
import { regionLine } from '@/lib/cityLabel';
import BreakCard, { useSnoozed } from '@/components/BreakCard';
import Link from 'next/link';
import Skeleton from '@/components/Skeleton';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import Avatar from '@/components/Avatar';
import MatchScreen from '@/components/MatchScreen';
import { prefersReducedMotion } from '@/lib/motion';
import PersonRow from '@/components/PersonRow';
import PrivacyLine from '@/components/PrivacyLine';
import { usePhotoUrls } from '@/components/usePhotoUrls';
import { DAY_LABEL } from '@/lib/format';
import { limitMessage } from '@/lib/errors';
import { overlapTag, dateline, DAY_IDEAS } from '@/lib/overlap';
import { anyBothOff, filterRuns, FILTER_HINT, offOn, cityRuns, runDates, stripDates, heroLine, type RunStop, type CityRun } from '@/lib/cityRuns';

const FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const fullDay = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return FULL[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };

type Filter = 'all' | 'off' | 'matches';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dayName = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };

export default function Crossroads() {
  const [snoozed, setSnoozed] = useSnoozed();
  const [stops, setStops] = useState<RunStop[] | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [liked, setLiked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [match, setMatch] = useState<{ id: string; name: string; city?: string; date?: string; myDay?: string; theirDay?: string; photo?: string } | null>(null);
  const [sharedBy, setSharedBy] = useState<Record<string, string[]>>({});

  useEffect(() => {
    const sb = createClient();
    sb.rpc('crossroads').then(({ data, error: e }) => {
      sharedPicks(sb, [...new Set(((data ?? []) as { id: string }[]).map((x) => x.id))]).then(setSharedBy);   // Say yes to (development)
      if (e) setError('Could not load Crossroads.'); else setStops((data ?? []) as RunStop[]);
    });
    sb.from('likes').select('likee_id').then(({ data }) => setLiked(new Set((data ?? []).map((l) => l.likee_id as string))));
    sb.rpc('mark_crossroads_read'); // opening Crossroads clears its alert
  }, []);

  const urls = usePhotoUrls((stops ?? []).flatMap((s) => s.people.map((p) => p.photo)));
  const runs = useMemo(() => cityRuns(stops ?? []), [stops]);
  const shown = useMemo(() => filterRuns(runs, filter), [runs, filter]);
  const next = runs.find((r) => r.people.length > 0);
  const empty = runs.filter((r) => r.people.length === 0).length;

  async function like(personId: string, name: string, city: string, date?: string, myDay?: string, theirDay?: string, photo?: string) {
    setBusy(personId); setError('');
    const { data, error: e } = await createClient().rpc('like_member', { target: personId });
    setBusy(null);
    if (e) { setError(limitMessage(e) ?? 'That like did not save. Try again.'); return; }
    setLiked((s) => new Set(s).add(personId));
    if (data) {
      setMatch({ id: data as string, name, city, date, myDay, theirDay, photo });
      setStops((list) => (list ?? []).map((s) => ({ ...s, people: s.people.map((p) => (p.id === personId ? { ...p, match_id: data as string } : p)) })));
    }
  }

  // The route dot travels to the stop you tap (300 ms), then the list scrolls to that city.
  const routeRef = useRef<HTMLElement>(null);
  const trav = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<string | null>(null);
  const placeDot = useCallback((key: string | undefined, animate: boolean) => {
    const nav = routeRef.current, dot = trav.current; if (!nav || !dot || !key) return;
    const stop = nav.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"] .dot`); if (!stop) return;
    const x = stop.offsetLeft + stop.parentElement!.offsetLeft + stop.offsetWidth / 2 - 18;
    dot.style.transition = animate && !prefersReducedMotion() ? 'transform 300ms cubic-bezier(.2,0,0,1)' : 'none';
    dot.style.transform = `translateX(${x}px)`; dot.style.opacity = '1';
  }, []);
  useEffect(() => { if (!at) placeDot(next?.key, false); }, [next?.key, at, placeDot]);
  const jump = (key: string) => {
    const calm = prefersReducedMotion();
    setAt(key); placeDot(key, true);
    setTimeout(() => document.getElementById(`run-${key}`)?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }), calm ? 0 : 300);
  };
  let lastMonth = '';

  if (snoozed) return <BreakCard where="Crossroads" onEnded={() => setSnoozed(false)} />;
  return (
    <>
      <div className="xr-head">
        <div><h1>Crossroads</h1><PrivacyLine /></div>
        <Link className="btn small ghost" href="/me/travel">Edit my route</Link>
      </div>
      {error && <div className="note warn" role="alert">{error}</div>}

      {stops === null ? <Skeleton kind="rows" /> : stops.length === 0 ? (
        <div className="empty"><b>Add your schedule</b>Upload a tour routing, call sheet or itinerary, and you&apos;ll see who lands in the same city on the same day.
          <div style={{ marginTop: 14 }}><Link className="btn small" href="/me/travel">Add your dates</Link></div></div>
      ) : (
        <>
          <nav ref={routeRef} className="route" aria-label="Your route">
            <span ref={trav} className="route-trav" aria-hidden="true" />
            {runs.map((r) => (
              <button key={r.key} data-key={r.key} type="button" className={`route-stop${r.people.length ? ' has' : ''}${next && r.key === next.key ? ' next' : ''}`}
                onClick={() => r.people.length && jump(r.key)} aria-label={`${r.city_name}, ${runDates(r)}, ${r.people.length} ${r.people.length === 1 ? 'person' : 'people'}`}>
                <span className="dot">{r.people.length || ''}</span>
                <b>{r.city_name}</b><small>{stripDates(r)}</small>
              </button>
            ))}
          </nav>

          {next ? (
            <section className="xr-hero">
              {/* Editorial hero (approved 18 Dec): dateline, the city as the headline, who's there, one action. */}
              <div className="xr-k">{dateline(next.start)}</div>
              <h2 className="xr-city">{next.city_name}</h2>
              <p className="xr-line">{heroLine(next)}</p>
              <div className="xr-faces">
                {next.people.slice(0, 4).map((p) => <Avatar key={p.id} name={p.first_name} url={p.photo ? urls[p.photo] : undefined} size={52} />)}
                {next.people.length > 4 && <span className="xr-plus">+{next.people.length - 4}</span>}
              </div>
              <button type="button" className="btn xr-cta" onClick={() => jump(next.key)}>
                {anyBothOff(next) ? 'See who’s off with you' : 'See who’s there'}
              </button>
              {/* The whole card opens the day; the ideas are words, not buttons (Aubrey, 19 Dec). */}
              <Link className="xr-idea" href={`/day/${next.start}`}>
                <span className="xr-idea-head">
                  <span className="xr-label">YOUR {fullDay(next.start).toUpperCase()} IN {next.city_name.toUpperCase()}</span>
                  <span className="xr-open">Open the day →</span>
                </span>
                {offOn(next, next.start) && <span className="xr-ideas">{DAY_IDEAS.join(' · ')}</span>}
                <span className="meta">Keep first meetups somewhere public.</span>
              </Link>
            </section>
          ) : (
            <div className="xr-hero quiet">
              <div className="xr-k">NO CROSSROADS YET</div>
              <p className="xr-line">You have {runs.length} {runs.length === 1 ? 'stop' : 'stops'} ahead. We&apos;ll let you know when someone lands on one.</p>
            </div>
          )}

          <div className="seg" role="group" aria-label="Show">
            {([['all', 'Everyone'], ['off', 'Off days'], ['matches', 'Matches']] as [Filter, string][]).map(([k, label]) => (
              <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>
            ))}
          </div>
          <p className="meta xr-hint" aria-live="polite">{FILTER_HINT[filter]}</p>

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
                      <b>{r.city_name}</b><small>{regionLine(r)} · {runDates(r)}</small>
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
                      {(many ? r.people.slice(0, 4) : r.people).map((x) => (
                        <PersonRow key={x.id} person={x} photoUrl={x.photo ? urls[x.photo] : undefined} subtitle={x.role_title || 'Travels for work'}
                          extra={x.crossings > 1 || x.is_local ? [x.crossings > 1 ? `You cross ${x.crossings} times` : null, x.is_local ? 'Lives here' : null].filter(Boolean).join(' · ') : null}
                          idea={crossroadsIdea(sharedBy[x.id], r.city_name, x.date)}
                          tag={{ ...overlapTag(x.my_day, x.their_day), text: `${r.days.length > 1 ? `${dayName(x.date)}: ` : ''}${overlapTag(x.my_day, x.their_day).text}` }}
                          liked={liked.has(x.id)} busy={busy === x.id} onLike={() => like(x.id, x.first_name, r.city_name, x.date, x.my_day, x.their_day, x.photo ? urls[x.photo] : undefined)} />
                      ))}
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
              <Link href="/me/travel">Edit my route</Link>
            </p>
          )}
        </>
      )}
      {match && <MatchScreen name={match.name} city={match.city} date={match.date} myDay={match.myDay} theirDay={match.theirDay} photo={match.photo} matchId={match.id} onClose={() => setMatch(null)} />}
    </>
  );
}
