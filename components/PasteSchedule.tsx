'use client';
import { useEffect, useMemo, useState } from 'react';
import Sheet from './Sheet';
import { createClient } from '@/lib/supabase/client';
import { useReference } from './useReference';
import CityPicker from './CityPicker';
import { parseSchedule, type DayType } from '@/lib/parseSchedule';
import { fmtDate, localToday, DAY_LABEL } from '@/lib/format';
import { readScheduleFile } from '@/lib/readScheduleFile';

type Row = { date: string; cityId: number | null; dayType: DayType; raw: string; place: string; keep: boolean };

/** Paste a day sheet, itinerary or routing; review what was found; add it all at once. */
export default function PasteSchedule({ uid, existing, onDone }: { uid: string; existing: string[]; onDone: () => void }) {
  const { cities } = useReference(true);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [edits, setEdits] = useState<Record<string, Partial<Row>>>({});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [reading, setReading] = useState('');
  const [guesses, setGuesses] = useState<Record<string, number>>({});
  const today = localToday();

  const parsed = useMemo(() => {
    if (!text.trim() || !cities.length) return [];
    return parseSchedule(text, cities, today).filter((l) => l.date && l.date >= today);
  }, [text, cities, today]);

  // Places the phone couldn't match (smaller cities, suburbs): ask the server's world list.
  useEffect(() => {
    const places = parsed.filter((l) => !l.cityId && l.place).map((l) => l.place);
    if (!places.length) return;
    let live = true;
    const t = setTimeout(() => createClient().rpc('guess_cities', { places }).then(({ data }) => {
      if (!live || !data) return;
      const byPlace = new Map((data as { place: string; id: number }[]).map((g) => [g.place, g.id]));
      const next: Record<string, number> = {};
      for (const l of parsed) { const id = !l.cityId ? byPlace.get(l.place) : undefined; if (id) next[l.date!] = id; }
      setGuesses(next);
    }), 400);
    return () => { live = false; clearTimeout(t); };
  }, [parsed]);

  const rows: Row[] = parsed.map((l) => {
    const cityId = l.cityId ?? guesses[l.date!] ?? null;
    return { date: l.date!, cityId, dayType: l.dayType, raw: l.raw, place: l.place, keep: !!cityId, ...edits[l.date!] };
  });
  const ready = rows.filter((r) => r.keep && r.cityId);
  const edit = (date: string, patch: Partial<Row>) => setEdits((e) => ({ ...e, [date]: { ...e[date], ...patch } }));

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    setMsg(''); setReading(`Reading ${f.name}…`);
    try { setEdits({}); setGuesses({}); setText(await readScheduleFile(f)); setReading(`Read ${f.name}. Check the dates below.`); }
    catch (err) { setReading(''); setMsg(err instanceof Error ? err.message : 'Could not read that file.'); }
  }

  async function save() {
    setSaving(true); setMsg('');
    const { error } = await createClient().from('stops').upsert(
      ready.map((r) => ({ user_id: uid, stop_date: r.date, city_id: r.cityId, day_type: r.dayType })),
      { onConflict: 'user_id,stop_date' });
    setSaving(false);
    if (error) return setMsg('Could not add those dates. Try again.');
    setOpen(false); setText(''); setEdits({}); onDone();
  }

  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)}>Paste a whole schedule</button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Add your whole schedule" tall>
        <h2 style={{ marginTop: 0 }}>Add your whole schedule</h2>
        <p className="meta" style={{ marginTop: -6 }}>Upload or paste a day sheet, itinerary, call sheet or routing. We&apos;ll find the dates and cities. Nothing is saved until you tap Add.</p>
        <label className="upload" htmlFor="sched-file">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg>
          <span><b>Upload a file</b><small>PDF, .txt or .csv · read on your device, never uploaded</small></span>
          <input id="sched-file" type="file" accept=".pdf,.txt,.csv,.tsv,application/pdf,text/plain,text/csv" onChange={onFile} />
        </label>
        {reading && <p className="meta" role="status">{reading}</p>}
        <label className="field" htmlFor="paste"><span>Or paste it here</span>
          <textarea id="paste" value={text} onChange={(e) => setText(e.target.value)} style={{ height: 120, fontSize: 14 }}
            placeholder={'Fri Dec 4 — Ball Arena, Denver CO\n12/5 OFF Denver\nDec 7 Kansas City, MO'} />
        </label>
        {text.trim() && (
          <>
            <div className="meta" style={{ fontWeight: 800, letterSpacing: '.04em' }}>
              {rows.length ? `WE FOUND ${rows.length} UPCOMING DATE${rows.length === 1 ? '' : 'S'}` : 'NO UPCOMING DATES FOUND YET'}
            </div>
            <div className="parsed">
              {rows.map((r) => (
                <div key={r.date} className={r.cityId ? 'prow' : 'prow need'}>
                  <input type="checkbox" aria-label={`Include ${fmtDate(r.date)}`} checked={r.keep} onChange={(e) => edit(r.date, { keep: e.target.checked })} />
                  <b>{fmtDate(r.date)}</b>
                  <CityPicker compact label={`City for ${fmtDate(r.date)}`} value={r.cityId} placeholder="Pick nearest city"
                    onChange={(id) => edit(r.date, { cityId: id, keep: !!id })} />
                  <label className="sr" htmlFor={`pt-${r.date}`}>Day type for {fmtDate(r.date)}</label>
                  <select id={`pt-${r.date}`} className="dt" value={r.dayType} onChange={(e) => edit(r.date, { dayType: e.target.value as DayType })}>
                    {Object.entries(DAY_LABEL).map(([k, v]) => <option key={k} value={k}>{v.replace(' day', '')}</option>)}
                  </select>
                  {!r.cityId && r.place && <small className="replaces">We read &ldquo;{r.place}&rdquo;. Pick the nearest city to include it.</small>}
                  {existing.includes(r.date) && <small className="replaces">replaces your current stop</small>}
                </div>
              ))}
            </div>
          </>
        )}
        {msg && <div className="note warn" role="alert">{msg}</div>}
        <button className="btn" style={{ marginTop: 14 }} disabled={!ready.length || saving} onClick={save}>
          {saving ? 'Adding…' : ready.length ? `Add ${ready.length} date${ready.length === 1 ? '' : 's'}` : 'Add dates'}
        </button>
      </Sheet>
    </>
  );
}
