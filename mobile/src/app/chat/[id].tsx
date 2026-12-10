// Chat: the same `messages` table, live channel ('chat-' + match id) and read-marking as the website, so web and app
// talk to each other, typing dots included. Members can only insert match_id and body (the database fills
// sender_id). Step 5 of the approved motion build (1 Dec 2026): your message shows at once as "Sending…", then
// "Sent"; on failure it stays, marked "Not sent", with Retry and Delete. Replies arrive with a soft rise, after a
// typing indicator. The typing signal is an empty broadcast: never stored.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, FlatList, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';
import Press from '../../components/Press';
import { useSession } from '../../lib/session';
import { limitMessage } from '../../../../lib/errors';
import { C, T_MOVE, T_REDUCED_FADE } from '../../lib/motionTokens';
import { easeEnter, reducedMotion, useReducedMotion } from '../../lib/motion';
import { buzz, play } from '../../lib/feedback';

type Msg = { id: number; sender_id: string; body: string; created_at: string };
type Out = { key: string; body: string; state: 'sending' | 'failed' };
type Row = { k: string; m?: Msg; o?: Out; typing?: true };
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
  const list = useRef<FlatList<Row>>(null);
  const chan = useRef<RealtimeChannel | null>(null);
  const typingOff = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastTypingSent = useRef(0);
  const who = name || 'them';

  useEffect(() => {
    if (!id) return;
    supabase.from('messages').select('id, sender_id, body, created_at').eq('match_id', id)
      .order('id', { ascending: false }).limit(PAGE)
      .then(({ data, error: e }) => {
        if (e) setError('Could not load this chat. Go back and try again.');
        else setMsgs(((data ?? []) as Msg[]).reverse());
        setLoaded(true);
      });
    supabase.rpc('mark_match_read', { target_match: id });
    const ch = supabase.channel('chat-' + id)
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
    const { data, error: e } = await supabase.from('messages').insert({ match_id: id, body: o.body }).select('id, sender_id, body, created_at').single();
    if (e) {
      setOutbox((l) => l.map((x) => (x.key === o.key ? { ...x, state: 'failed' } : x)));
      setError(limitMessage(e));
      play('err'); buzz('err');
      return;
    }
    setError(null);
    setOutbox((l) => l.filter((x) => x.key !== o.key));
    setMsgs((all) => (all.some((x) => x.id === (data as Msg).id) ? all : [...all, data as Msg]));
    setSentId((data as Msg).id);
    play('sent');
  }
  function send() {
    const body = text.trim();
    if (!body || !id) return;
    setText('');
    deliver({ key: `o${Date.now()}`, body, state: 'sending' });
  }

  const rows: Row[] = [
    ...msgs.map((m) => ({ k: `m${m.id}`, m })),
    ...outbox.map((o) => ({ k: o.key, o })),
    ...(typing ? [{ k: 'typing', typing: true as const }] : []),
  ];
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.page }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen options={{ title: name || 'Chat' }} />
      <FlatList
      contentInsetAdjustmentBehavior="automatic"
        ref={list}
        data={rows}
        keyExtractor={(r) => r.k}
        contentContainerStyle={s.list}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
        renderItem={({ item }) => {
          if (item.typing) return <Typing name={who} />;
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
          return (
            <Arrive fresh={fresh.has(m.id)}>
              <View style={mine ? s.wrapMine : undefined}>
                <View style={[s.bubble, mine ? s.mine : s.theirs]}><Text style={mine ? s.mineText : s.theirsText}>{m.body}</Text></View>
                {mine && m.id === sentId && outbox.length === 0 && <Text style={s.status}>Sent</Text>}
              </View>
            </Arrive>
          );
        }}
        ListEmptyComponent={loaded && !error ? <Text style={s.empty}>Say hello. You already know when you’re both free.</Text> : undefined}
      />
      {error && <Text style={s.error} accessibilityRole="alert">{error}</Text>}
      <View style={s.composer}>
        <TextInput style={s.input} value={text} onChangeText={(t) => { setText(t); if (t) signalTyping(); }} placeholder={name ? `Message ${name}` : 'Message'}
          multiline maxLength={2000} accessibilityLabel={name ? `Message ${name}` : 'Message'} />
        <Press accessibilityRole="button" style={[s.send, !text.trim() && { opacity: 0.4 }]} disabled={!text.trim()} onPress={send} accessibilityLabel="Send">
          <Text style={s.sendText}>Send</Text>
        </Press>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  list: { padding: 16, gap: 8 },
  wrapMine: { alignItems: 'flex-end', gap: 2 },
  bubble: { maxWidth: '78%', paddingHorizontal: 13, paddingVertical: 10, borderRadius: 16 },
  mine: { alignSelf: 'flex-end', backgroundColor: C.blue, borderBottomRightRadius: 4 },
  theirs: { alignSelf: 'flex-start', backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderBottomLeftRadius: 4 },
  pending: { opacity: 0.72 },
  failed: { backgroundColor: '#fff', borderWidth: 2, borderColor: '#e0573c' },
  mineText: { color: '#fff', fontSize: 15 },
  theirsText: { color: C.ink, fontSize: 15 },
  status: { fontSize: 12, fontWeight: '600', color: C.mute },
  failRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  failText: { color: '#b3361b' },
  statusBtn: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 4 },
  statusBtnT: { fontSize: 12, fontWeight: '800', color: C.blueInk, textDecorationLine: 'underline' },
  typing: { flexDirection: 'row', gap: 4, alignItems: 'center', paddingVertical: 14, paddingHorizontal: 16 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#9a9db0' },
  empty: { textAlign: 'center', color: C.mute, marginTop: 32 },
  error: { color: C.warn, backgroundColor: C.warnBg, padding: 12, marginHorizontal: 16, borderRadius: 12 },
  composer: { flexDirection: 'row', gap: 8, padding: 10, paddingBottom: 28, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: '#fff' },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, backgroundColor: C.page, paddingHorizontal: 16, paddingTop: 12, fontSize: 15 },
  send: { height: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: C.blue, justifyContent: 'center' },
  sendText: { color: '#fff', fontWeight: '700' },
});
