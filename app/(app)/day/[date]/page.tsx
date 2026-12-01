'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import Avatar from '@/components/Avatar';
import MatchScreen from '@/components/MatchScreen';
import PrivacyLine from '@/components/PrivacyLine';
import Sheet from '@/components/Sheet';
import { usePhotoUrls } from '@/components/usePhotoUrls';
import { DAY_LABEL, fmtDate } from '@/lib/format';
import { limitMessage } from '@/lib/errors';
import { overlapTag, daysUntil, inDays } from '@/lib/overlap';
import { type Plan, when, what, shareText } from '@/lib/plans';
import { freeShareText } from '@/lib/starters';
import type { RunStop } from '@/lib/cityRuns';

type MyStop = { id: string; stop_date: string; day_type: string; note: string | null; city: { name: string; region: string | null; country: string } | null };
type MatchRow = { match_id: string; first_name: string };
const HEART = <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-8-5.2-8-11.2A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.8C20 15.8 12 21 12 21z" /></svg>;
const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** My Off Day: one page for one date in your route. Who's there, your plans, a private note, and safety. */
export default function Day() {
  const { date } = useParams<{ date: string }>();
  const [stop, setStop] = useState<MyStop | null | undefined>(undefined);
  const [people, setPeople] = useState<RunStop['people']>([]);
  const [plans, setPlans] = useState<(Plan & { name: string })[]>([]);
  const [liked, setLiked] = useState<Set<string>>(new Set());
  const [note, setNote] = useState(''); const [saved, setSaved] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [match, setMatch] = useState<{ id: string; name: string; city?: string } | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [sWhen, setSWhen] = useState(''); const [sWhere, setSWhere] = useState(''); const [sWho, setSWho] = useState('');

  useEffect(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { setStop(null); return; }
    const sb = createClient();
    sb.from('stops').select('id, stop_date, day_type, note, city:cities(name, region, country)').eq('stop_date', date).maybeSingle()
      .then(({ data }) => { setStop((data as unknown as MyStop) ?? null); setNote((data as MyStop | null)?.note ?? ''); });
    sb.rpc('crossroads').then(({ data }) => setPeople(((data ?? []) as RunStop[]).find((s) => s.stop_date === date)?.people ?? []));
    sb.from('likes').select('likee_id').then(({ data }) => setLiked(new Set((data ?? []).map((l) => l.likee_id as string))));
    Promise.all([
      sb.rpc('my_matches'),
      sb.from('plans').select('*, city:cities(name, region, country)').eq('plan_date', date).in('status', ['proposed', 'accepted']),
    ]).then(([{ data: ms }, { data: ps }]) => {
      const names = new Map(((ms ?? []) as MatchRow[]).map((m) => [m.match_id, m.first_name]));
      setPlans(((ps ?? []) as Plan[]).filter((p) => names.has(p.match_id)).map((p) => ({ ...p, name: names.get(p.match_id)! }))
        .sort((a, b) => Number(b.status === 'accepted') - Number(a.status === 'accepted')));
    });
  }, [date]);

  const urls = usePhotoUrls(people.map((p) => p.photo));

  async function like(id: string, name: string) {
    setBusy(id); setErr('');
    const { data, error } = await createClient().rpc('like_member', { target: id });
    setBusy(null);
    if (error) { setErr(limitMessage(error) ?? 'That like did not save. Try again.'); return; }
    setLiked((s) => new Set(s).add(id));
    if (data) { setMatch({ id: data as string, name, city: stop?.city?.name }); setPeople((l) => l.map((p) => (p.id === id ? { ...p, match_id: data as string } : p))); }
  }
  async function saveNote() {
    if (!stop) return;
    const { error } = await createClient().from('stops').update({ note: note.trim() || null }).eq('id', stop.id);
    setSaved(error ? 'Could not save. Try again.' : 'Saved. Only you can see this.');
  }
  async function shareOut(text: string) {
    try { if (navigator.share) { await navigator.share({ text }); return; } } catch { return; }
    window.location.href = `sms:?&body=${encodeURIComponent(text)}`;
  }

  if (stop === undefined) return <p className="meta">Loading…</p>;
  if (stop === null) return (
    <div className="empty"><b>This date isn&apos;t on your route</b>Add it to your schedule to see who&apos;s there.
      <div style={{ marginTop: 14 }}><Link className="btn small" href="/me#schedule">Edit my route</Link></div></div>
  );

  const [y, m, d] = date.split('-').map(Number);
  const weekday = WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  const city = stop.city?.name ?? 'your city';
  const off = stop.day_type === 'off';
  const accepted = plans.find((p) => p.status === 'accepted');
  const n = daysUntil(date);

  return (
    <>
      <Link href="/crossroads" className="back-link">← Crossroads</Link>
      <div className="day-hero">
        <div className="xr-k">{n < 0 ? 'PAST' : inDays(n).toUpperCase()} · YOU&apos;RE {off ? 'OFF' : (DAY_LABEL[stop.day_type] ?? '').toUpperCase()}</div>
        <h1>Your {off ? 'off day' : (DAY_LABEL[stop.day_type] ?? 'day').toLowerCase()} in {city}</h1>
        <div className="sub" style={{ marginBottom: 0 }}>{weekday}, {fmtDate(date)}</div>
      </div>
      <PrivacyLine />
      {err && <div className="note warn" role="alert">{err}</div>}

      <h2>Who&apos;s there ({people.length})</h2>
      {people.length === 0 ? (
        <p className="meta">Nobody else on Off Day is in {city} this day yet. We&apos;ll let you know when someone lands here.</p>
      ) : (
        <ul className="xr-people day-people">
          {people.map((x) => {
            const tag = overlapTag(stop.day_type, x.their_day);
            return (
              <li key={x.id}>
                <Link className="xr-person" href={x.match_id ? `/matches/${x.match_id}` : `/people/${x.id}`}>
                  <span className={x.match_id ? 'xr-ring' : ''}><Avatar name={x.first_name} url={x.photo ? urls[x.photo] : undefined} size={46} /></span>
                  <span className="xr-who">
                    <b>{x.first_name}{x.match_id && <em>Matched</em>}</b>
                    <small>{x.role_title || 'On Off Day'}{x.is_local ? ' · Lives here' : ''}</small>
                    <span className={`xr-tag ${tag.on ? 'on' : ''}`}>{tag.text}</span>
                  </span>
                </Link>
                {x.match_id ? (
                  <Link className="xr-act msg" href={`/matches/${x.match_id}`} aria-label={`Message ${x.first_name}`}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z" /></svg>
                  </Link>
                ) : liked.has(x.id) ? (
                  <span className="xr-act done" role="img" aria-label={`You liked ${x.first_name}`}>{HEART}</span>
                ) : (
                  <button type="button" className="xr-act like" disabled={busy === x.id} aria-label={`Like ${x.first_name}`} onClick={() => like(x.id, x.first_name)}>{HEART}</button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <h2>Your plans</h2>
      {plans.length === 0 ? (
        <p className="meta">No plans for this day yet. Plans you make in a chat show up here.</p>
      ) : plans.map((p) => (
        <Link key={p.id} href={`/matches/${p.match_id}`} className="day-plan">
          <div><b>{what(p)}</b><small>With {p.name} · {when(p)}</small></div>
          <span className={`xr-tag ${p.status === 'accepted' ? 'on' : ''}`}>{p.status === 'accepted' ? 'Confirmed' : 'Proposed'}</span>
        </Link>
      ))}

      <h2>Note to self</h2>
      <label className="field" htmlFor="daynote"><span className="sr-only">Private note for this day</span>
        <textarea id="daynote" maxLength={500} value={note} placeholder="Hotel, lobby call, load-out time, places you want to try…"
          onChange={(e) => { setNote(e.target.value); setSaved(''); }} onBlur={saveNote} />
        <small>{saved || 'Only you can see this note.'}</small></label>

      <h2>Safety</h2>
      <div className="day-safety">
        <button type="button" className="btn ghost" onClick={() => (accepted ? shareOut(shareText(accepted, accepted.name)) : setShareOpen(true))}>Share My Date</button>
        <a className="btn danger" href="tel:911">Call 911</a>
      </div>
      <p className="meta">Share My Date sends where you&apos;ll be to a friend from your own phone. Nothing goes to Off Day or the person you&apos;re meeting.</p>

      <Sheet open={shareOpen} onClose={() => setShareOpen(false)} title="Share My Date">
        <form onSubmit={(e) => { e.preventDefault(); setShareOpen(false); shareOut(freeShareText(sWho.trim() || 'someone', sWhen || `${weekday}`, sWhere)); }}>
          <label className="field" htmlFor="dw"><span>Who you&apos;re meeting (first name)</span><input id="dw" maxLength={40} value={sWho} onChange={(e) => setSWho(e.target.value)} /></label>
          <label className="field" htmlFor="dt"><span>When</span><input id="dt" maxLength={60} placeholder={`${weekday}, 7pm`} value={sWhen} onChange={(e) => setSWhen(e.target.value)} /></label>
          <label className="field" htmlFor="dp"><span>Where</span><input id="dp" maxLength={80} placeholder="Name of the place" value={sWhere} onChange={(e) => setSWhere(e.target.value)} /></label>
          <button className="btn">Choose who to send it to</button>
        </form>
      </Sheet>
      {match && <MatchScreen name={match.name} city={match.city} matchId={match.id} onClose={() => setMatch(null)} />}
    </>
  );
}
