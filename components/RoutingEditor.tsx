'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useReference, cityLabel } from './useReference';
import { fmtDate, localToday, DAY_LABEL } from '@/lib/format';
import { IconX } from './icons';
import PasteSchedule from './PasteSchedule';

type Stop = { id: string; stop_date: string; city_id: number; day_type: 'show' | 'off' | 'travel' };

export default function RoutingEditor({ uid }: { uid: string }) {
  const { cities } = useReference();
  const [stops, setStops] = useState<Stop[]>([]);
  const [d, setD] = useState(''); const [c, setC] = useState(''); const [t, setT] = useState<Stop['day_type']>('show');
  const [err, setErr] = useState('');
  const [past, setPast] = useState(false);
  const load = () => createClient().from('stops').select('id, stop_date, city_id, day_type').order('stop_date').then(({ data }) => setStops((data ?? []) as Stop[]));
  useEffect(() => { load(); }, []);
  const name = (id: number) => { const x = cities.find((k) => k.id === id); return x ? cityLabel(x) : '…'; };

  async function add(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    const { error } = await createClient().from('stops').insert({ user_id: uid, stop_date: d, city_id: Number(c), day_type: t });
    if (error) return setErr(error.code === '23505' ? 'You already have a stop on that date. Change it below.' : 'Could not add that stop.');
    setC(''); load();
  }
  async function update(s: Stop, patch: Partial<Stop>) {
    setStops((list) => list.map((x) => (x.id === s.id ? { ...x, ...patch } : x)));
    const { error } = await createClient().from('stops').update(patch).eq('id', s.id);
    if (error) { setErr('Could not save that change.'); load(); }
  }
  async function remove(s: Stop) { await createClient().from('stops').delete().eq('id', s.id); load(); }

  const today = localToday();
  const shown = stops.filter((s) => past || s.stop_date >= today);
  return (
    <>
      <PasteSchedule uid={uid} existing={stops.map((s) => s.stop_date)} onDone={load} />
      <p className="meta" style={{ margin: '8px 0 14px' }}>Or add dates one at a time below.</p>
      {err && <div className="note warn" role="alert">{err}</div>}
      {shown.length === 0 && <p className="meta">No upcoming dates yet.</p>}
      {shown.map((s) => (
        <div className="stop" key={s.id}>
          <span className="d">{fmtDate(s.stop_date)}</span>
          <span className="c">
            <label className="sr" htmlFor={`c-${s.id}`}>City</label>
            <select id={`c-${s.id}`} value={s.city_id} onChange={(e) => update(s, { city_id: Number(e.target.value) })} style={{ width: '100%', border: 0, background: 'transparent', fontWeight: 600 }}>
              {cities.map((k) => <option key={k.id} value={k.id}>{cityLabel(k)}</option>)}
            </select>
            <label className="sr" htmlFor={`t-${s.id}`}>Day type</label>
            <select id={`t-${s.id}`} value={s.day_type} onChange={(e) => update(s, { day_type: e.target.value as Stop['day_type'] })} style={{ border: 0, background: 'transparent', color: 'var(--mute)', fontSize: 13 }}>
              {Object.entries(DAY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </span>
          <button className="x" aria-label={`Remove ${name(s.city_id)} on ${fmtDate(s.stop_date)}`} onClick={() => remove(s)}><IconX /></button>
        </div>
      ))}
      {stops.length > shown.length && <button className="btn small ghost" onClick={() => setPast(true)}>Show past dates</button>}
      <form onSubmit={add} style={{ marginTop: 12 }}>
        <div className="row">
          <label className="field" htmlFor="sd"><span>Date</span><input id="sd" type="date" required min={today} value={d} onChange={(e) => setD(e.target.value)} /></label>
          <label className="field" htmlFor="sc"><span>City</span>
            <select id="sc" required value={c} onChange={(e) => setC(e.target.value)}>
              <option value="">Choose</option>{cities.map((k) => <option key={k.id} value={k.id}>{cityLabel(k)}</option>)}
            </select>
          </label>
          <label className="field" htmlFor="st"><span>Day</span>
            <select id="st" value={t} onChange={(e) => setT(e.target.value as Stop['day_type'])}>
              {Object.entries(DAY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
        </div>
        <button className="btn ghost">+ Add stop</button>
        <p className="meta" style={{ marginTop: 8 }}>Your travel schedule is private. Others only ever see the days you share a city with them.</p>
      </form>
    </>
  );
}
