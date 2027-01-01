// Native twin of components/SwipeDeck.tsx. Full-screen Discover (approved 19 Dec): the photo fills the screen and each
// photo says something different (lib/discoverPhoto). The swipe physics are unchanged and the web's own (../../../lib/swipe):
// commit past 35% of the card width or on a deliberate flick, gentle resistance past 40%, tilt = dx / 40, LIKE / PASS
// stamps fade in. Under reduced motion the card still follows the finger but leaves with a 120 ms fade.
import { yesLabel } from '../../../lib/yesTo';
import { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import CachedPhoto, { photoShape } from './Photo';
import { usePhotoFailed } from '../lib/usePhotoFailed';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { follow, verdict, tilt } from '../../../lib/swipe';
import { cardOverlap, overlapTag, roleLine, type SharedDay } from '../../../lib/overlap';
import { fmtDate } from '../../../lib/format';
import { isSmallScreen, layerFor, photoFit, stepPhoto } from '../../../lib/discoverPhoto';
import { LinearGradient } from 'expo-linear-gradient';
import Press from './Press';
import { IconHeart } from './Icons';
import { C, F, T_MOVE, T_REDUCED_FADE } from '../lib/motionTokens';
import { easeMove, reducedMotion } from '../lib/motion';
import { play } from '../lib/feedback';

export type Card = {
  id: string; first_name: string; age: number; role_title: string | null; role_category: string | null;
  home_city: string | null; bio: string | null; verified: boolean; photo_paths: string[] | null; shared: SharedDay[] | null;
};
const TONES = ['#46557c', '#6b5a4e', '#4f6458', '#5a6488', '#7a5a6e'];

export function overlapLabel(c: Card) {
  const o = cardOverlap(c.shared ?? []);
  return o ? `${o.lead}${o.more ? ` · +${o.more} more` : ''}` : null;
}

/** Where the words, buttons and tab bar sit, measured from the bottom of the screen. */
export function deckLayout(height: number, bottomInset: number) {
  const tab = Math.max(bottomInset, 12) + 6;          // the tab bar's own bottom (TabBar)
  const actions = tab + 64 + 18;                        // buttons sit above the tab bar
  const small = isSmallScreen(height);
  return { small, actions, text: actions + 66 + (small ? 10 : 18) };
}

/** Width / height of each photo, read from the image itself (nothing is stored). */
function useShapes(urls: string[]) {
  const [shapes, setShapes] = useState<Record<string, number>>({});
  useEffect(() => {
    let live = true;
    for (const u of urls) {
      if (!u || shapes[u] !== undefined) continue;
      photoShape(u).then((r) => { if (live) setShapes((m) => ({ ...m, [u]: r })); });
    }
    return () => { live = false; };
  }, [urls.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  return shapes;
}

function Photo({ uri, shape, top, width, tone, initial, shown, fail }: { uri?: string; shape?: number; top: number; width: number; tone: string; initial: string;
  shown: (u?: string) => u is string; fail: (u: string) => void }) {
  // A photo that fails to load shows the letter, as with no photo (31 Dec; web twin in components/SwipeDeck.tsx).
  if (!shown(uri)) return <View style={[StyleSheet.absoluteFill, s.center, { backgroundColor: tone }]}><Text style={s.ini}>{initial}</Text></View>;
  const fit = shape ? photoFit(shape, 1) : 'fill';
  if (fit === 'fill') return <CachedPhoto uri={uri} style={StyleSheet.absoluteFill} perfLabel="discover photo" onError={() => fail(uri)} />;
  // Square and landscape photos: the 4:5 card on a dark ground, so nothing important is cropped away.
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#141a2e' }]}>
      <CachedPhoto uri={uri} perfLabel="discover photo" onError={() => fail(uri)}
        style={{ position: 'absolute', left: 16, top, width: width - 32, aspectRatio: 4 / 5, borderRadius: 24 }} />
    </View>
  );
}

export default function SwipeDeck({ cards, shared = {}, photos, busy, onDecide, onOpen }: {
  cards: Card[]; shared?: Record<string, string[]>; photos: Record<string, string>; busy: boolean; onDecide: (card: Card, like: boolean) => Promise<boolean>; onOpen?: (card: Card) => void;
}) {
  const { width: screenW, height: screenH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { shown, fail } = usePhotoFailed();
  const L = deckLayout(screenH, insets.bottom);
  const top = cards[0], next = cards[1];
  const x = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const heart = useRef(new Animated.Value(1)).current;   // the like heart pops once (240 ms)
  const [leaving, setLeaving] = useState(false);
  const [at, setAt] = useState<{ id?: string; i: number }>({ i: 0 });   // which photo of the top card is showing
  const st = useRef({ leaving: false, busy, cardW: screenW, lastMove: 0, top }); st.current = { ...st.current, leaving, busy, cardW: screenW, top };
  useEffect(() => { x.setValue(0); fade.setValue(1); }, [top?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const paths = top?.photo_paths ?? [];
  const urls = paths.map((p) => photos[p]);
  const shapes = useShapes([...urls, next?.photo_paths?.[0] ? photos[next.photo_paths[0]] : ''].filter(Boolean) as string[]);
  const i = at.id === top?.id ? Math.min(at.i, Math.max(0, paths.length - 1)) : 0;

  const spring = () => Animated.timing(x, { toValue: 0, duration: 280, easing: (t) => 1 - Math.pow(1 - t, 3), useNativeDriver: true }).start();

  async function commit(like: boolean) {
    const card = st.current.top;
    if (!card || st.current.leaving || st.current.busy) return;
    setLeaving(true); st.current.leaving = true;
    if (like) play('like');
    if (like && !reducedMotion()) Animated.sequence([
      Animated.timing(heart, { toValue: 1.25, duration: 120, easing: easeMove, useNativeDriver: true }),
      Animated.timing(heart, { toValue: 1, duration: 120, easing: easeMove, useNativeDriver: true })]).start();
    if (reducedMotion()) Animated.timing(fade, { toValue: 0, duration: T_REDUCED_FADE, useNativeDriver: true }).start();
    else Animated.timing(x, { toValue: (like ? 1 : -1) * (screenW + 200), duration: T_MOVE, useNativeDriver: true }).start();
    const ok = await onDecide(card, like);
    if (!ok) { fade.setValue(1); spring(); }   // save failed: bring the card back
    setLeaving(false); st.current.leaving = false;
  }
  const commitRef = useRef(commit); commitRef.current = commit;

  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => !st.current.leaving && !st.current.busy && Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderMove: (e, g) => { st.current.lastMove = e.nativeEvent.timestamp; x.setValue(follow(g.dx, st.current.cardW)); },
    onPanResponderRelease: (e, g) => {
      const still = e.nativeEvent.timestamp - st.current.lastMove > 80;   // finger paused before lifting: not a flick
      const v = verdict(g.dx, still ? 0 : g.vx, st.current.cardW);
      if (v) commitRef.current(v === 'like'); else spring();
    },
    onPanResponderTerminate: () => spring(),
    onPanResponderTerminationRequest: () => false,   // a swipe in progress is not handed to the screen behind (iPhone QA, 19 Dec)
  })).current;

  if (!top) return null;
  const rotate = x.interpolate({ inputRange: [-1000, 1000], outputRange: [`${tilt(-1000)}deg`, `${tilt(1000)}deg`] });
  const w4 = Math.max(1, screenW * 0.4);
  const likeOp = x.interpolate({ inputRange: [0, w4], outputRange: [0, 1], extrapolate: 'clamp' });
  const passOp = x.interpolate({ inputRange: [-w4, 0], outputRange: [1, 0], extrapolate: 'clamp' });
  const calm = reducedMotion();
  const label = overlapLabel(top);
  const shared = top.shared ?? [];
  const layer = layerFor(i, shared.length > 0);
  const cardTop = insets.top + 92;
  const role = roleLine(top.role_title, top.role_category);
  const nextUri = next?.photo_paths?.[0] ? photos[next.photo_paths[0]] : undefined;
  const go = (d: -1 | 1) => setAt({ id: top.id, i: Math.max(0, Math.min(paths.length - 1, i + d)) });

  return (
    <View style={StyleSheet.absoluteFill}>
      {next && <View style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Photo uri={nextUri} shape={nextUri ? shapes[nextUri] : undefined} top={cardTop} width={screenW} tone={TONES[next.first_name.length % TONES.length]} initial={next.first_name.charAt(0)} shown={shown} fail={fail} /></View>}
      <Animated.View key={top.id} {...pan.panHandlers}
        style={[StyleSheet.absoluteFill, { opacity: fade, transform: calm ? [{ translateX: x }] : [{ translateX: x }, { rotate }] }]}
        accessible accessibilityLabel={`${top.first_name}, ${top.age}. Photo ${i + 1} of ${Math.max(1, paths.length)}. Swipe right to like, left to pass.`}
        accessibilityActions={[{ name: 'activate', label: 'Open profile' }, { name: 'increment', label: 'Next photo' }, { name: 'decrement', label: 'Previous photo' },
          { name: 'like', label: `Like ${top.first_name}` }, { name: 'pass', label: `Pass on ${top.first_name}` }]}
        onAccessibilityAction={(e) => {
          const a = e.nativeEvent.actionName;
          if (a === 'activate') onOpen?.(top); else if (a === 'increment') go(1); else if (a === 'decrement') go(-1); else commit(a === 'like');
        }}>
        <Photo uri={urls[i]} shape={urls[i] ? shapes[urls[i]!] : undefined} top={cardTop} width={screenW} tone={TONES[top.first_name.length % TONES.length]} initial={top.first_name.charAt(0)} shown={shown} fail={fail} />
        <LinearGradient pointerEvents="none" colors={['rgba(8,12,26,0.6)', 'rgba(8,12,26,0)']} style={[s.fade, { top: 0, height: insets.top + 130 }]} />
        <LinearGradient pointerEvents="none" colors={['rgba(8,12,26,0)', 'rgba(8,12,26,0.78)', 'rgba(8,12,26,0.96)']} locations={[0, 0.42, 0.78]}
          style={[s.fade, { bottom: 0, height: L.small ? 420 : 560 }]} />
        {/* Tap the right of the photo for the next one, the left to go back. */}
        <Pressable style={StyleSheet.absoluteFill} accessible={false}
          onPress={(e) => setAt({ id: top.id, i: stepPhoto(i, paths.length, e.nativeEvent.locationX, screenW) })} />
        {paths.length > 1 && <View style={[s.bars, { top: insets.top + 72 }]} pointerEvents="none">
          {paths.map((_, k) => <View key={k} style={[s.bar, k === i && s.barOn]} />)}</View>}
        <Animated.Text style={[s.stamp, s.stampLike, { top: insets.top + 110, opacity: likeOp }]}>LIKE</Animated.Text>
        <Animated.Text style={[s.stamp, s.stampPass, { top: insets.top + 110, opacity: passOp }]}>PASS</Animated.Text>
        <View style={[s.words, { bottom: L.text }]} pointerEvents="none">
          {layer === 'identity' ? <>
            <View style={s.chips}>
              <Text style={[s.chipBlue, !label && s.offRoute]} numberOfLines={1}>{label ?? 'Not on your route yet'}</Text>
              {top.verified && <Text style={s.chipGreen}>Work checked</Text>}
            </View>
            <Text style={[s.name, L.small && s.nameSmall]} accessible accessibilityLabel={`${top.first_name}, ${top.age}`}>{top.first_name} <Text style={s.age}>{top.age}</Text></Text>
            {(role || top.home_city) ? <Text style={s.role} numberOfLines={1}>{[role, top.home_city ? `based in ${top.home_city}` : ''].filter(Boolean).join(' · ')}</Text> : null}
            {/* Say yes to: shared picks only (the full list is on the profile), at most two plus a count. */}
            {shared[top.id]?.length ? <View style={s.yesRow} accessible accessibilityLabel={`You both say yes to ${shared[top.id].map(yesLabel).join(', ')}`}>
              <Text style={s.yesK}>YOU BOTH</Text>
              {shared[top.id].slice(0, 2).map((k) => <Text key={k} style={s.yesChip} numberOfLines={1}>{yesLabel(k)}</Text>)}
              {shared[top.id].length > 2 ? <Text style={s.yesChip}>+{shared[top.id].length - 2}</Text> : null}
            </View> : null}
            {top.bio ? <>
              <Text style={s.k}>{top.first_name.toUpperCase()}’S PERFECT OFF DAY</Text>
              <Text style={s.quote} numberOfLines={L.small ? 1 : 2}>“{top.bio}”</Text>
            </> : null}
          </> : <>
            <Text style={s.nameRow}>{top.first_name} <Text style={s.age2}>{top.age}{label && layer === 'name' ? `  ·  ${label}` : ''}</Text></Text>
            {layer === 'cross' && <View style={s.glass}>
              <Text style={s.k}>WHERE YOU CROSS PATHS</Text>
              {shared.slice(0, L.small ? 1 : 2).map((d) => {
                const t = overlapTag(d.my_day as never, d.their_day as never);
                return <View key={d.date} style={s.crossRow}>
                  <Text style={s.crossCity} numberOfLines={1}>{d.city} <Text style={s.crossDate}>· {fmtDate(d.date)}</Text></Text>
                  <Text style={[s.crossTag, t.on && { color: '#fff' }]} numberOfLines={1}>{t.on ? 'Both off' : t.text}</Text></View>;
              })}
              {shared.length > (L.small ? 1 : 2) && <Text style={s.crossMore}>+{shared.length - (L.small ? 1 : 2)} more</Text>}
            </View>}
          </>}
        </View>
      </Animated.View>
      <View style={[s.actions, { bottom: L.actions }]}>
        <Press style={s.pass} accessibilityRole="button" accessibilityLabel={`Pass on ${top.first_name}`} disabled={busy || leaving} busy={busy || leaving} onPress={() => commit(false)}>
          <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={C.ink} strokeWidth={2.6} strokeLinecap="round"><Path d="M6 6l12 12M18 6L6 18" /></Svg></Press>
        <Press style={s.full} accessibilityRole="button" accessibilityLabel={`Open ${top.first_name}'s profile`} onPress={() => onOpen?.(top)}>
          <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.8} strokeLinecap="round"><Path d="M6 15l6-6 6 6" /></Svg>
          <Text style={s.fullT}>Full profile</Text></Press>
        <Press style={s.like} accessibilityRole="button" accessibilityLabel={`Like ${top.first_name}`} disabled={busy || leaving} busy={busy || leaving} onPress={() => commit(true)}>
          {/* The brand's white heart as a drawing: the ♥ character renders as a red emoji on Android. */}
          <Animated.View style={{ transform: [{ scale: heart }] }}><IconHeart size={28} /></Animated.View></Press>
      </View>
    </View>
  );
}

const GLASS = { backgroundColor: 'rgba(255,255,255,.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,.24)' } as const;
const s = StyleSheet.create({
  yesRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 8 },
  yesK: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8, color: 'rgba(255,255,255,.8)' },
  yesChip: { fontSize: 13, fontWeight: '700', color: C.blueInk, backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, overflow: 'hidden', maxWidth: 220 },
  center: { alignItems: 'center', justifyContent: 'center' },
  ini: { fontFamily: F.display, fontSize: 140, color: 'rgba(255,255,255,.55)', marginBottom: 220 },
  fade: { position: 'absolute', left: 0, right: 0 },
  bars: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', gap: 4 },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,.38)' },
  barOn: { backgroundColor: '#fff' },
  stamp: { position: 'absolute', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 12, fontSize: 30, fontWeight: '800', letterSpacing: 2, backgroundColor: 'rgba(255,255,255,.92)', borderWidth: 3, overflow: 'hidden' },
  stampLike: { left: 22, color: C.blue, borderColor: C.blue, transform: [{ rotate: '-12deg' }] },
  stampPass: { right: 22, color: C.mute, borderColor: C.mute, transform: [{ rotate: '12deg' }] },
  words: { position: 'absolute', left: 20, right: 20, gap: 6 },
  chips: { flexDirection: 'row', gap: 8, marginBottom: 4, flexWrap: 'wrap' },
  chipBlue: { backgroundColor: '#fff', color: C.blueInk, fontSize: 12, fontWeight: '800', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6, overflow: 'hidden', maxWidth: '100%' },
  offRoute: { color: C.mute },
  chipGreen: { backgroundColor: C.goodBg, color: C.good, fontSize: 12, fontWeight: '700', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6, overflow: 'hidden' },
  name: { fontFamily: F.display, fontSize: 46, lineHeight: 52, letterSpacing: -0.8, color: '#fff' },
  nameSmall: { fontSize: 38, lineHeight: 44 },
  age: { fontFamily: undefined, fontSize: 24, fontWeight: '600', color: 'rgba(255,255,255,.78)' },
  role: { fontSize: 16, fontWeight: '600', color: 'rgba(255,255,255,.92)' },
  k: { marginTop: 8, fontSize: 11, fontWeight: '800', letterSpacing: 1.3, color: 'rgba(255,255,255,.66)' },
  quote: { fontFamily: F.displayItalic, fontSize: 19, lineHeight: 25, color: '#fff' },
  nameRow: { fontFamily: F.display, fontSize: 26, color: '#fff' },
  age2: { fontFamily: undefined, fontSize: 15, fontWeight: '600', color: 'rgba(255,255,255,.8)' },
  glass: { ...GLASS, borderRadius: 20, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 12, gap: 6, marginTop: 4 },
  crossRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 },
  crossCity: { flex: 1, fontFamily: F.display, fontSize: 19, color: '#fff' },
  crossDate: { fontFamily: undefined, fontSize: 15, color: 'rgba(255,255,255,.85)' },
  crossTag: { fontSize: 14, fontWeight: '700', color: 'rgba(255,255,255,.78)', maxWidth: '45%' },
  crossMore: { fontSize: 13, fontWeight: '700', color: 'rgba(255,255,255,.78)' },
  actions: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 20 },
  pass: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 11, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  full: { ...GLASS, height: 44, paddingHorizontal: 16, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 6 },
  fullT: { color: '#fff', fontSize: 14, fontWeight: '700' },
  like: { width: 66, height: 66, borderRadius: 33, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center',
    shadowColor: C.blue, shadowOpacity: 0.5, shadowRadius: 13, shadowOffset: { width: 0, height: 10 }, elevation: 8 },
});
