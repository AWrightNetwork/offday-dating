// Native twin of components/SwipeDeck.tsx. The physics are the web's own (../../../lib/swipe): commit past 35% of the
// card width or on a deliberate flick, gentle resistance past 40%, tilt = dx / 40, LIKE / PASS stamps fade in.
// Under reduced motion the card still follows the finger (that is the gesture itself) but leaves with a 120 ms fade.
import { useEffect, useRef, useState } from 'react';
import { Animated, Image, PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { follow, verdict, tilt } from '../../../lib/swipe';
import { cardOverlap, roleLine, type SharedDay } from '../../../lib/overlap';
import { LinearGradient } from 'expo-linear-gradient';
import Press from './Press';
import { IconHeart } from './Icons';
import { C, F, TYPE, T_MOVE, T_REDUCED_FADE } from '../lib/motionTokens';
import { easeMove, reducedMotion } from '../lib/motion';
import { play } from '../lib/feedback';

export type Card = {
  id: string; first_name: string; age: number; role_title: string | null; role_category: string | null;
  home_city: string | null; bio: string | null; verified: boolean; photo_paths: string[] | null; shared: SharedDay[] | null;
};
const TONES = ['#9fb0f5', '#f2b9a0', '#9fd1bb', '#e3d4f7', '#f5d98f'];

export function overlapLabel(c: Card) {
  const o = cardOverlap(c.shared ?? []);
  return o ? `${o.lead}${o.more ? ` · +${o.more} more` : ''}` : null;
}

export default function SwipeDeck({ cards, photos, busy, onDecide, onOpen }: {
  cards: Card[]; photos: Record<string, string>; busy: boolean; onDecide: (card: Card, like: boolean) => Promise<boolean>; onOpen?: (card: Card) => void;
}) {
  const { width: screenW } = useWindowDimensions();
  const top = cards[0], next = cards[1];
  const x = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const heart = useRef(new Animated.Value(1)).current;   // the like heart pops once (240 ms)
  const [cardW, setCardW] = useState(screenW - 32);
  const [leaving, setLeaving] = useState(false);
  const st = useRef({ leaving: false, busy, cardW, lastMove: 0, top }); st.current = { ...st.current, leaving, busy, cardW, top };
  useEffect(() => { x.setValue(0); fade.setValue(1); }, [top?.id]); // eslint-disable-line react-hooks/exhaustive-deps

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
  })).current;

  if (!top) return null;
  const rotate = x.interpolate({ inputRange: [-1000, 1000], outputRange: [`${tilt(-1000)}deg`, `${tilt(1000)}deg`] });
  const w4 = Math.max(1, cardW * 0.4);
  const likeOp = x.interpolate({ inputRange: [0, w4], outputRange: [0, 1], extrapolate: 'clamp' });
  const passOp = x.interpolate({ inputRange: [-w4, 0], outputRange: [1, 0], extrapolate: 'clamp' });
  const calm = reducedMotion();
  const label = overlapLabel(top);
  const topPhoto = top.photo_paths?.[0] ? photos[top.photo_paths[0]] : undefined;
  const nextPhoto = next?.photo_paths?.[0] ? photos[next.photo_paths[0]] : undefined;

  return (
    <View style={s.deck}>
      <View style={s.stack} onLayout={(e) => setCardW(e.nativeEvent.layout.width)}>
        {next && <View style={[s.card, s.behind, { backgroundColor: TONES[(next.first_name.length + 2) % TONES.length] }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {nextPhoto && <Image source={{ uri: nextPhoto }} style={s.img} />}</View>}
        <Animated.View key={top.id} {...pan.panHandlers}
          style={[s.card, { backgroundColor: TONES[top.first_name.length % TONES.length], opacity: fade,
            transform: calm ? [{ translateX: x }] : [{ translateX: x }, { rotate }] }]}
          accessible accessibilityLabel={`${top.first_name}, ${top.age}. Swipe right to like, left to pass, or tap to open.`}
          accessibilityActions={[{ name: 'activate', label: 'Open profile' }, { name: 'like', label: `Like ${top.first_name}` }, { name: 'pass', label: `Pass on ${top.first_name}` }]}
          onAccessibilityAction={(e) => (e.nativeEvent.actionName === 'activate' ? onOpen?.(top) : commit(e.nativeEvent.actionName === 'like'))}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => onOpen?.(top)} accessible={false} />
          {topPhoto ? <Image source={{ uri: topPhoto }} style={s.img} accessibilityIgnoresInvertColors />
            : <Text style={s.ini}>{top.first_name.charAt(0).toUpperCase()}</Text>}
          {top.verified && <Text style={s.badge}>Work checked</Text>}
          <Animated.Text style={[s.stamp, s.stampLike, { opacity: likeOp }]}>LIKE</Animated.Text>
          <Animated.Text style={[s.stamp, s.stampPass, { opacity: passOp }]}>PASS</Animated.Text>
          <LinearGradient colors={['rgba(17,26,51,0)', 'rgba(17,26,51,.88)']} locations={[0, 0.58]} style={s.info} pointerEvents="none">
            <Text style={[s.overlap, !label && s.offRoute]}>{label ?? 'Not on your route yet'}</Text>
            <View style={s.nameRow} accessibilityLabel={`${top.first_name}, ${top.age}`} accessible><Text style={s.name}>{top.first_name}</Text><Text style={s.age}>{top.age}</Text></View>
            <Text style={s.role}>{roleLine(top.role_title, top.role_category)}</Text>
            {top.home_city ? <Text style={s.home}>Based in {top.home_city}</Text> : null}
          </LinearGradient>
        </Animated.View>
      </View>
      <View style={s.actions}>
        <Press style={s.round} accessibilityRole="button" accessibilityLabel={`Pass on ${top.first_name}`} disabled={busy || leaving} busy={busy || leaving} onPress={() => commit(false)}>
          <Text style={s.x}>✕</Text></Press>
        <Press style={[s.round, s.infoBtn]} accessibilityRole="button" accessibilityLabel={`Open ${top.first_name}'s profile`} onPress={() => onOpen?.(top)}>
          <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={C.ink} strokeWidth={2.4} strokeLinecap="round"><Circle cx={12} cy={12} r={9.5} /><Path d="M12 11v6M12 7.5v.01" /></Svg></Press>
        <Press style={[s.round, s.like]} accessibilityRole="button" accessibilityLabel={`Like ${top.first_name}`} disabled={busy || leaving} busy={busy || leaving} onPress={() => commit(true)}>
          {/* The brand's white heart as a drawing: the ♥ character renders as a red emoji on Android. */}
          <Animated.View style={{ transform: [{ scale: heart }] }}><IconHeart size={28} /></Animated.View></Press>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  deck: { flex: 1 },
  stack: { flex: 1 },
  card: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 28, overflow: 'hidden', justifyContent: 'center', alignItems: 'center',
    shadowColor: '#1b1b1f', shadowOpacity: 0.16, shadowRadius: 20, shadowOffset: { width: 0, height: 18 }, elevation: 6 },
  behind: { top: 14, left: 10, right: 10, transform: [{ scale: 0.96 }], shadowOpacity: 0.08, elevation: 2 },
  img: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  ini: { fontFamily: F.display, fontSize: 120, color: 'rgba(255,255,255,.85)', marginBottom: 120 },
  badge: { position: 'absolute', top: 16, left: 16, backgroundColor: C.goodBg, color: C.good, fontWeight: '700', fontSize: 13, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, overflow: 'hidden' },
  stamp: { position: 'absolute', top: 72, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 12, fontSize: 30, fontWeight: '800', letterSpacing: 2, backgroundColor: 'rgba(255,255,255,.92)', borderWidth: 3, overflow: 'hidden' },
  stampLike: { left: 22, color: C.blue, borderColor: C.blue, transform: [{ rotate: '-12deg' }] },
  stampPass: { right: 22, color: C.mute, borderColor: C.mute, transform: [{ rotate: '12deg' }] },
  info: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 80, paddingHorizontal: 20, paddingBottom: 20 },
  overlap: { alignSelf: 'flex-start', backgroundColor: '#fff', color: C.blueInk, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, fontSize: 13, fontWeight: '800', marginBottom: 10, overflow: 'hidden' },
  offRoute: { color: C.mute },
  name: { fontFamily: F.display, fontSize: TYPE.title, color: '#fff', letterSpacing: -0.4 },
  nameRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  age: { fontSize: 22, fontWeight: '600', color: 'rgba(255,255,255,.8)' },
  role: { fontSize: 15, fontWeight: '600', color: 'rgba(255,255,255,.92)', marginTop: 4 },
  home: { fontSize: 14, color: 'rgba(255,255,255,.8)', marginTop: 2 },
  actions: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 28, marginTop: 18 },
  round: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', borderWidth: 1, borderColor: C.line },
  like: { backgroundColor: C.blue, borderColor: C.blue },
  infoBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#eceef4', borderColor: '#eceef4' },
  x: { fontSize: 24, fontWeight: '700', color: C.ink },
});
