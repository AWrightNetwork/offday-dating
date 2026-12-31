// My Off Day: the native twin of app/(app)/day/[date]/page.tsx. One date on your route: who's there, your plans
// that day, a private note, and safety. Same data: your stop, the `crossroads` people for that date, your
// proposed and accepted plans, and the note saved to the stop (only you can read it).
import { useEffect, useState } from 'react';
import { screenTimer } from '../../lib/perf';
import { emergencyNumber } from '../../../../lib/emergency';
import { Linking, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Press from '../../components/Press';
import PersonRow from '../../components/PersonRow';
import MatchScreen from '../../components/MatchScreen';
import ShareDateSheet from '../../components/ShareDateSheet';
import Skeleton from '../../components/Skeleton';
import { supabase } from '../../lib/supabase';
import { usePhotoUrls } from '../../lib/photos';
import { sendToFriend } from '../../lib/share';
import { DAY_LABEL, fmtDate, youreLine } from '../../../../lib/format';
import { limitMessage } from '../../../../lib/errors';
import { overlapTag, daysUntil, inDays } from '../../../../lib/overlap';
import { type Plan, when, what, shareText } from '../../../../lib/plans';
import type { RunStop } from '../../../../lib/cityRuns';
import { C } from '../../lib/motionTokens';

type MyStop = { id: string; stop_date: string; day_type: string; note: string | null; city: { name: string; region: string | null; country: string } | null };
type MatchRow = { match_id: string; first_name: string };
const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function Day() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const insets = useSafeAreaInsets();
  const [stop, setStop] = useState<MyStop | null | undefined>(undefined);
  const [perfReady] = useState(() => screenTimer('day'));
  const sos = emergencyNumber(stop?.city?.country);
  const [people, setPeople] = useState<RunStop['people']>([]);
  const [plans, setPlans] = useState<(Plan & { name: string })[]>([]);
  const [liked, setLiked] = useState<Set<string>>(new Set());
  const [note, setNote] = useState(''); const [saved, setSaved] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [match, setMatch] = useState<{ id: string; name: string; city?: string; theirDay?: string; photoPath?: string | null } | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { setStop(null); return; }
    supabase.from('stops').select('id, stop_date, day_type, note, city:cities(name, region, country)').eq('stop_date', date).maybeSingle()
      .then(({ data }) => { setStop((data as unknown as MyStop) ?? null); setNote((data as unknown as MyStop | null)?.note ?? ''); perfReady(); });
    supabase.rpc('crossroads').then(({ data }) => setPeople(((data ?? []) as RunStop[]).find((x) => x.stop_date === date)?.people ?? []));
    supabase.from('likes').select('likee_id').then(({ data }) => setLiked(new Set((data ?? []).map((l: { likee_id: string }) => l.likee_id))));
    Promise.all([
      supabase.rpc('my_matches'),
      supabase.from('plans').select('*, city:cities(name, region, country, timezone)').eq('plan_date', date).in('status', ['proposed', 'accepted']),
    ]).then(([{ data: ms }, { data: ps }]) => {
      const names = new Map(((ms ?? []) as MatchRow[]).map((m) => [m.match_id, m.first_name]));
      setPlans(((ps ?? []) as Plan[]).filter((p) => names.has(p.match_id)).map((p) => ({ ...p, name: names.get(p.match_id)! }))
        .sort((a, b) => Number(b.status === 'accepted') - Number(a.status === 'accepted')));
    });
  }, [date]);
  const urls = usePhotoUrls(people.map((p) => p.photo).filter(Boolean) as string[]);

  async function like(id: string, name: string) {
    setBusy(id); setErr('');
    const { data, error } = await supabase.rpc('like_member', { target: id });
    setBusy(null);
    if (error) { setErr(limitMessage(error) ?? 'That like did not save. Try again.'); return; }
    setLiked((x) => new Set(x).add(id));
    if (data) { const who = people.find((p) => p.id === id); setMatch({ id: data as string, name, city: stop?.city?.name, theirDay: who?.their_day, photoPath: who?.photo ?? null }); setPeople((l) => l.map((p) => (p.id === id ? { ...p, match_id: data as string } : p))); }
  }
  async function saveNote() {
    if (!stop) return;
    const { error } = await supabase.from('stops').update({ note: note.trim() || null }).eq('id', stop.id);
    setSaved(error ? 'Could not save. Try again.' : 'Saved. Only you can see this.');
  }
  const back = (
    <Press onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="link" style={s.backLink}><Text style={s.backT}>← Crossroads</Text></Press>);

  if (stop === undefined) return <View style={[s.page, { paddingTop: insets.top + 8 }]}><Skeleton kind="rows" /></View>;
  if (stop === null) return (
    <View style={[s.page, { paddingTop: insets.top + 8, paddingHorizontal: 16 }]}>{back}
      <View style={s.empty}><Text style={s.emptyB}>This date isn’t on your route</Text><Text style={s.meta}>Add it to your schedule to see who’s there.</Text>
        <Press onPress={() => router.push('/route')} accessibilityRole="button" style={s.smallBtn}><Text style={s.smallBtnT}>Edit my route</Text></Press></View>
    </View>);

  const [y, m, d] = date!.split('-').map(Number);
  const weekday = WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  const city = stop.city?.name ?? 'your city';
  const off = stop.day_type === 'off';
  const accepted = plans.find((p) => p.status === 'accepted');
  const n = daysUntil(date!);
  return (
    <View style={s.page}>
      <ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: insets.bottom + 40 }}>
        {back}
        <View style={s.hero}>
          <Text style={s.heroK}>{[n < 0 ? 'PAST' : inDays(n).toUpperCase(), youreLine(stop.day_type)].filter(Boolean).join(' · ')}</Text>
          <Text style={s.heroH} accessibilityRole="header">Your {off ? 'off day' : (DAY_LABEL[stop.day_type] ?? 'day').toLowerCase()} in {city}</Text>
          <Text style={s.heroS}>{fmtDate(date!)}</Text>
        </View>
        {err ? <Text style={s.warn} accessibilityRole="alert">{err}</Text> : null}

        <Text style={s.h2}>Who’s there ({people.length})</Text>
        {people.length === 0 ? <Text style={s.meta}>Nobody else on Off Day is in {city} this day yet. We’ll let you know when someone lands here.</Text> : (
          <View style={s.card}>
            {people.map((x, i) => (
              <PersonRow key={x.id} first={i === 0} person={x} photoUrl={x.photo ? urls[x.photo] : undefined}
                subtitle={`${x.role_title || 'Travels for work'}${x.is_local ? ' · Lives here' : ''}`}
                tag={overlapTag(stop.day_type as never, x.their_day as never)} liked={liked.has(x.id)} busy={busy === x.id} onLike={() => like(x.id, x.first_name)} />))}
          </View>)}

        <Text style={s.h2}>Your plans</Text>
        {plans.length === 0 ? <Text style={s.meta}>No plans for this day yet. Plans you make in a chat show up here.</Text> : plans.map((p) => (
          <Press key={p.id} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: p.match_id, name: p.name } })} accessibilityRole="button" style={s.plan}>
            <View style={{ flex: 1 }}><Text style={s.planB}>{what(p)}</Text><Text style={s.meta}>With {p.name} · {when(p)}</Text></View>
            <Text style={[s.tag, p.status === 'accepted' && s.tagOn]}>{p.status === 'accepted' ? 'Confirmed' : 'Proposed'}</Text>
          </Press>))}

        <Text style={s.h2}>Note to self</Text>
        <TextInput style={s.note} multiline maxLength={500} value={note} onChangeText={(v) => { setNote(v); setSaved(''); }} onBlur={saveNote}
          placeholder="Hotel, lobby call, load-out time, places you want to try…" placeholderTextColor="#9a9db0" accessibilityLabel="Private note for this day" />
        <Text style={s.meta}>{saved || 'Only you can see this note.'}</Text>

        <Text style={s.h2}>Safety</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Press onPress={() => (accepted ? sendToFriend(shareText(accepted, accepted.name)) : setShareOpen(true))} accessibilityRole="button" style={[s.btn, s.ghost]}><Text style={s.ghostT}>Share My Date</Text></Press>
          <Press onPress={() => Linking.openURL(`tel:${sos}`)} accessibilityRole="button" style={[s.btn, s.danger]}><Text style={s.dangerT}>Call {sos}</Text></Press>
        </View>
        <Text style={[s.meta, { marginTop: 8 }]}>Share My Date sends where you’ll be to a friend from your own phone. Nothing goes to Off Day or the person you’re meeting.</Text>
      </ScrollView>
      <ShareDateSheet open={shareOpen} onClose={() => setShareOpen(false)} whenPlaceholder={`${weekday}, 7pm`} defaultWhen={weekday} />
      {match && <MatchScreen name={match.name} city={match.city} date={date} myDay={stop.day_type} theirDay={match.theirDay} photoPath={match.photoPath}
        onPlan={() => { const id = match.id, nm = match.name; setMatch(null); router.push({ pathname: '/chat/[id]', params: { id, name: nm } }); }} onClose={() => setMatch(null)} />}
    </View>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.page },
  backLink: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }, backT: { color: C.blueInk, fontWeight: '700', fontSize: 15 },
  hero: { backgroundColor: C.blue, borderRadius: 24, padding: 18, marginBottom: 10 },
  heroK: { color: 'rgba(255,255,255,.88)', fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
  heroH: { color: '#fff', fontSize: 28, fontWeight: '800', letterSpacing: -0.5, marginTop: 4, marginBottom: 2 },
  heroS: { color: 'rgba(255,255,255,.88)', fontSize: 15 },
  warn: { color: C.warn, backgroundColor: C.warnBg, padding: 12, borderRadius: 12, marginBottom: 10 },
  h2: { fontSize: 18, fontWeight: '800', color: C.ink, marginTop: 20, marginBottom: 8 },
  meta: { color: C.mute, fontSize: 14 },
  card: { backgroundColor: '#fff', borderRadius: 20, paddingHorizontal: 14 },
  plan: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 18, backgroundColor: '#eceef4', marginBottom: 8 },
  planB: { fontWeight: '800', color: C.ink, fontSize: 15 },
  tag: { fontSize: 12, fontWeight: '700', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: C.tint, color: C.blueInk, overflow: 'hidden' },
  tagOn: { backgroundColor: C.blue, color: '#fff' },
  note: { minHeight: 96, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: '#fff', padding: 14, fontSize: 15, color: C.ink, textAlignVertical: 'top', marginBottom: 6 },
  btn: { flex: 1, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  ghost: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: C.line }, ghostT: { color: C.ink, fontWeight: '700', fontSize: 16 },
  danger: { backgroundColor: C.warnBg }, dangerT: { color: C.warn, fontWeight: '700', fontSize: 16 },
  empty: { alignItems: 'center', padding: 32, gap: 8 }, emptyB: { fontSize: 18, fontWeight: '800', color: C.ink },
  smallBtn: { marginTop: 8, height: 44, paddingHorizontal: 18, borderRadius: 12, backgroundColor: C.blue, justifyContent: 'center' }, smallBtnT: { color: '#fff', fontWeight: '700' },
});
