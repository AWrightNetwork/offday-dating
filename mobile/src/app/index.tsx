// Crossroads home: the same `crossroads` database function and the same city-run grouping (../../../lib/cityRuns.ts)
// the website uses, so both show identical results.
import { sharedPicks } from '../../../lib/yesToFetch';
import { crossroadsIdea } from '../../../lib/yesTo';
import BreakScreen, { useSnoozed } from '../components/BreakScreen';
import React, { useCallback, useRef, useState } from 'react';
import { screenTimer } from '../lib/perf';
import { FlatList, Platform, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '../lib/session';
import Press from '../components/Press';
import RouteStrip from '../components/RouteStrip';
import Skeleton from '../components/Skeleton';
import { reducedMotion } from '../lib/motion';
import { supabase } from '../lib/supabase';
import { signOutHere } from '../lib/push';
import { anyBothOff, filterRuns, FILTER_HINT, offOn, cityRuns, heroLine, runDates, type CityRun, type RunStop } from '../../../lib/cityRuns';
import { overlapTag, dateline, DAY_IDEAS } from '../../../lib/overlap';
import { DAY_LABEL } from '../../../lib/format';
import { regionLine } from '../../../lib/cityLabel';
import { limitMessage } from '../../../lib/errors';
import Avatar from '../components/Avatar';
import TabBar, { tabSpace } from '../components/TabBar';
import MatchScreen from '../components/MatchScreen';
import { IconChat, IconHeart } from '../components/Icons';
import { usePhotoUrls } from '../lib/photos';
import { play } from '../lib/feedback';
import { C, F, TYPE } from '../lib/motionTokens';
import StatusScrim from '../components/StatusScrim';
import NotifyAsk from '../components/NotifyAsk';

type Filter = 'all' | 'off' | 'matches';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dayName = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };
const FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const fullDay = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return FULL[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };

export default function Crossroads() {
  const [snoozed, setSnoozed] = useSnoozed();
  const { session, loading } = useSession();
  const [runs, setRuns] = useState<CityRun[] | null>(null);
  const [sharedBy, setSharedBy] = useState<Record<string, string[]>>({});
  const [status, setStatus] = useState<string | null>(null);
  const [access, setAccess] = useState<boolean | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const list = useRef<FlatList<{ r: CityRun; head: string | null }>>(null);
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<Filter>('all');
  const [privacyOn, setPrivacyOn] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [liked, setLiked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [match, setMatch] = useState<{ id: string; name: string; city?: string; date?: string; myDay?: string; theirDay?: string; photo?: string } | null>(null);
  const urls = usePhotoUrls((runs ?? []).flatMap((r) => r.people.map((p) => p.photo)));

  const load = useCallback(async () => {
    if (!session) return;
    // Private testing: the database refuses everyone not on the access list. Ask first so the screen says why.
    // The three requests go out together (performance audit, 20 Dec: one after another cost three round trips on
    // every return to the tab, about 0.5 s on a slow connection). Results are applied in the same order as before.
    const [ok, me, cr] = await Promise.all([
      supabase.rpc('has_app_access'),
      supabase.from('profiles').select('status, hide_from_own_tour, hide_from_company, reveal_city_on_day').eq('id', session.user.id).maybeSingle(),
      supabase.rpc('crossroads'),
    ]);
    setAccess(ok.data === true);
    if (ok.data !== true) return;
    setStatus(me.data?.status ?? 'none');
    setPrivacyOn(!!me.data && !!(me.data.hide_from_own_tour || me.data.hide_from_company || me.data.reveal_city_on_day));
    const { data, error: e } = cr;
    if (e) { setError('Could not load Crossroads. Pull down to try again.'); setRuns((r) => r ?? []); return; }
    setRuns(cityRuns((data ?? []) as RunStop[]));
    perfReady();
    // Say yes to: one idea line per person, only when both really picked the same thing (development).
    sharedPicks(supabase, [...new Set(((data ?? []) as { id: string }[]).map((x) => x.id))]).then(setSharedBy);
    supabase.from('likes').select('likee_id').then(({ data: l }) => setLiked(new Set((l ?? []).map((x) => x.likee_id as string))));
    supabase.rpc('mark_crossroads_read');   // opening Crossroads clears its alert
  }, [session]);
  const [perfReady] = useState(() => screenTimer('crossroads'));
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading) return <Skeleton kind="runs" />;
  if (!session) return <Redirect href="/sign-in" />;
  if (access === false) return <Note title="You’re on the waitlist" body="Access to Off Day is currently limited." action={<Press onPress={() => { signOutHere(); }} accessibilityRole="button" style={s.tap}><Text style={s.link}>Sign out</Text></Press>} />;
  if (access === null) return <Skeleton kind="runs" />;
  // Same routing as the website's requireMember: no profile → onboarding; suspended or removed → account review;
  // anything else that isn't approved → the waiting screen.
  if (status === 'none') return <Redirect href="/onboarding" />;
  if (status === 'suspended' || status === 'removed') return <Redirect href="/account-review" />;
  if (status && status !== 'approved') return <Redirect href="/pending" />;

  const all = runs ?? [];
  const shown = filterRuns(all, filter);
  const next = all.find((r) => r.people.length > 0);
  const empty = all.filter((r) => r.people.length === 0).length;
  let lastMonth = '';
  const rows = shown.map((r) => { const [y, m] = r.start.split('-').map(Number); const month = `${MONTHS[m - 1]} ${y}`; const head = month !== lastMonth ? (lastMonth = month) : null; return { r, head }; });

  async function like(personId: string, name: string, city: string, date?: string, myDay?: string, theirDay?: string, photo?: string) {
    setBusy(personId); setError(null);
    const { data, error: e } = await supabase.rpc('like_member', { target: personId });
    setBusy(null);
    if (e) { setError(limitMessage(e) ?? 'That like did not save. Try again.'); return; }
    setLiked((x) => new Set(x).add(personId));
    if (data) {
      setMatch({ id: data as string, name, city, date, myDay, theirDay, photo });
      setRuns((list) => (list ?? []).map((r) => ({ ...r, people: r.people.map((p) => (p.id === personId ? { ...p, match_id: data as string } : p)) })));
    }
  }

  if (snoozed) return <BreakScreen where="Crossroads" onEnded={() => { setSnoozed(false); load(); }} />;
  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <FlatList
        ref={list}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingTop: Platform.OS === 'ios' ? 8 : insets.top + 8, paddingHorizontal: 16, paddingBottom: tabSpace(insets.bottom) }}
        onScrollToIndexFailed={(i) => list.current?.scrollToOffset({ offset: i.averageItemLength * i.index, animated: !reducedMotion() })}
        data={rows}
        keyExtractor={(x) => x.r.key}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        ListHeaderComponent={<>
          <View style={s.xrHead}>
            <View style={{ flex: 1 }}><Text style={s.h1} accessibilityRole="header">Crossroads</Text>
              {privacyOn && <Text style={s.privacy}>Your privacy settings are active</Text>}</View>
            <Press onPress={() => router.push('/route')} accessibilityRole="button" style={s.editRoute}><Text style={s.editRouteT}>Edit my route</Text></Press>
          </View>
          {error && <Text style={s.warn} accessibilityRole="alert">{error}</Text>}
          <NotifyAsk />
          {runs && runs.length > 0 && <RouteStrip runs={runs} onJump={(key) => { const i = rows.findIndex((x) => x.r.key === key); if (i >= 0) list.current?.scrollToIndex({ index: i, animated: !reducedMotion(), viewOffset: 8 }); }} />}
          {runs && runs.length > 0 && (next ? (
            <View style={s.ed}>
              {/* Editorial hero (approved 18 Dec): dateline, the city as the headline, who's there, one action. */}
              <Text style={s.dl}>{dateline(next.start)}</Text>
              <Text style={s.edCity} accessibilityRole="header">{next.city_name}</Text>
              <Text style={s.edLine}>{heroLine(next)}</Text>
              <View style={s.faces}>
                {next.people.slice(0, 4).map((p, i) => <Avatar key={p.id} name={p.first_name} url={p.photo ? urls[p.photo] : undefined} size={52} ink={C.blueInk} style={[s.face, i > 0 && { marginLeft: -12 }]} />)}
                {next.people.length > 4 && <Text style={s.plus}>+{next.people.length - 4}</Text>}
              </View>
              <Press onPress={() => { const i = rows.findIndex((x) => x.r.key === next.key); if (i >= 0) list.current?.scrollToIndex({ index: i, animated: !reducedMotion(), viewOffset: 8 }); }}
                accessibilityRole="button" style={s.cta}>
                <Text style={s.ctaT}>{anyBothOff(next) ? 'See who’s off with you' : 'See who’s there'}</Text></Press>
              {/* The whole card opens the day; the ideas are words, not buttons (Aubrey, 19 Dec). */}
              <Press onPress={() => router.push({ pathname: '/day/[date]', params: { date: next.start } })} accessibilityRole="link"
                accessibilityLabel={`Open your ${fullDay(next.start)} in ${next.city_name}`} style={s.idea}>
                <View style={s.ideaHead}>
                  <Text style={s.label}>YOUR {fullDay(next.start).toUpperCase()} IN {next.city_name.toUpperCase()}</Text>
                  <Text style={s.openDayT}>Open the day →</Text>
                </View>
                {offOn(next, next.start) && <Text style={s.ideas}>{DAY_IDEAS.join(' · ')}</Text>}
                <Text style={s.small}>Keep first meetups somewhere public.</Text>
              </Press>
            </View>
          ) : (
            <View style={s.ed}><Text style={s.dl}>NO CROSSROADS YET</Text>
              <Text style={s.edLine}>You have {all.length} {all.length === 1 ? 'stop' : 'stops'} ahead. We’ll let you know when someone lands on one.</Text></View>
          ))}
          {runs && runs.length > 0 && <View style={s.seg} accessibilityRole="radiogroup" accessibilityLabel="Show">
            {([['all', 'Everyone'], ['off', 'Off days'], ['matches', 'Matches']] as [Filter, string][]).map(([k, label]) => (
              <Press key={k} onPress={() => setFilter(k)} accessibilityRole="radio" accessibilityState={{ checked: filter === k }} style={[s.segB, filter === k && s.segOn]}>
                <Text style={s.segT}>{label}</Text></Press>))}
          </View>}
          {runs && runs.length > 0 && <Text style={s.hint} accessibilityLiveRegion="polite">{FILTER_HINT[filter]}</Text>}
          {runs && runs.length > 0 && shown.length === 0 && next && <Text style={s.meta}>{filter === 'off' ? 'No off-day overlaps yet.' : 'None of your matches cross your route yet.'}</Text>}
        </>}
        ListEmptyComponent={runs === null ? <Skeleton kind="runs" /> : runs.length === 0 ? (
          <View style={s.empty}><Text style={s.emptyB}>Add your schedule</Text>
            <Text style={s.meta}>Upload a tour routing, call sheet or itinerary, and you’ll see who lands in the same city on the same day.</Text>
            <Press onPress={() => router.push('/route')} accessibilityRole="button" style={s.addDates}><Text style={s.addDatesT}>Add your dates</Text></Press></View>) : undefined}
        renderItem={({ item: { r, head } }) => {
          const many = r.people.length > 4 && !open[r.key];
          const kinds = r.days.map((d) => (d.my_day === 'off' ? 'off' : d.my_day === 'show' ? 'working' : 'traveling')).filter((v, i, a) => a.indexOf(v) === i);
          return (
            <View>
              {head && <Text style={s.month}>{head}</Text>}
              <View style={s.stop}>
                <View style={s.place}>
                  <Text style={s.city}>{r.city_name}</Text>
                  <Text style={s.small}>{regionLine(r)} · {runDates(r)}</Text>
                </View>
                {/* Your day and the day links always sit on their own row, so one-day and two-day stops line up (iPhone QA, 19 Dec). */}
                <View style={s.dayRow}>
                  <Text style={[s.daytag, r.days.some((d) => d.my_day === 'off') && s.daytagOff]}>You: {kinds.length > 1 ? kinds.join(', then ') : DAY_LABEL[r.days[0].my_day]}</Text>
                  {r.is_home && <Text style={s.daytag}>Home</Text>}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 }}>{r.days.map((d) => (
                    <Press key={d.date} onPress={() => router.push({ pathname: '/day/[date]', params: { date: d.date } })} accessibilityRole="link" style={s.openDay}>
                      <Text style={s.openDayT}>{r.days.length === 1 ? 'Open this day →' : `Open ${dayName(d.date)} ${Number(d.date.slice(8))} →`}</Text></Press>))}</View>
                </View>
                {(many ? r.people.slice(0, 4) : r.people).map((x, i) => {
                  const t = overlapTag(x.my_day as never, x.their_day as never);
                  const extra = [x.crossings > 1 ? `You cross ${x.crossings} times` : null, x.is_local ? 'Lives here' : null].filter(Boolean).join(' · ');
                  return (
                    <View key={x.id + x.date} style={[s.person, i > 0 && s.personLine]}>
                      <Press style={s.who} accessibilityRole="button" onPress={() => (x.match_id ? router.push({ pathname: '/chat/[id]', params: { id: x.match_id, name: x.first_name } }) : router.push({ pathname: '/people/[id]', params: { id: x.id } }))}
                        accessibilityLabel={`${x.first_name}${x.match_id ? ', matched' : ''}, ${t.text}`}>
                        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                          <Avatar name={x.first_name} url={x.photo ? urls[x.photo] : undefined} size={46} style={x.match_id ? s.ring : undefined} />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Text style={s.name}>{x.first_name}</Text>{x.match_id && <Text style={s.matched}>Matched</Text>}</View>
                            <Text style={s.small} numberOfLines={1}>{x.role_title || 'Travels for work'}</Text>
                            {extra ? <Text style={s.extra}>{extra}</Text> : null}
                            {crossroadsIdea(sharedBy[x.id], r.city_name, x.date) ? <Text style={s.yesIdea}>{crossroadsIdea(sharedBy[x.id], r.city_name, x.date)}</Text> : null}
                            <Text style={[s.tag, t.on && s.tagOn]}>{r.days.length > 1 ? `${dayName(x.date)}: ` : ''}{t.text}</Text>
                          </View>
                        </View>
                      </Press>
                      {x.match_id ? (
                        <Press style={[s.act, s.actSoft]} accessibilityRole="button" accessibilityLabel={`Message ${x.first_name}`}
                          onPress={() => router.push({ pathname: '/chat/[id]', params: { id: x.match_id!, name: x.first_name } })}><IconChat color={C.blue} /></Press>
                      ) : liked.has(x.id) ? (
                        <View style={[s.act, s.actSoft]} accessibilityLabel={`You liked ${x.first_name}`}><IconHeart color={C.blue} /></View>
                      ) : (
                        <Press style={[s.act, s.actLike]} disabled={busy === x.id} accessibilityRole="button" accessibilityLabel={`Like ${x.first_name}`}
                          onPress={() => { play('like'); like(x.id, x.first_name, r.city_name, x.date, x.my_day, x.their_day, x.photo ? urls[x.photo] : undefined); }}><IconHeart /></Press>
                      )}
                    </View>
                  );
                })}
                {many && <Press onPress={() => setOpen({ ...open, [r.key]: true })} accessibilityRole="button"><Text style={s.more}>Show {r.people.length - 4} more</Text></Press>}
              </View>
            </View>
          );
        }}
        ListFooterComponent={empty > 0 && filter === 'all' && runs && runs.length > 0 ? <View style={{ marginTop: 18, alignItems: 'center' }}>
          <Text style={[s.meta, { marginBottom: 4 }]}>{empty} more {empty === 1 ? 'stop has' : 'stops have'} nobody yet. They fill in as more people add their schedules.</Text>
          <Press onPress={() => router.push('/route')} accessibilityRole="button"><Text style={s.more}>Edit my route</Text></Press></View> : undefined}
      />
      <StatusScrim />
      <TabBar />
      {match && <MatchScreen name={match.name} city={match.city} date={match.date} myDay={match.myDay} theirDay={match.theirDay} photo={match.photo}
        onPlan={() => { const m = match; setMatch(null); router.push({ pathname: '/chat/[id]', params: { id: m.id, name: m.name } }); }} onClose={() => setMatch(null)} />}
    </View>
  );
}

function Note({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return <View style={s.note}><Text style={s.city}>{title}</Text><Text style={s.dates}>{body}</Text>{action}</View>;
}

const s = StyleSheet.create({
  yesIdea: { color: C.blueInk, fontSize: 13, lineHeight: 18, fontWeight: '600', marginTop: 3 },
  hint: { fontSize: 13, color: C.mute, marginTop: 8, marginHorizontal: 4 },   // what the selected filter shows (19 Dec)
  xrHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 8 },
  h1: { fontFamily: F.display, fontSize: TYPE.title, letterSpacing: -0.6, color: C.ink },
  privacy: { fontSize: 13, color: C.mute, marginTop: 2 },
  warn: { color: C.warn, backgroundColor: C.warnBg, padding: 12, borderRadius: 14, marginBottom: 10 },
  ed: { marginTop: 6, marginBottom: 14 },
  dl: { fontSize: 12, fontWeight: '800', letterSpacing: 1.4, color: C.blue },
  edCity: { fontFamily: F.display, fontSize: TYPE.hero, lineHeight: TYPE.hero * 1.05, letterSpacing: -1, color: C.ink, marginTop: 2 },
  edLine: { fontSize: 15, lineHeight: 21, color: '#3d3f4a', marginTop: 4 },
  faces: { flexDirection: 'row', alignItems: 'center', marginTop: 12, marginBottom: 12 },
  face: { borderWidth: 3, borderColor: C.page, backgroundColor: '#dfe5ff' },
  plus: { marginLeft: 8, fontWeight: '800', color: C.ink },
  cta: { alignSelf: 'flex-start', backgroundColor: C.blue, borderRadius: 14, paddingHorizontal: 18, minHeight: 46, justifyContent: 'center' },
  ctaT: { color: '#fff', fontWeight: '700', fontSize: 15 },
  idea: { backgroundColor: '#fff', borderRadius: 18, padding: 14, marginTop: 14, gap: 8 },
  ideaHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  label: { flex: 1, fontSize: TYPE.label + 1, fontWeight: '800', letterSpacing: 1.2, color: C.mute },
  ideas: { fontSize: 15, fontWeight: '600', color: C.ink },
  seg: { flexDirection: 'row', backgroundColor: '#eceef4', borderRadius: 999, padding: 4, marginBottom: 14 },
  segB: { flex: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: '#fff', shadowColor: '#1b1b1f', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  segT: { fontWeight: '700', fontSize: 14, color: C.ink },
  month: { fontSize: 13, fontWeight: '800', color: C.mute, letterSpacing: 0.3, marginTop: 18, marginBottom: 8, marginHorizontal: 4 },
  stop: { backgroundColor: '#fff', borderRadius: 18, padding: 14, marginBottom: 10, shadowColor: '#1b1b1f', shadowOpacity: 0.07, shadowRadius: 26, shadowOffset: { width: 0, height: 10 }, elevation: 3 },
  place: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6, rowGap: 4, marginBottom: 4 },
  dayRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 4, marginBottom: 4 },
  city: { fontFamily: F.display, fontSize: TYPE.header, letterSpacing: -0.2, color: C.ink },
  small: { color: C.mute, fontWeight: '600', fontSize: 13 },
  daytag: { fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: '#eceef4', overflow: 'hidden', color: C.ink },
  daytagOff: { backgroundColor: C.blue, color: '#fff' },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  editRoute: { height: 36, paddingHorizontal: 12, borderRadius: 10, backgroundColor: '#fff', borderWidth: 1.5, borderColor: C.line, justifyContent: 'center' },
  editRouteT: { color: C.ink, fontWeight: '700', fontSize: 13 },
  addDates: { marginTop: 12, height: 44, paddingHorizontal: 18, borderRadius: 12, backgroundColor: C.blue, justifyContent: 'center' },
  addDatesT: { color: '#fff', fontWeight: '700' },
  openDay: { minHeight: 36, justifyContent: 'center' }, openDayT: { color: C.blueInk, fontWeight: '700', fontSize: 13 },
  personLine: { borderTopWidth: 1, borderTopColor: '#eceef4' },
  who: { flex: 1, paddingVertical: 10 },
  name: { fontFamily: F.display, fontSize: 17, color: C.ink },
  matched: { fontSize: 11, fontWeight: '700', color: C.good, backgroundColor: C.goodBg, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2, overflow: 'hidden' },
  extra: { color: C.blueInk, fontWeight: '700', fontSize: 12 },
  tag: { alignSelf: 'flex-start', marginTop: 4, fontSize: 11, fontWeight: '700', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, backgroundColor: C.tint, color: C.blueInk, overflow: 'hidden' },
  tagOn: { backgroundColor: C.blue, color: '#fff' },
  ring: { borderWidth: 2.5, borderColor: C.blue },
  act: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  actLike: { backgroundColor: C.blue }, actSoft: { backgroundColor: C.tint },
  more: { color: C.blueInk, fontWeight: '700', fontSize: 14, paddingTop: 6 },
  meta: { textAlign: 'center', color: C.mute, margin: 16 },
  empty: { alignItems: 'center', padding: 40, gap: 6 }, emptyB: { fontSize: 18, fontWeight: '800', color: C.ink },
  note: { padding: 24, gap: 8 }, link: { color: C.blueInk, fontSize: 16, fontWeight: '600' }, tap: { justifyContent: 'center' },
  dates: { fontSize: 15, color: C.mute },
});
