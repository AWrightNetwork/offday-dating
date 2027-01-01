'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { cityLabel } from './useReference';
import CityPicker from './CityPicker';
import { fmtDate, localToday, DAY_LABEL } from '@/lib/format';
import { IconX } from './icons';
import PasteSchedule from './PasteSchedule';

type Stop = { id: string; stop_date: string; city_id: number; day_type: 'show' | 'off' | 'travel'; city?: { name: string; region: string | null; country: string } | null };

/** member: an approved member, who can open Crossroads. Applicants (setup, in review) get a line about what happens
 *  once they're in instead of a link that would send them back to the waiting page (31 Dec). */
export default function RoutingEditor({ uid, member = false }: { uid: string; member?: boolean }) {
  const [stops, setStops] = useState<Stop[]>([]);
  const [d, setD] = useState(''); const [c, setC] = useState<number | null>(null); const [t, setT] = useState<Stop['day_type']>('show');
  const [err, setErr] = useState('');
  const [past, setPast] = useState(false);
  const load = () => createClient().from('stops').select('id, stop_date, city_id, day_type, city:cities(name, region, country)').order('stop_date').then(({ data }) => setStops((data ?? []) as unknown as Stop[]));
  useEffect(() => { load(); }, []);
  const name = (s: Stop) => (s.city ? cityLabel(s.city) : '…');

  async function add(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    const { error } = await createClient().from('stops').insert({ user_id: uid, stop_date: d, city_id: c, day_type: t });
    if (error) return setErr(error.code === '23505' ? 'You already have a stop on that date. Change it below.' : 'Could not add that stop.');
    setC(null); load();
  }
  async function update(s: Stop, patch: Partial<Stop>) {
    setStops((list) => list.map((x) => (x.id === s.id ? { ...x, ...patch } : x)));
    const { error } = await createClient().from('stops').update(patch).eq('id', s.id);
    if (error) setErr('Could not save that change.');
    if (error || patch.city_id) load();
  }
  async function remove(s: Stop) { await createClient().from('stops').delete().eq('id', s.id); load(); }

  const today = localToday();
  const shown = stops.filter((s) => past || s.stop_date >= today);
  // Group consecutive days in the same city under one header, the same way Crossroads shows them
  const nextDay = (iso: string) => { const [y, m, dd] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd + 1)).toISOString().slice(0, 10); };
  const groups: { key: string; title: string; stops: Stop[] }[] = [];
  for (const s of shown) {
    const g = groups[groups.length - 1];
    const prev = g?.stops[g.stops.length - 1];
    if (g && prev && prev.city_id === s.city_id && nextDay(prev.stop_date) === s.stop_date) g.stops.push(s);
    else groups.push({ key: s.id, title: name(s), stops: [s] });
  }
  return (
    <>
      <PasteSchedule uid={uid} existing={stops.map((s) => s.stop_date)} onDone={load} />
      <p className="meta" style={{ margin: '8px 0 14px' }}>Or add dates one at a time below.</p>
      {err && <div className="note warn" role="alert">{err}</div>}
      {shown.length === 0 && <p className="meta">No upcoming dates yet.</p>}
      {groups.map((g) => (
        <div className="stop-run" key={g.key}>
          <div className="stop-run-h"><b>{g.title}</b><small>{g.stops.length === 1 ? fmtDate(g.stops[0].stop_date) : `${fmtDate(g.stops[0].stop_date)} – ${fmtDate(g.stops[g.stops.length - 1].stop_date)} · ${g.stops.length} days`}</small></div>
          {g.stops.map((s) => (
        <div className="stop" key={s.id}>
          <span className="d">{fmtDate(s.stop_date)}</span>
          <span className="c">
            <CityPicker compact label={`City on ${fmtDate(s.stop_date)}`} value={s.city_id} onChange={(id) => id && update(s, { city_id: id })} />
            <label className="sr" htmlFor={`t-${s.id}`}>Day type</label>
            <select id={`t-${s.id}`} value={s.day_type} onChange={(e) => update(s, { day_type: e.target.value as Stop['day_type'] })} style={{ border: 0, background: 'transparent', color: 'var(--mute)', fontSize: 13 }}>
              {Object.entries(DAY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </span>
          <button className="x" aria-label={`Remove ${name(s)} on ${fmtDate(s.stop_date)}`} onClick={() => remove(s)}><IconX /></button>
        </div>
          ))}
        </div>
      ))}
      {shown.length > 0 && (member
        ? <p className="meta" style={{ margin: '4px 0 10px' }}><Link href="/crossroads">See who crosses your route →</Link></p>
        : <p className="meta" style={{ margin: '4px 0 10px' }}>Once you&apos;re in, Crossroads shows who crosses your route.</p>)}
      {stops.length > shown.length && <button className="btn small ghost" onClick={() => setPast(true)}>Show past dates</button>}
      <form onSubmit={add} style={{ marginTop: 12 }}>
        <div className="row">
          <label className="field" htmlFor="sd"><span>Date</span><input id="sd" type="date" required min={today} value={d} onChange={(e) => setD(e.target.value)} /></label>
          <CityPicker label="City" value={c} onChange={setC} required />
          <label className="field" htmlFor="st"><span>Day</span>
            <select id="st" value={t} onChange={(e) => setT(e.target.value as Stop['day_type'])}>
              {Object.entries(DAY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
        </div>
        <button className="btn ghost" disabled={!c || !d}>+ Add stop</button>
        <p className="meta" style={{ marginTop: 8 }}>Your travel schedule is private. Others only ever see the days you share a city with them.</p>
      </form>
    </>
  );
}
