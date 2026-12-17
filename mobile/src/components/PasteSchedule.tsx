// Native twin of components/PasteSchedule.tsx: paste (or pick a .txt/.csv file with) a day sheet, itinerary or
// routing; review the dates and cities found; add them all at once. Uses the website's own reader
// (lib/parseSchedule), the same city list and server guesses (guess_cities), and the same upsert into `stops`.
// Difference from the web: PDFs can't be read on the phone yet, so the app says to paste the text instead.
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import Sheet from './Sheet';
import Press from './Press';
import CityPicker from './CityPicker';
import ActionButton from './ActionButton';
import { supabase } from '../lib/supabase';
import { parseSchedule, type DayType, type ParseCity } from '../../../lib/parseSchedule';
import { fmtDate, localToday, DAY_LABEL } from '../../../lib/format';
import { C } from '../lib/motionTokens';
import { SWITCH_WEB } from '../lib/switchStyle';

type Row = { date: string; cityId: number | null; dayType: DayType; raw: string; place: string; keep: boolean };
let cache: ParseCity[] | null = null;
async function loadCities(): Promise<ParseCity[]> {   // the same list the website matches on the device
  if (cache) return cache;
  const out: ParseCity[] = [];
  for (let from = 0; from < 6000; from += 1000) {
    const { data } = await supabase.from('cities').select('id, name, region, country')
      .is('metro_id', null).or('featured.eq.true,population.gte.400000').order('id').range(from, from + 999);
    out.push(...((data ?? []) as ParseCity[]));
    if (!data || data.length < 1000) break;
  }
  return (cache = out);
}
const TYPES = Object.entries(DAY_LABEL) as [DayType, string][];

export default function PasteSchedule({ uid, existing, onDone }: { uid: string; existing: string[]; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [cities, setCities] = useState<ParseCity[]>(cache ?? []);
  const [text, setText] = useState('');
  const [edits, setEdits] = useState<Record<string, Partial<Row>>>({});
  const [guesses, setGuesses] = useState<Record<string, number>>({});
  const [msg, setMsg] = useState(''); const [reading, setReading] = useState('');
  const today = localToday();
  useEffect(() => { if (open && !cities.length) loadCities().then(setCities); }, [open, cities.length]);
  const parsed = useMemo(() => (!text.trim() || !cities.length ? [] : parseSchedule(text, cities, today).filter((l) => l.date && l.date >= today)), [text, cities, today]);
  useEffect(() => {
    const places = parsed.filter((l) => !l.cityId && l.place).map((l) => l.place);
    if (!places.length) return;
    let live = true;
    const t = setTimeout(() => supabase.rpc('guess_cities', { places }).then(({ data }) => {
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

  async function pickFile() {
    setMsg('');
    const res = await DocumentPicker.getDocumentAsync({ type: ['text/plain', 'text/csv', 'text/tab-separated-values', 'application/pdf'], copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.[0]) return;
    const f = res.assets[0];
    if (/\.pdf$/i.test(f.name) || f.mimeType === 'application/pdf') { setReading(''); setMsg('PDFs can’t be read in the app yet. Open the PDF, copy the text and paste it below, or upload it on the website.'); return; }
    if ((f.size ?? 0) > 15 * 1024 * 1024) { setMsg('That file is over 15 MB.'); return; }
    setReading(`Reading ${f.name}…`);
    try { const t = await (await fetch(f.uri)).text(); setEdits({}); setGuesses({}); setText(t.replace(/[,\t]/g, '   ')); setReading(`Read ${f.name}. Check the dates below.`); }
    catch { setReading(''); setMsg('Could not read that file.'); }
  }
  async function save() {
    setMsg('');
    const { error } = await supabase.from('stops').upsert(ready.map((r) => ({ user_id: uid, stop_date: r.date, city_id: r.cityId, day_type: r.dayType })), { onConflict: 'user_id,stop_date' });
    if (error) { setMsg('Could not add those dates. Try again.'); return false; }
    setTimeout(() => { setOpen(false); setText(''); setEdits({}); onDone(); }, 600);
    return true;
  }
  return (
    <>
      <Press onPress={() => setOpen(true)} accessibilityRole="button" style={s.open}><Text style={s.openT}>Paste a whole schedule</Text></Press>
      <Sheet open={open} onClose={() => setOpen(false)} title="Add your whole schedule">
        <ScrollView style={{ maxHeight: 640 }} keyboardShouldPersistTaps="handled">
          <Text style={s.h}>Add your whole schedule</Text>
          <Text style={s.meta}>Upload or paste a day sheet, itinerary, call sheet or routing. We’ll find the dates and cities. Nothing is saved until you tap Add.</Text>
          <Press onPress={pickFile} accessibilityRole="button" style={s.upload}>
            <Text style={s.uploadB}>Upload a file</Text><Text style={s.meta}>.txt or .csv · read on your phone, never uploaded</Text></Press>
          {reading ? <Text style={s.meta} accessibilityLiveRegion="polite">{reading}</Text> : null}
          <Text style={s.label}>Or paste it here</Text>
          <TextInput style={s.area} multiline value={text} onChangeText={setText} accessibilityLabel="Or paste it here" placeholderTextColor="#9a9db0"
            placeholder={'Fri Dec 4 — Ball Arena, Denver CO\n12/5 OFF Denver\nDec 7 Kansas City, MO'} />
          {text.trim() ? <>
            <Text style={s.found}>{rows.length ? `WE FOUND ${rows.length} UPCOMING DATE${rows.length === 1 ? '' : 'S'}` : 'NO UPCOMING DATES FOUND YET'}</Text>
            {rows.map((r) => (
              <View key={r.date} style={[s.row, !r.cityId && s.need]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Switch value={r.keep} onValueChange={(v) => edit(r.date, { keep: v })} accessibilityLabel={`Include ${fmtDate(r.date)}`} trackColor={{ true: C.blue, false: C.line }} thumbColor="#fff" {...SWITCH_WEB} />
                  <Text style={s.date}>{fmtDate(r.date)}</Text>
                </View>
                <CityPicker label={`City for ${fmtDate(r.date)}`} value={r.cityId} placeholder="Pick nearest city" onChange={(id) => edit(r.date, { cityId: id, keep: !!id })} />
                <View style={s.seg} accessibilityRole="radiogroup" accessibilityLabel={`Day type for ${fmtDate(r.date)}`}>
                  {TYPES.map(([k, v]) => (
                    <Press key={k} onPress={() => edit(r.date, { dayType: k })} accessibilityRole="radio" accessibilityState={{ checked: r.dayType === k }} style={[s.segB, r.dayType === k && s.segOn]}>
                      <Text style={[s.segT, r.dayType === k && s.segOnT]}>{v.replace(' day', '')}</Text></Press>))}
                </View>
                {!r.cityId && r.place ? <Text style={s.small}>We read “{r.place}”. Pick the nearest city to include it.</Text> : null}
                {existing.includes(r.date) ? <Text style={s.small}>replaces your current stop</Text> : null}
              </View>))}
          </> : null}
          {msg ? <Text style={s.warn} accessibilityRole="alert">{msg}</Text> : null}
          <ActionButton label={ready.length ? `Add ${ready.length} date${ready.length === 1 ? '' : 's'}` : 'Add dates'} done="Added" disabled={!ready.length} onAction={save} />
        </ScrollView>
      </Sheet>
    </>
  );
}
const s = StyleSheet.create({
  open: { height: 52, borderRadius: 14, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  openT: { color: '#fff', fontWeight: '700', fontSize: 16 },
  h: { fontSize: 22, fontWeight: '800', color: C.ink, marginBottom: 6 },
  meta: { color: C.mute, fontSize: 13, lineHeight: 18 },
  upload: { borderWidth: 2, borderStyle: 'dashed', borderColor: '#c9d3ff', backgroundColor: C.tint, borderRadius: 16, padding: 14, marginVertical: 12, gap: 2 },
  uploadB: { fontWeight: '800', color: C.blueInk, fontSize: 15 },
  label: { fontSize: 14, fontWeight: '700', color: C.ink, marginTop: 8, marginBottom: 6 },
  area: { minHeight: 120, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: '#fff', padding: 12, fontSize: 14, color: C.ink, textAlignVertical: 'top' },
  found: { fontSize: 12, fontWeight: '800', letterSpacing: 0.6, color: C.mute, marginTop: 14, marginBottom: 6 },
  row: { backgroundColor: '#fff', borderRadius: 16, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: C.line },
  need: { borderColor: '#f3b9a5', backgroundColor: '#fffaf7' },
  date: { fontWeight: '800', color: C.ink, fontSize: 15 },
  seg: { flexDirection: 'row', backgroundColor: '#eceef4', borderRadius: 12, padding: 3 },
  segB: { flex: 1, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: '#fff' }, segT: { fontWeight: '700', color: C.mute, fontSize: 13 }, segOnT: { color: C.ink },
  small: { fontSize: 12, color: C.warn, marginTop: 6 },
  warn: { color: C.warn, backgroundColor: C.warnBg, padding: 12, borderRadius: 12, marginVertical: 10 },
});
