// Messages: the native twin of app/(app)/matches/page.tsx. Same data (my_matches, ended_matches, match_mutes):
// new matches as a row of circles, conversations you can swipe (left: Mute / Unmatch / Report; right: mark read;
// long-press: the full safety menu), and chats ended in the last 30 days, which can still be reported.
import { useCallback, useEffect, useRef, useState } from 'react';
import { screenTimer } from '../lib/perf';
import { Animated, Easing, ScrollView, StyleSheet, Text, View } from 'react-native';
import CachedPhoto from '../components/Photo';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F, TYPE } from '../lib/motionTokens';
import { useReducedMotion } from '../lib/motion';
import { supabase } from '../lib/supabase';
import Skeleton from '../components/Skeleton';
import TabBar, { tabSpace } from '../components/TabBar';
import Avatar from '../components/Avatar';
import Press from '../components/Press';
import SwipeRow from '../components/SwipeRow';
import ActionMenu from '../components/ActionMenu';
import { usePhotoUrls } from '../lib/photos';
import { usePhotoFailed } from '../lib/usePhotoFailed';
import { fmtDate, localDateOf } from '../../../lib/format';
import { unreadChats, type UnreadRow } from '../../../lib/unread';
import StatusScrim from '../components/StatusScrim';

type M = { match_id: string; other_id: string; first_name: string; photo_path: string | null; last_body: string | null; last_from_me: boolean | null; unread: boolean; next_shared: string | null };
type Ended = { match_id: string; other_id: string; first_name: string; ended_at: string };

export default function Matches() {
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<M[] | null>(null);
  const [ended, setEnded] = useState<Ended[]>([]);
  const [muted, setMuted] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<{ row: M; start: 'menu' | 'report' | 'confirm-unmatch' } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const urls = usePhotoUrls((rows ?? []).map((r) => r.photo_path).filter(Boolean) as string[]);
  const { shown, fail } = usePhotoFailed();   // a photo that fails shows the letter
  const load = useCallback(() => {
    // my_matches also counts an unanswered "Did you meet?" as unread; the dot follows lib/unread instead, like the tab badge.
    Promise.all([
      supabase.rpc('my_matches'),
      supabase.from('notifications').select('match_id, kind').is('read_at', null).not('match_id', 'is', null),
    ]).then(([{ data, error: e }, { data: notes }]) => {
      if (e) { setError('Could not load your matches. Try again shortly.'); setRows((r) => r ?? []); return; }
      const fresh = unreadChats(notes as UnreadRow[] | null);
      setError(null); setRows(((data ?? []) as M[]).map((r) => ({ ...r, unread: r.unread && fresh.has(r.match_id) }))); perfReady();
    });
    supabase.rpc('ended_matches').then(({ data }) => setEnded((data ?? []) as Ended[]));
    supabase.from('match_mutes').select('match_id').then(({ data }) => setMuted(new Set((data ?? []).map((d: { match_id: string }) => d.match_id))));
  }, []);
  const [perfReady] = useState(() => screenTimer('messages'));
  useFocusEffect(load);
  const open = (r: { match_id: string; first_name: string }) => router.push({ pathname: '/chat/[id]', params: { id: r.match_id, name: r.first_name } });
  async function toggleMute(r: M) {
    if (muted.has(r.match_id)) await supabase.from('match_mutes').delete().eq('match_id', r.match_id);
    else await supabase.from('match_mutes').insert({ match_id: r.match_id });
    load();
  }
  async function markRead(r: M) {
    await supabase.rpc('mark_match_read', { target_match: r.match_id });
    setRows((l) => (l ?? []).map((x) => (x.match_id === r.match_id ? { ...x, unread: false } : x)));
  }
  const fresh = (rows ?? []).filter((r) => !r.last_body);
  const convos = (rows ?? []).filter((r) => r.last_body);
  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: tabSpace(insets.bottom) }}>
        <Text style={s.h1} accessibilityRole="header">Messages</Text>
        {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
        {rows === null ? <Skeleton kind="rows" /> : rows.length === 0 && ended.length === 0 ? (
          <View style={s.empty}><Text style={s.emptyB}>No matches yet</Text><Text style={s.meta}>When you and someone both like each other, they show up here.</Text>
            {/* An empty screen with a next step (31 Dec): people on your route are where matches come from. */}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14, flexWrap: 'wrap', justifyContent: 'center' }}>
              <Press onPress={() => router.push('/discover')} accessibilityRole="button" style={s.emptyGo}><Text style={s.emptyGoT}>Go to Discover</Text></Press>
              <Press onPress={() => router.push('/')} accessibilityRole="button" style={s.emptyAlt}><Text style={s.emptyAltT}>See your Crossroads</Text></Press>
            </View></View>
        ) : <>
          {fresh.length > 0 && <>
            <Text style={s.label}>NEW MATCHES</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 14, paddingBottom: 16 }}>
              {fresh.map((r) => (
                <Press key={r.match_id} onPress={() => open(r)} accessibilityRole="link" accessibilityLabel={`${r.first_name}, new match`} style={s.fresh}>
                  <View style={s.ring}>{r.photo_path && shown(urls[r.photo_path]) ? <CachedPhoto uri={urls[r.photo_path]} style={{ width: '100%', height: '100%' }} onError={() => fail(urls[r.photo_path!])} /> : <Text style={s.ringT}>{r.first_name.charAt(0)}</Text>}</View>
                  <Text style={s.freshB} numberOfLines={1}>{r.first_name}</Text>
                  <Text style={s.freshS}>{r.next_shared ? fmtDate(r.next_shared) : 'Say hi'}</Text>
                </Press>))}
            </ScrollView>
          </>}
          {convos.length > 0 && <Text style={s.label}>CONVERSATIONS</Text>}
          {convos.map((r) => (
            <SwipeRow key={r.match_id} label={`${r.first_name}${r.unread ? ', unread' : ''}${muted.has(r.match_id) ? ', muted' : ''}`} muted={muted.has(r.match_id)}
              onOpen={() => open(r)} onMute={() => toggleMute(r)} onRead={() => markRead(r)}
              onUnmatch={() => setMenu({ row: r, start: 'confirm-unmatch' })} onReport={() => setMenu({ row: r, start: 'report' })} onMenu={() => setMenu({ row: r, start: 'menu' })}>
              <View testID={`row-photo-${r.first_name}`}><Avatar name={r.first_name} url={r.photo_path ? urls[r.photo_path] : undefined} size={52} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.name}>{r.first_name}{muted.has(r.match_id) ? <Text style={s.mutedT}> · muted</Text> : null}</Text>
                <Text style={[s.last, r.unread && s.lastUnread]} numberOfLines={1}>{`${r.last_from_me ? 'You: ' : ''}${r.last_body}`}</Text>
                {r.next_shared ? <Text style={s.same}>Same city · {fmtDate(r.next_shared)}</Text> : null}
              </View>
              {r.unread && <UnreadDot />}
            </SwipeRow>))}
          {convos.length > 0 && <Text style={[s.meta, { textAlign: 'center', marginTop: 6 }]}>Swipe a conversation left for options, right to mark it read.</Text>}
          {ended.length > 0 && <>
            <Text style={[s.label, { marginTop: 22 }]}>ENDED</Text>
            {ended.map((r) => (
              <Press key={r.match_id} onPress={() => open(r)} accessibilityRole="link" style={[s.endedRow]}>
                <Avatar name={r.first_name} size={44} />
                <View style={{ flex: 1 }}><Text style={s.name}>{r.first_name}</Text><Text style={s.meta}>Chat ended {fmtDate(localDateOf(r.ended_at))} · You can still report</Text></View>
              </Press>))}
          </>}
        </>}
      </ScrollView>
      <StatusScrim />
      {menu && <ActionMenu open onClose={() => { setMenu(null); load(); }} name={menu.row.first_name} otherId={menu.row.other_id} matchId={menu.row.match_id} startWith={menu.start} />}
      <TabBar />
    </View>
  );
}

// The unread dot pops in once when it appears (400 ms, slight overshoot, as on the web); still under reduced motion.
function UnreadDot() {
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => { if (!reduced) Animated.timing(v, { toValue: 1, duration: 400, easing: Easing.bezier(0.3, 1.6, 0.5, 1), useNativeDriver: true }).start(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <Animated.View style={[s.dot, { transform: [{ scale: v }] }]} accessibilityElementsHidden />;
}
const s = StyleSheet.create({
  emptyGo: { backgroundColor: C.blue, borderRadius: 999, paddingHorizontal: 18, height: 44, alignItems: 'center', justifyContent: 'center' },
  emptyGoT: { color: '#fff', fontWeight: '800', fontSize: 15 },
  emptyAlt: { backgroundColor: C.tint, borderRadius: 999, paddingHorizontal: 18, height: 44, alignItems: 'center', justifyContent: 'center' },
  emptyAltT: { color: C.blueInk, fontWeight: '800', fontSize: 15 },
  // Fraunces, like the Crossroads, Discover and Me titles (approved type system: screen titles, cities, names).
  h1: { fontFamily: F.display, fontSize: TYPE.title, letterSpacing: -0.6, color: C.ink, paddingHorizontal: 16, marginBottom: 8 },
  label: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, color: C.mute, paddingHorizontal: 16, marginBottom: 8 },
  fresh: { width: 72, alignItems: 'center' },
  ring: { width: 68, height: 68, borderRadius: 34, borderWidth: 3, borderColor: C.blue, overflow: 'hidden', backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' },
  ringT: { color: '#fff', fontWeight: '800', fontSize: 24 },
  freshB: { fontWeight: '700', fontSize: 13, marginTop: 8, color: C.ink }, freshS: { fontSize: 11, color: C.mute, fontWeight: '600' },
  name: { fontSize: 17, fontWeight: '700', color: C.ink },
  mutedT: { fontSize: 12, color: C.mute, fontWeight: '500' },
  last: { color: C.mute, marginTop: 2 }, lastUnread: { color: C.ink, fontWeight: '700' },
  same: { color: C.blueInk, fontWeight: '700', fontSize: 13, marginTop: 2 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.blue },
  meta: { color: C.mute, fontSize: 13 },
  empty: { padding: 24, gap: 6 }, emptyB: { fontSize: 18, fontWeight: '800', color: C.ink },
  endedRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginHorizontal: 16, marginBottom: 8, borderRadius: 18, backgroundColor: '#fff', opacity: 0.8 },
  error: { color: C.warn, backgroundColor: C.warnBg, padding: 12, margin: 16, borderRadius: 12 },
});
