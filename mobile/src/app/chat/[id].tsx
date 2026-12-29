// Chat: the same `messages` table, live channel ('chat-' + match id) and read-marking as the website, so web and app
// talk to each other, typing dots included. Members can only insert match_id and body (the database fills
// sender_id). Step 5 of the approved motion build (1 Dec 2026): your message shows at once as "Sending…", then
// "Sent"; on failure it stays, marked "Not sent", with Retry and Delete. Replies arrive with a soft rise, after a
// typing indicator. The typing signal is an empty broadcast: never stored.
import { useCallback, useEffect, useRef, useState } from 'react';
import { screenTimer, timeAction } from '../../lib/perf';
import { Animated, Easing, FlatList, Keyboard, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import Avatar from '../../components/Avatar';
import Skeleton from '../../components/Skeleton';
import ActionMenu from '../../components/ActionMenu';
import PlanCard from '../../components/PlanCard';
import PlanSheet from '../../components/PlanSheet';
import ShareDateSheet from '../../components/ShareDateSheet';
import { sendToFriend } from '../../lib/share';
import { usePhotoUrls } from '../../lib/photos';
import { hurtful, scamSignal, SCAM_COPY } from '../../../../lib/safetyText';
import { starters } from '../../../../lib/starters';
import { chatLead } from '../../../../lib/overlap';
import { chatStamps } from '../../../../lib/chatTime';
import { fmtDate, localDateOf, type Card, type Shared } from '../../../../lib/format';
import { type Plan, shareText, nextSharePlan } from '../../../../lib/plans';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';
import { ownChannel, sharedChannel } from '../../lib/realtime';
import Press from '../../components/Press';
import { useSession } from '../../lib/session';
import { limitMessage } from '../../../../lib/errors';
import { PAUSED_ACTION, isPausedError } from '../../../../lib/pause';
import { recheckPause, usePauseState } from '../../lib/pauseState';
import { C, T_MOVE, T_REDUCED_FADE } from '../../lib/motionTokens';
import { easeEnter, reducedMotion, useReducedMotion } from '../../lib/motion';
import { buzz, play } from '../../lib/feedback';

type Msg = { id: number; sender_id: string; body: string; created_at: string };
type Out = { key: string; body: string; state: 'sending' | 'failed' };
type Row = { k: string; at?: string; m?: Msg; i?: number; o?: Out; p?: Plan; typing?: true };
type Other = { other_id: string; first_name: string; photo_path: string | null; next_shared: string | null };
type Ended = { first_name: string; other_id: string; ended_at: string };
const PAGE = 50;
const TYPING_SEND_EVERY = 2000;  // tell the other person at most every 2 s while you type (same as web)
const TYPING_SHOW_FOR = 3500;    // show their typing dots for 3.5 s after the last signal (same as web)

function Arrive({ fresh, children }: { fresh: boolean; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(fresh ? 0 : 1)).current;
  useEffect(() => { if (fresh) Animated.timing(v, { toValue: 1, duration: reducedMotion() ? T_REDUCED_FADE : T_MOVE, easing: easeEnter, useNativeDriver: true }).start(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const y = v.interpolate({ inputRange: [0, 1], outputRange: [reducedMotion() ? 0 : 8, 0] });
  return <Animated.View style={{ opacity: v, transform: [{ translateY: y }] }}>{children}</Animated.View>;
}

function Typing({ name }: { name: string }) {
  const reduced = useReducedMotion();
  const dots = [useRef(new Animated.Value(0)).current, useRef(new Animated.Value(0)).current, useRef(new Animated.Value(0)).current];
  useEffect(() => {
    if (reduced) return;
    const loops = dots.map((d, i) => Animated.loop(Animated.sequence([Animated.delay(i * 150),
      Animated.timing(d, { toValue: 1, duration: 330, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(d, { toValue: 0, duration: 330, easing: Easing.inOut(Easing.ease), useNativeDriver: true }), Animated.delay(440 - i * 150)])));
    loops.forEach((l) => l.start()); return () => loops.forEach((l) => l.stop());
  }, [reduced]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={[s.bubble, s.theirs, s.typing]} accessibilityLabel={`${name} is typing`} accessibilityLiveRegion="polite">
      {dots.map((d, i) => <Animated.View key={i} style={[s.dot, reduced ? { opacity: 0.7 } : {
        opacity: d.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
        transform: [{ translateY: d.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }] }]} />)}
    </View>
  );
}

export default function Chat() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const { session } = useSession();
  const me = session?.user.id;
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [outbox, setOutbox] = useState<Out[]>([]);
  const [sentId, setSentId] = useState<number | null>(null);
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { paused } = usePauseState();   // emergency pause: sending and new plans stop; Share My Date and the menu don't
  const list = useRef<FlatList<Row>>(null);
  const [perfReady] = useState(() => screenTimer('chat'));
  // iPhone QA, 19 Dec: the conversation stays on the latest message when the keyboard opens and while plan cards
  // load in; once you scroll up to read, it stays where you are. With the keyboard open the composer drops the
  // home-bar space (it sat a finger's width above the keyboard).
  const atEnd = useRef(true);
  const [kbOpen, setKbOpen] = useState(false);
  const toEnd = useCallback((animated = false) => {
    if (!atEnd.current) return;
    list.current?.scrollToEnd({ animated });
    setTimeout(() => { if (atEnd.current) list.current?.scrollToEnd({ animated: false }); }, 120);   // after tall cards measure
  }, []);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKbOpen(true));
    const shown = Keyboard.addListener('keyboardDidShow', () => toEnd(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKbOpen(false));
    return () => { show.remove(); shown.remove(); hide.remove(); };
  }, [toEnd]);
  const chan = useRef<RealtimeChannel | null>(null);
  const typingOff = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastTypingSent = useRef(0);
  const insets = useSafeAreaInsets();
  const [other, setOther] = useState<Other | null | undefined>(undefined);
  const [ended, setEnded] = useState<Ended | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [shared, setShared] = useState<Shared[]>([]);
  const [bio, setBio] = useState<string | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [counter, setCounter] = useState<Plan | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [nudge, setNudge] = useState(false);
  const urls = usePhotoUrls(other?.photo_path ? [other.photo_path] : []);
  const who = other?.first_name || ended?.first_name || name || 'them';
  const loadPlans = useCallback(async () => {
    if (!id) return;
    const { data } = await supabase.from('plans').select('*, city:cities(name, region, country, timezone)').eq('match_id', id).order('created_at');
    const all = (data ?? []) as unknown as Plan[];
    setPlans(all);
    const accepted = all.filter((x) => x.status === 'accepted').map((x) => x.id);
    if (!accepted.length) return;
    const { data: mine } = await supabase.from('meet_checkins').select('plan_id, met').in('plan_id', accepted);
    setAnswers(Object.fromEntries((mine ?? []).map((a) => [a.plan_id as string, a.met as boolean])));
  }, [id]);
  useEffect(() => {
    if (!id) return;
    supabase.rpc('my_matches').then(async ({ data }) => {
      const live = ((data ?? []) as (Other & { match_id: string })[]).find((m) => m.match_id === id) ?? null;
      if (!live) {
        const { data: e } = await supabase.rpc('ended_matches');
        setEnded(((e ?? []) as (Ended & { match_id: string })[]).find((m) => m.match_id === id) ?? null);
      }
      setOther(live);
    });
    loadPlans();
    const ch = ownChannel('plans-' + id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'plans', filter: `match_id=eq.${id}` }, () => loadPlans()).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id, loadPlans]);
  useEffect(() => {
    if (!other) return;
    supabase.rpc('get_profile_card', { target: other.other_id }).then(({ data }) => {
      const card = ((data ?? []) as Card[])[0]; setShared(card?.shared ?? []); setBio(card?.bio ?? null);
    });
  }, [other]);
  const nextPlan = nextSharePlan(plans);
  function shareDate() { if (nextPlan) sendToFriend(shareText(nextPlan, who)); else setShareOpen(true); }

  useEffect(() => {
    if (!id) return;
    supabase.from('messages').select('id, sender_id, body, created_at').eq('match_id', id)
      .order('id', { ascending: false }).limit(PAGE)
      .then(({ data, error: e }) => {
        if (e) setError('Could not load this chat. Go back and try again.');
        else { setMsgs(((data ?? []) as Msg[]).reverse()); perfReady(); }
        setLoaded(true);
      });
    supabase.rpc('mark_match_read', { target_match: id });
    const ch = sharedChannel('chat-' + id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `match_id=eq.${id}` }, (p) => {
        const m = p.new as Msg;
        setMsgs((all) => (all.some((x) => x.id === m.id) ? all : [...all, m]));
        if (m.sender_id !== me) { setFresh((f) => new Set(f).add(m.id)); setTyping(false); play('msg'); }
        supabase.rpc('mark_match_read', { target_match: id });
      })
      .on('broadcast', { event: 'typing' }, () => {
        setTyping(true); clearTimeout(typingOff.current);
        typingOff.current = setTimeout(() => setTyping(false), TYPING_SHOW_FOR);
      })
      .subscribe();
    chan.current = ch;
    return () => { chan.current = null; clearTimeout(typingOff.current); supabase.removeChannel(ch); };
  }, [id, me]);

  function signalTyping() {
    const now = Date.now();
    if (now - lastTypingSent.current < TYPING_SEND_EVERY) return;
    lastTypingSent.current = now;
    chan.current?.send({ type: 'broadcast', event: 'typing', payload: {} });
  }

  // Show the message at once, then confirm it. On failure it stays, marked "Not sent", with Retry and Delete.
  async function deliver(o: Out) {
    setOutbox((l) => [...l.filter((x) => x.key !== o.key), { ...o, state: 'sending' }]);
    const { data, error: e } = await timeAction('send message', supabase.from('messages').insert({ match_id: id, body: o.body }).select('id, sender_id, body, created_at').single());
    if (e) {
      setOutbox((l) => l.map((x) => (x.key === o.key ? { ...x, state: 'failed' } : x)));
      setError(limitMessage(e));
      if (isPausedError(e)) recheckPause();
      play('err'); buzz('err');
      return;
    }
    setError(null);
    setOutbox((l) => l.filter((x) => x.key !== o.key));
    setMsgs((all) => (all.some((x) => x.id === (data as Msg).id) ? all : [...all, data as Msg]));
    setSentId((data as Msg).id);
    play('sent');
  }
  function send(confirmed = false) {
    atEnd.current = true;   // your own message always brings you back to the latest
    const body = text.trim();
    if (!body || !id) return;
    if (!confirmed && hurtful(body)) { setNudge(true); return; }
    setNudge(false); setText('');
    deliver({ key: `o${Date.now()}`, body, state: 'sending' });
  }

  const timeline: Row[] = [
    ...msgs.map((m, i) => ({ k: `m${m.id}`, at: m.created_at, m, i })),
    ...plans.map((pl) => ({ k: `p${pl.id}`, at: pl.created_at, p: pl })),
  ].sort((a, b) => a.at!.localeCompare(b.at!));
  // Times (19 Dec): a day divider when the day changes, a quiet time under the last message of a run (lib/chatTime).
  const stamps = chatStamps(timeline.map((r) => ({ at: r.at!, from: r.m ? r.m.sender_id : null })));
  const stampBy: Record<string, { day: string | null; time: string | null }> = Object.fromEntries(timeline.map((r, i) => [r.k, stamps[i]]));
  const withStamp = (item: Row, el: React.ReactNode) => {
    const st = stampBy[item.k];
    if (!st || (!st.day && !st.time)) return el;
    return (<View>
      {st.day ? <Text style={s.day} accessibilityRole="header">{st.day}</Text> : null}
      {el}
      {st.time ? <Text style={[s.time, item.m?.sender_id === me && { alignSelf: 'flex-end' }]}>{st.time}</Text> : null}
    </View>);
  };
  const rows: Row[] = [
    ...timeline,
    ...outbox.map((o) => ({ k: o.key, o })),
    ...(typing ? [{ k: 'typing', typing: true as const }] : []),
  ];
  const back = (
    <Press onPress={() => (router.canGoBack() ? router.back() : router.replace('/matches'))} accessibilityRole="button" accessibilityLabel="Back to messages" style={s.circle}>
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={C.ink} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round"><Path d="M15 5l-7 7 7 7" /></Svg></Press>);

  if (other === undefined) return <View style={[s.page, { paddingTop: insets.top + 6 }]}><Skeleton kind="rows" /></View>;
  if (other === null) {
    if (!ended) return (
      <View style={[s.page, s.center, { paddingTop: insets.top }]}>
        <Text style={s.closedB}>This chat is closed</Text>
        <Press onPress={() => router.replace('/matches')} accessibilityRole="button" style={s.linkBtn}><Text style={s.linkBtnT}>Back to matches</Text></Press>
      </View>);
    return (
      <View style={s.page}>
        <View style={[s.top, { paddingTop: insets.top + 6 }]}>{back}
          <Avatar name={ended.first_name} size={40} /><View><Text style={s.topB}>{ended.first_name}</Text><Text style={s.topS}>Chat ended {fmtDate(localDateOf(ended.ended_at))}</Text></View></View>
        <FlatList data={msgs} keyExtractor={(m) => `m${m.id}`} contentContainerStyle={s.list}
          renderItem={({ item: m }) => <View style={[s.bubble, m.sender_id === me ? s.mine : s.theirs]}><Text style={m.sender_id === me ? s.mineText : s.theirsText}>{m.body}</Text></View>}
          ListFooterComponent={<Text style={s.sys}>{ended.first_name} ended this chat. It stays here for 30 days in case you need to report something.</Text>} />
        <View style={[s.endedBar, { paddingBottom: insets.bottom + 12 }]}>
          <Press onPress={() => setMenuOpen(true)} accessibilityRole="button" style={s.reportBtn}><Text style={s.reportBtnT}>Report {ended.first_name}</Text></Press>
          <Text style={s.topS}>Reporting also blocks them. If you’re in danger, call your local emergency number (911 in the US).</Text>
        </View>
        <ActionMenu open={menuOpen} onClose={() => setMenuOpen(false)} name={ended.first_name} otherId={ended.other_id} startWith="report" />
      </View>);
  }
  const sub = chatLead(shared) ?? (other.next_shared ? `Same city · ${fmtDate(other.next_shared)}` : 'Matched');
  return (
    <KeyboardAvoidingView style={s.page} behavior="padding">
      <View style={[s.top, { paddingTop: insets.top + 6 }]}>
        {back}
        <Press onPress={() => router.push({ pathname: '/people/[id]', params: { id: other.other_id } })} accessibilityRole="button" accessibilityLabel={`Open ${other.first_name}'s profile`} style={s.who}>
          <Avatar name={other.first_name} url={other.photo_path ? urls[other.photo_path] : undefined} size={40} />
          <View style={{ flex: 1 }}><Text style={s.topB}>{other.first_name}</Text><Text style={s.topS} numberOfLines={1}>{sub}</Text></View>
        </Press>
        <Press onPress={() => setMenuOpen(true)} accessibilityRole="button" accessibilityLabel={`Options for ${other.first_name}`} style={s.circle}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill={C.ink}><Circle cx={5} cy={12} r={2} /><Circle cx={12} cy={12} r={2} /><Circle cx={19} cy={12} r={2} /></Svg></Press>
      </View>
      <FlatList
        ref={list}
        data={rows}
        keyExtractor={(r) => r.k}
        contentContainerStyle={s.list}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        onContentSizeChange={() => toEnd()}
        onLayout={() => toEnd()}
        scrollEventThrottle={64}
        onScroll={(e) => { const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent; atEnd.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 80; }}
        ListHeaderComponent={<>{shared[0] && <Press onPress={() => router.push({ pathname: '/day/[date]', params: { date: shared[0].date } })} accessibilityRole="link" style={{ alignSelf: 'center', minHeight: 36, justifyContent: 'center' }}><Text style={[s.sys, { color: C.blueInk, fontWeight: '800' }]}>Open your day in {shared[0].city}, {fmtDate(shared[0].date)} →</Text></Press>}<Text style={s.sys}>You matched. Keep first meetups in public places, and tell a friend or someone you work with where you’re going.</Text></>}
        renderItem={({ item }) => withStamp(item, (() => {
          if (item.typing) return <Typing name={who} />;
          if (item.p) return <PlanCard plan={item.p} me={me} name={who} answer={answers[item.p.id]} onChange={loadPlans} onSuggest={(p) => { setCounter(p); setPlanOpen(true); }} />;
          if (item.o) return (
            <View style={s.wrapMine}>
              <View style={[s.bubble, s.mine, item.o.state === 'sending' ? s.pending : s.failed]}>
                <Text style={item.o.state === 'failed' ? s.theirsText : s.mineText}>{item.o.body}</Text>
              </View>
              {item.o.state === 'sending' ? <Text style={s.status} accessibilityLiveRegion="polite">Sending…</Text> : (
                <View style={s.failRow} accessibilityRole="alert">
                  <Text style={[s.status, s.failText]}>Not sent.</Text>
                  <Press onPress={() => deliver(item.o!)} accessibilityRole="button" style={s.statusBtn}><Text style={s.statusBtnT}>Retry</Text></Press>
                  <Press onPress={() => setOutbox((l) => l.filter((x) => x.key !== item.o!.key))} accessibilityRole="button" style={s.statusBtn}><Text style={s.statusBtnT}>Delete</Text></Press>
                </View>
              )}
            </View>
          );
          const m = item.m!, mine = m.sender_id === me;
          const scam = !mine ? scamSignal(m.body, item.i ?? 0) : null;
          return (
            <Arrive fresh={fresh.has(m.id)}>
              <View style={mine ? s.wrapMine : undefined}>
                <View style={[s.bubble, mine ? s.mine : s.theirs]}><Text style={mine ? s.mineText : s.theirsText}>{m.body}</Text></View>
                {mine && m.id === sentId && outbox.length === 0 && <Text style={s.status}>Sent</Text>}
                {scam && <View style={s.scam} accessibilityRole="text"><Text style={s.scamT}><Text style={{ fontWeight: '800' }}>Be careful.</Text> {SCAM_COPY[scam]} </Text>
                  <Press onPress={() => setReportOpen(true)} accessibilityRole="button"><Text style={[s.scamT, { fontWeight: '700', textDecorationLine: 'underline' }]}>Report {who}</Text></Press></View>}
              </View>
            </Arrive>
          );
        })())}
        ListFooterComponent={loaded && msgs.length === 0 && plans.length === 0 ? (
          <View style={s.starters} accessibilityLabel="Conversation starters">
            <Text style={s.startersK}>Not sure what to say? Tap one to edit it.</Text>
            {starters(shared[0], bio).map((t) => <Press key={t} onPress={() => setText(t)} accessibilityRole="button" style={s.starter}><Text style={s.starterT}>{t}</Text></Press>)}
          </View>) : undefined}
      />
      {error && <Text style={s.error} accessibilityRole="alert">{error}</Text>}
      <View style={[s.composerWrap, { paddingBottom: kbOpen ? 8 : Math.max(insets.bottom, 10) }]}>
        {/* U6 (approved 23 Dec): while typing, the two shortcuts step aside so a new plan card or message isn't hidden on
            small phones; they come back when the keyboard closes. Share My Date stays in the ⋯ menu the whole time. */}
        {!kbOpen && <View style={s.chatbar} testID="chat-shortcuts">
          {shared.length > 0 && <Press onPress={() => { setCounter(null); setPlanOpen(true); }} disabled={paused} accessibilityState={{ disabled: paused }} accessibilityRole="button" style={[s.chip, paused && s.off]}><Text style={s.chipT}>Plan our off day</Text></Press>}
          <Press onPress={shareDate} accessibilityRole="button" style={s.chip}><Text style={s.chipT}>Share My Date</Text></Press>
        </View>}
        {nudge && (
          <View style={s.nudge} accessibilityRole="alert">
            <Text style={s.nudgeT}><Text style={{ fontWeight: '800' }}>Are you sure?</Text> This might come across as hurtful. Messages like this get reported.</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <Press onPress={() => setNudge(false)} accessibilityRole="button" style={s.nudgeB}><Text style={s.nudgeBT}>Edit</Text></Press>
              <Press onPress={() => send(true)} accessibilityRole="button" style={[s.nudgeB, { backgroundColor: '#6b3d00' }]}><Text style={[s.nudgeBT, { color: '#fff' }]}>Send anyway</Text></Press>
            </View>
          </View>)}
        {paused && <Text style={s.pausedNote} accessibilityRole="text">{PAUSED_ACTION}</Text>}
        <View style={s.composer}>
          <TextInput style={[s.input, paused && s.off]} testID="chat-input" editable={!paused} value={text} onChangeText={(t) => { setText(t); setNudge(false); if (t) signalTyping(); }} placeholder={`Message ${who}`}
            multiline maxLength={2000} accessibilityLabel={`Message ${who}`} />
          <Press accessibilityRole="button" style={[s.send, (!text.trim() || paused) && { backgroundColor: '#e9eaf0' }]} disabled={!text.trim() || paused} accessibilityState={{ disabled: !text.trim() || paused }} onPress={() => send()} accessibilityLabel="Send">
            <Text style={[s.sendText, (!text.trim() || paused) && { color: '#8a8c99' }]}>Send</Text>
          </Press>
        </View>
      </View>
      <ActionMenu open={menuOpen} onClose={() => setMenuOpen(false)} name={who} otherId={other.other_id} matchId={id} onShareDate={shareDate} />
      <ActionMenu open={reportOpen} onClose={() => setReportOpen(false)} name={who} otherId={other.other_id} matchId={id} startWith="report" />
      <ShareDateSheet open={shareOpen} onClose={() => setShareOpen(false)} name={who} />
      <PlanSheet open={planOpen} onClose={() => { setPlanOpen(false); setCounter(null); }} matchId={id!} name={who} shared={shared} onSent={loadPlans} counter={counter} />
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.page },
  center: { alignItems: 'center', justifyContent: 'center', gap: 12 },
  closedB: { fontSize: 18, fontWeight: '800', color: C.ink },
  linkBtn: { minHeight: 44, justifyContent: 'center' }, linkBtnT: { color: C.blueInk, fontWeight: '700', fontSize: 15 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingBottom: 10, backgroundColor: C.page, borderBottomWidth: 1, borderBottomColor: C.line },
  circle: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  topB: { fontWeight: '800', fontSize: 16, color: C.ink }, topS: { fontSize: 12, color: C.mute },
  sys: { alignSelf: 'center', textAlign: 'center', color: C.mute, fontSize: 12, fontWeight: '600', marginVertical: 6, paddingHorizontal: 12 },
  list: { padding: 16, gap: 8, flexGrow: 1 },
  wrapMine: { alignItems: 'flex-end', gap: 2 },
  bubble: { maxWidth: '78%', paddingHorizontal: 13, paddingVertical: 10, borderRadius: 16 },
  mine: { alignSelf: 'flex-end', backgroundColor: C.blue, borderBottomRightRadius: 4 },
  theirs: { alignSelf: 'flex-start', backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderBottomLeftRadius: 4 },
  pending: { opacity: 0.72 },
  failed: { backgroundColor: '#fff', borderWidth: 2, borderColor: '#e0573c' },
  mineText: { color: '#fff', fontSize: 15 },
  theirsText: { color: C.ink, fontSize: 15 },
  status: { fontSize: 12, fontWeight: '600', color: C.mute },
  day: { alignSelf: 'center', fontSize: 12, fontWeight: '700', color: C.mute, marginTop: 10, marginBottom: 6 },
  time: { fontSize: 11, color: C.mute, marginTop: 3, marginHorizontal: 4 },
  failRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  failText: { color: '#b3361b' },
  statusBtn: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 4 },
  statusBtnT: { fontSize: 12, fontWeight: '800', color: C.blueInk, textDecorationLine: 'underline' },
  typing: { flexDirection: 'row', gap: 4, alignItems: 'center', paddingVertical: 14, paddingHorizontal: 16 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#9a9db0' },
  scam: { alignSelf: 'flex-start', maxWidth: '86%', backgroundColor: '#fff5e6', borderRadius: 14, paddingVertical: 9, paddingHorizontal: 12, marginTop: 4 },
  scamT: { color: '#6b3d00', fontSize: 13, lineHeight: 18 },
  starters: { alignItems: 'flex-start', gap: 8, marginTop: 6 },
  startersK: { color: C.mute, fontWeight: '700', fontSize: 13 },
  starter: { borderWidth: 2, borderColor: C.tint, backgroundColor: '#fff', borderRadius: 18, paddingVertical: 10, paddingHorizontal: 14 },
  starterT: { color: C.blueInk, fontWeight: '700', fontSize: 14 },
  error: { color: C.warn, backgroundColor: C.warnBg, padding: 12, marginHorizontal: 16, borderRadius: 12 },
  composerWrap: { paddingHorizontal: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: '#fff' },
  chatbar: { flexDirection: 'row', gap: 8, paddingBottom: 8 },
  chip: { height: 44, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: C.blue, backgroundColor: '#fff', justifyContent: 'center' },
  chipT: { color: C.blueInk, fontSize: 13, fontWeight: '800' },
  off: { opacity: 0.5 },
  pausedNote: { color: C.mute, fontSize: 13, lineHeight: 18, marginBottom: 8, paddingHorizontal: 6 },
  nudge: { backgroundColor: '#fff5e6', borderRadius: 14, padding: 12, marginBottom: 8 },
  nudgeT: { color: '#6b3d00', fontSize: 14 },
  nudgeB: { borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: '#fff' }, nudgeBT: { color: '#6b3d00', fontWeight: '700', fontSize: 13 },
  composer: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, backgroundColor: C.page, paddingHorizontal: 16, paddingTop: 12, fontSize: 15 },
  send: { height: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: C.blue, justifyContent: 'center' },
  sendText: { color: '#fff', fontWeight: '700' },
  endedBar: { padding: 16, gap: 8, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: '#fff' },
  reportBtn: { height: 52, borderRadius: 14, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' }, reportBtnT: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
