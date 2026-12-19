// Discover: the website's own `discover_feed`, `like_member` and `pass_member` functions and the same overlap wording,
// so who you see, and why, is identical on web and in the app. Step 2 of the approved motion build (1 Dec 2026):
// the steady swipe deck, a free 5-second Undo after a pass, and a warm end of the deck instead of an empty screen.
// Photos come from the private bucket as short-lived signed links, only where the database allows it.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { supabase } from '../lib/supabase';
import { UNDO_FOR_MS } from '../../../lib/swipe';
import SwipeDeck, { type Card } from '../components/SwipeDeck';
import Press from '../components/Press';
import MatchScreen from '../components/MatchScreen';
import Skeleton from '../components/Skeleton';
import TabBar from '../components/TabBar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, T_MOVE, T_REDUCED_FADE } from '../lib/motionTokens';
import { easeEnter, reducedMotion } from '../lib/motion';

export default function Discover() {
  const [cards, setCards] = useState<Card[] | null>(null);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [match, setMatch] = useState<{ id: string; name: string; city?: string; date?: string; myDay?: string; theirDay?: string; photo?: string } | null>(null);
  const [undo, setUndo] = useState<Card | null>(null);   // the last pass, free to take back for 5 seconds
  const undoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const toast = useRef(new Animated.Value(0)).current;
  const insets = useSafeAreaInsets();

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('discover_feed', { max_results: 20 });
    if (e) setError('Could not load Discover. Pull down or try again shortly.');
    else setCards((data ?? []) as Card[]);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => () => clearTimeout(undoTimer.current), []);

  // Signed photo links for the top two cards.
  const want = [cards?.[0]?.photo_paths?.[0], cards?.[1]?.photo_paths?.[0]].filter((p): p is string => !!p && !photos[p]);
  useEffect(() => {
    for (const path of want) supabase.storage.from('photos').createSignedUrl(path, 3600)
      .then(({ data }) => { if (data?.signedUrl) setPhotos((m) => ({ ...m, [path]: data.signedUrl })); });
  }, [want.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!undo) return;
    toast.setValue(0);
    Animated.timing(toast, { toValue: 1, duration: reducedMotion() ? T_REDUCED_FADE : T_MOVE, easing: easeEnter, useNativeDriver: true }).start();
  }, [undo]); // eslint-disable-line react-hooks/exhaustive-deps

  async function decide(card: Card, like: boolean): Promise<boolean> {
    setBusy(true); setError(null);
    const res = like ? await supabase.rpc('like_member', { target: card.id }) : await supabase.rpc('pass_member', { target: card.id });
    setBusy(false);
    if (res.error) { setError('That did not save. Try again.'); return false; }
    setCards((c) => (c ?? []).filter((x) => x.id !== card.id));
    clearTimeout(undoTimer.current);
    if (like) setUndo(null);
    else { setUndo(card); undoTimer.current = setTimeout(() => setUndo(null), UNDO_FOR_MS); }
    if (like && res.data) setMatch({ id: res.data as string, name: card.first_name, city: card.shared?.[0]?.city, date: card.shared?.[0]?.date, myDay: card.shared?.[0]?.my_day, theirDay: card.shared?.[0]?.their_day, photo: card.photo_paths?.[0] ? photos[card.photo_paths[0]] : undefined });
    if ((cards?.length ?? 0) <= 2) load();
    return true;
  }

  async function takeBack() {
    const card = undo; if (!card) return;
    clearTimeout(undoTimer.current); setUndo(null);
    const { data: me } = await supabase.auth.getUser();
    const { error: e } = await supabase.from('passes').delete().eq('user_id', me.user?.id ?? '').eq('target_id', card.id);
    if (e) { setError('Could not undo that pass. Try again.'); return; }
    setCards((c) => [card, ...(c ?? []).filter((x) => x.id !== card.id)]);
  }

  const offRoute = !!cards?.length && (cards[0].shared ?? []).length === 0;
  return (
    <View style={[s.wrap, { paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 12) + 88 }]}>
      <Text style={s.srOnly} accessibilityRole="header">Discover</Text>
      {error && <Text style={s.error} accessibilityRole="alert">{error}</Text>}
      {offRoute && <View style={s.divider} accessibilityRole="text">
        <Text style={s.dividerB}>That’s everyone on your route for now.</Text>
        <Text style={s.dividerT}>These people travel for work too, but don’t share a city and date with you yet.</Text></View>}
      {cards === null ? <Skeleton kind="card" />
        : cards.length ? <SwipeDeck cards={cards} photos={photos} busy={busy} onDecide={decide} onOpen={(c) => router.push({ pathname: '/people/[id]', params: { id: c.id } })} />
        : <View style={s.end}>
            <Text style={s.endB}>You’ve seen everyone for now</Text>
            <Text style={s.endT}>Add more dates to your route to meet people in more cities. New members show up here as soon as they’re approved.</Text>
            <Press onPress={() => router.push('/route')} accessibilityRole="link" style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={[s.endT, { color: C.blueInk, fontWeight: '800' }]}>Add travel dates →</Text></Press>
          </View>}
      {undo && (
        <Animated.View style={[s.toast, { opacity: toast, transform: reducedMotion() ? [] : [{ translateY: toast.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) }] }]}
          accessibilityLiveRegion="polite">
          <Text style={s.toastT}>Passed on {undo.first_name}</Text>
          <Press onPress={takeBack} accessibilityRole="button" accessibilityLabel={`Undo pass on ${undo.first_name}`} style={s.undoBtn}>
            <Text style={s.undoT}>Undo</Text></Press>
        </Animated.View>
      )}
      {match && <MatchScreen name={match.name} city={match.city} date={match.date} myDay={match.myDay} theirDay={match.theirDay} photo={match.photo}
        onPlan={() => { const id = match.id; setMatch(null); router.push({ pathname: '/chat/[id]', params: { id, name: match.name } }); }} onClose={() => setMatch(null)} />}
      <TabBar />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: 16, gap: 12, backgroundColor: C.page },
  srOnly: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  error: { color: C.warn, backgroundColor: C.warnBg, padding: 12, borderRadius: 12 },
  divider: { backgroundColor: C.tint, borderRadius: 14, padding: 12, gap: 2 },
  dividerB: { fontWeight: '700', color: C.blueInk }, dividerT: { color: C.blueInk, fontSize: 14 },
  end: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  endB: { fontSize: 20, fontWeight: '800', color: C.ink, textAlign: 'center' },
  endT: { fontSize: 15, color: C.mute, textAlign: 'center', lineHeight: 21 },
  toast: { position: 'absolute', top: 56, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#1c1f33',
    paddingLeft: 18, paddingRight: 6, paddingVertical: 6, borderRadius: 999, shadowColor: '#141623', shadowOpacity: 0.25, shadowRadius: 12, elevation: 8 },
  toastT: { color: '#fff', fontSize: 15 },
  undoBtn: { height: 44, paddingHorizontal: 18, borderRadius: 999, backgroundColor: '#fff', justifyContent: 'center' },
  undoT: { color: C.blue, fontWeight: '800', fontSize: 15 },
});
