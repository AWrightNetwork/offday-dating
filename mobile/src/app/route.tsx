// My travel schedule: the native twin of components/RoutingEditor.tsx (Me → My travel schedule on the web). Same
// `stops` table and rules: one stop per date, grouped into runs of consecutive days in a city, past dates hidden
// until asked for. Changes save at once, like the web. Paste a schedule (PasteSchedule) is the next port.
import { useCallback, useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import Svg, { Path } from 'react-native-svg';
import Press from '../components/Press';
import Sheet from '../components/Sheet';
import CityPicker from '../components/CityPicker';
import ActionButton from '../components/ActionButton';
import Skeleton from '../components/Skeleton';
import { supabase } from '../lib/supabase';
import { useSession } from '../lib/session';
import { cityLabel } from '../../../lib/cityLabel';
import { fmtDate, localToday, DAY_LABEL } from '../../../lib/format';
import { C } from '../lib/motionTokens';

type DayType = 'show' | 'off' | 'travel';
type Stop = { id: string; stop_date: string; city_id: number; day_type: DayType; city?: { name: string; region: string | null; country: string } | null };
const TYPES = Object.entries(DAY_LABEL) as [DayType, string][];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const nextDay = (s: string) => { const [y, m, dd] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd + 1)).toISOString().slice(0, 10); };

function Seg({ value, onChange, label }: { value: DayType; onChange: (t: DayType) => void; label: string }) {
  return (
    <View style={s.seg} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {TYPES.map(([k, v]) => (
        <Press key={k} onPress={() => onChange(k)} accessibilityRole="radio" accessibilityState={{ checked: value === k }} style={[s.segB, value === k && s.segOn]}>
          <Text style={[s.segT, value === k && s.segOnT]}>{v}</Text></Press>))}
    </View>);
}

export function DateField({ value, onChange, min }: { value: string; onChange: (d: string) => void; min: string }) {
  const [open, setOpen] = useState(false);
  if (Platform.OS === 'web') return <TextInput style={s.input} value={value} onChangeText={onChange} placeholder="YYYY-MM-DD" accessibilityLabel="Date" />;
  const [y, m, d] = (value || min).split('-').map(Number);
  return (
    <View>
      <Press onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityLabel={value ? `Date, ${fmtDate(value)}` : 'Choose a date'} style={[s.input, { justifyContent: 'center' }]}>
        <Text style={{ fontSize: 16, color: value ? C.ink : '#9a9db0' }}>{value ? fmtDate(value) : 'Choose a date'}</Text></Press>
      {open && <DateTimePicker value={new Date(y, m - 1, d)} mode="date" display={Platform.OS === 'ios' ? 'inline' : 'default'}
        minimumDate={new Date(Number(min.slice(0, 4)), Number(min.slice(5, 7)) - 1, Number(min.slice(8)))}
        onChange={(e, date) => { if (Platform.OS !== 'ios') setOpen(false); if (e.type === 'set' && date) { onChange(iso(date)); if (Platform.OS === 'ios') setOpen(false); } }} />}
    </View>);
}

export default function Route() {
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const uid = session?.user.id;
  const [stops, setStops] = useState<Stop[] | null>(null);
  const [past, setPast] = useState(false);
  const [err, setErr] = useState('');
  const [d, setD] = useState(''); const [c, setC] = useState<number | null>(null); const [t, setT] = useState<DayType>('show');
  const [edit, setEdit] = useState<Stop | null>(null);
  const load = useCallback(() => supabase.from('stops').select('id, stop_date, city_id, day_type, city:cities(name, region, country)').order('stop_date')
    .then(({ data, error }) => { if (error) setErr('Could not load your schedule. Try again.'); setStops((data ?? []) as unknown as Stop[]); }), []);
  useEffect(() => { load(); }, [load]);

  async function add() {
    setErr('');
    const { error } = await supabase.from('stops').insert({ user_id: uid, stop_date: d, city_id: c, day_type: t });
    if (error) { setErr(error.code === '23505' ? 'You already have a stop on that date. Change it below.' : 'Could not add that stop.'); return false; }
    setC(null); setD(''); load(); return true;
  }
  async function update(st: Stop, patch: Partial<Stop>) {
    setStops((l) => (l ?? []).map((x) => (x.id === st.id ? { ...x, ...patch } : x)));
    setEdit((e) => (e && e.id === st.id ? { ...e, ...patch } : e));
    const { error } = await supabase.from('stops').update(patch).eq('id', st.id);
    if (error) setErr('Could not save that change.');
    if (error || patch.city_id) load();
  }
  async function remove(st: Stop) {
    const { error } = await supabase.from('stops').delete().eq('id', st.id);
    if (error) { setErr('Could not remove that stop.'); return false; }
    setEdit(null); load(); return true;
  }

  const today = localToday();
  const shown = (stops ?? []).filter((x) => past || x.stop_date >= today);
  const groups: { key: string; title: string; stops: Stop[] }[] = [];
  for (const x of shown) {
    const g = groups[groups.length - 1]; const prev = g?.stops[g.stops.length - 1];
    if (g && prev && prev.city_id === x.city_id && nextDay(prev.stop_date) === x.stop_date) g.stops.push(x);
    else groups.push({ key: x.id, title: x.city ? cityLabel(x.city) : '…', stops: [x] });
  }
  return (
    <View style={s.page}>
      <View style={[s.top, { paddingTop: insets.top + 6 }]}>
        <Press onPress={() => (router.canGoBack() ? router.back() : router.replace('/settings'))} accessibilityRole="button" accessibilityLabel="Back" style={s.circle}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={C.ink} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round"><Path d="M15 5l-7 7 7 7" /></Svg></Press>
        <Text style={s.h1} accessibilityRole="header">My travel schedule</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled">
        {err ? <Text style={s.warn} accessibilityRole="alert">{err}</Text> : null}
        {stops === null ? <Skeleton kind="rows" /> : shown.length === 0 ? <Text style={s.meta}>No upcoming dates yet.</Text> : null}
        {groups.map((g) => (
          <View key={g.key} style={s.run}>
            <Text style={s.runB}>{g.title}</Text>
            <Text style={s.meta}>{g.stops.length === 1 ? fmtDate(g.stops[0].stop_date) : `${fmtDate(g.stops[0].stop_date)} – ${fmtDate(g.stops[g.stops.length - 1].stop_date)} · ${g.stops.length} days`}</Text>
            {g.stops.map((x) => (
              <Press key={x.id} onPress={() => setEdit(x)} accessibilityRole="button" accessibilityLabel={`${fmtDate(x.stop_date)}, ${DAY_LABEL[x.day_type]}. Change or remove`} style={s.stop}>
                <Text style={s.stopD}>{fmtDate(x.stop_date)}</Text>
                <Text style={[s.pill, x.day_type === 'off' && s.pillOn]}>{DAY_LABEL[x.day_type]}</Text>
                <Text style={s.chev}>›</Text>
              </Press>))}
          </View>))}
        {shown.length > 0 && <Press onPress={() => router.push('/')} accessibilityRole="link" style={s.linkRow}><Text style={s.link}>See who crosses your route →</Text></Press>}
        {(stops?.length ?? 0) > shown.length && <Press onPress={() => setPast(true)} accessibilityRole="button" style={s.linkRow}><Text style={s.link}>Show past dates</Text></Press>}

        <Text style={[s.h2]}>Add a date</Text>
        <Text style={s.label}>Date</Text>
        <DateField value={d} onChange={setD} min={today} />
        <View style={{ height: 12 }} />
        <CityPicker label="City" value={c} onChange={setC} />
        <Text style={s.label}>Day</Text>
        <Seg value={t} onChange={setT} label="Day" />
        <ActionButton label="+ Add stop" done="Added" variant="ghost" disabled={!c || !d || d < today} onAction={add} />
        <Text style={[s.meta, { marginTop: 8 }]}>Your travel schedule is private. Others only ever see the days you share a city with them.</Text>
      </ScrollView>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit ? fmtDate(edit.stop_date) : ''}>
        {edit && <>
          <Text style={s.sheetH}>{fmtDate(edit.stop_date)}</Text>
          <CityPicker label="City" value={edit.city_id} onChange={(id) => id && update(edit, { city_id: id })} />
          <Text style={s.label}>Day</Text>
          <Seg value={edit.day_type} onChange={(k) => update(edit, { day_type: k })} label="Day" />
          <ActionButton label={`Remove ${fmtDate(edit.stop_date)}`} variant="danger" onAction={() => remove(edit)} />
        </>}
      </Sheet>
    </View>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.page },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
  circle: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  h1: { fontSize: 24, fontWeight: '800', color: C.ink, letterSpacing: -0.4 },
  h2: { fontSize: 18, fontWeight: '800', color: C.ink, marginTop: 24, marginBottom: 10 },
  meta: { color: C.mute, fontSize: 13 },
  warn: { color: C.warn, backgroundColor: C.warnBg, padding: 12, borderRadius: 12, marginBottom: 10 },
  run: { backgroundColor: '#fff', borderRadius: 20, padding: 14, marginBottom: 10 },
  runB: { fontWeight: '800', fontSize: 16, color: C.ink },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderTopWidth: 1, borderTopColor: '#eceef4', marginTop: 8 },
  stopD: { flex: 1, fontWeight: '700', color: C.ink, fontSize: 15 },
  pill: { fontSize: 12, fontWeight: '700', color: C.blueInk, backgroundColor: C.tint, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, overflow: 'hidden' },
  pillOn: { backgroundColor: C.blue, color: '#fff' },
  chev: { fontSize: 22, color: C.mute },
  linkRow: { minHeight: 44, justifyContent: 'center' }, link: { color: C.blueInk, fontWeight: '700', fontSize: 14 },
  label: { fontSize: 14, fontWeight: '700', color: C.ink, marginBottom: 6 },
  input: { height: 48, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: '#fff', paddingHorizontal: 14, fontSize: 16, color: C.ink },
  seg: { flexDirection: 'row', backgroundColor: '#eceef4', borderRadius: 14, padding: 4, marginBottom: 14 },
  segB: { flex: 1, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: '#fff' }, segT: { fontWeight: '700', color: C.mute, fontSize: 13 }, segOnT: { color: C.ink },
  sheetH: { fontSize: 22, fontWeight: '800', color: C.ink, marginBottom: 12 },
});
