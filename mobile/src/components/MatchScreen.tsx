// Native twin of components/MatchScreen.tsx: "Your paths cross". Two route lines draw in (520 ms) and meet at the
// shared city and date, a dot lands where they meet (300 ms, from 480 ms), then both faces arrive (320 ms, from 620 ms)
// and the words rise in (260 ms, from 700 ms). Under a second; a still picture with a 120 ms fade under reduced motion.
// The one celebration in the app (approved 1 Dec 2026), with the Glass chime and the match haptic.
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Modal, StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Text as SvgText } from 'react-native-svg';
import { fmtDate } from '../../../lib/format';
import { matchLine } from '../../../lib/overlap';
import Avatar from './Avatar';
import { supabase } from '../lib/supabase';
import { usePhotoUrls } from '../lib/photos';
import Press from './Press';
import { C, F, T_QUICK, T_REDUCED_FADE } from '../lib/motionTokens';
import { easeEnter, easeMove, reducedMotion } from '../lib/motion';
import { buzz, play } from '../lib/feedback';

const APath = Animated.createAnimatedComponent(Path);
const LEFT = 'M0 120 C60 120 80 70 130 70', RIGHT = 'M260 30 C200 30 180 70 130 70';

/** Length of a cubic Bézier, sampled (the web asks the browser; native has to measure). */
export function bezierLength(p0: number[], p1: number[], p2: number[], p3: number[], n = 64) {
  let len = 0, [px, py] = p0;
  for (let i = 1; i <= n; i++) {
    const t = i / n, u = 1 - t;
    const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
    const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
    len += Math.hypot(x - px, y - py); px = x; py = y;
  }
  return len;
}
const L1 = bezierLength([0, 120], [60, 120], [80, 70], [130, 70]);
const L2 = bezierLength([260, 30], [200, 30], [180, 70], [130, 70]);

/** Your own first photo, for the two faces that meet. */
function useMyPhotoPath() {
  const [path, setPath] = useState<string | null>(null);
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) return;
      supabase.from('photos').select('storage_path').eq('user_id', data.user.id).order('position').limit(1)
        .then(({ data: p }) => setPath((p?.[0]?.storage_path as string) ?? null));
    });
  }, []);
  return path;
}

// `note` (prototype, 1 Jan): a note already started this chat, so the action opens it rather than asking for a hello.
export default function MatchScreen({ name, city, date, myDay, theirDay, photo, photoPath, onPlan, onClose, note }: {
  note?: 'sent' | 'received' | null;
  name: string; city?: string; date?: string; myDay?: string; theirDay?: string; photo?: string; photoPath?: string | null; onPlan: () => void; onClose: () => void;
}) {
  const mine = useMyPhotoPath();
  const signed = usePhotoUrls([mine, photoPath ?? null]);
  const myUrl = signed[mine ?? ''];
  // The other person's photo: a ready link, or their photo's storage path (every caller has one of the two).
  const theirUrl = photo ?? (photoPath ? signed[photoPath] : undefined);
  const calm = reducedMotion();
  const root = useRef(new Animated.Value(0)).current;
  const line = useRef(new Animated.Value(calm ? 1 : 0)).current;
  const dot = useRef(new Animated.Value(calm ? 1 : 0)).current;
  const faces = useRef(new Animated.Value(calm ? 1 : 0)).current;
  const words = useRef(new Animated.Value(calm ? 1 : 0)).current;

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(`New match with ${name}`);
    play('match'); buzz('match');   // the Glass chime and the match haptic, once
    if (calm) { Animated.timing(root, { toValue: 1, duration: T_REDUCED_FADE, useNativeDriver: true }).start(); return; }
    Animated.parallel([
      Animated.timing(root, { toValue: 1, duration: T_QUICK, useNativeDriver: true }),
      Animated.timing(line, { toValue: 1, duration: 520, easing: easeMove, useNativeDriver: false }),
      Animated.sequence([Animated.delay(480), Animated.timing(dot, { toValue: 1, duration: 300, easing: easeEnter, useNativeDriver: true })]),
      Animated.sequence([Animated.delay(620), Animated.timing(faces, { toValue: 1, duration: 320, easing: easeEnter, useNativeDriver: true })]),
      Animated.sequence([Animated.delay(700), Animated.timing(words, { toValue: 1, duration: 260, easing: easeEnter, useNativeDriver: true })]),
    ]).start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const where = [city, date ? fmtDate(date) : ''].filter(Boolean).join(' · ');
  // The dot overshoots to 1.3 then settles at 1, as on the web.
  const dotScale = dot.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1.3, 1] });
  const faceScale = faces.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] });
  const rise = words.interpolate({ inputRange: [0, 1], outputRange: [8, 0] });
  return (
    <Modal transparent animationType="none" onRequestClose={onClose} accessibilityViewIsModal>
      <Animated.View style={[s.match, { opacity: root }]} accessibilityLabel={`New match with ${name}`}>
        <View style={s.art} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Svg width={260} height={150} viewBox="0 0 260 150" style={StyleSheet.absoluteFill}>
            <APath d={LEFT} fill="none" stroke="#c8f169" strokeWidth={6} strokeLinecap="round" strokeDasharray={`${L1}`}
              strokeDashoffset={line.interpolate({ inputRange: [0, 1], outputRange: [L1, 0] })} />
            <APath d={RIGHT} fill="none" stroke="#fff" strokeWidth={6} strokeLinecap="round" strokeDasharray={`${L2}`}
              strokeDashoffset={line.interpolate({ inputRange: [0, 1], outputRange: [L2, 0] })} />
            {where ? <SvgText x={130} y={132} fill="#fff" fontSize={15} fontWeight="800" textAnchor="middle">{where}</SvgText> : null}
          </Svg>
          <Animated.View style={[s.dot, { transform: [{ scale: dotScale }] }]} />
          <Animated.View style={[s.faces, { opacity: faces, transform: [{ scale: faceScale }] }]}>
            {/* Both photos come together where the routes meet (initials when there is no photo yet). */}
            <Avatar name="You" url={myUrl} size={56} ink={C.blueInk} style={[s.face, { left: 66 }]} />
            <Avatar name={name} url={theirUrl} size={56} ink={C.blueInk} style={[s.face, { left: 138 }]} />
          </Animated.View>
        </View>
        <Animated.View style={[s.text, { opacity: words, transform: [{ translateY: rise }] }]}>
          <Text style={s.k}>It’s a match</Text>
          <Text style={s.h2} accessibilityRole="header">Your paths cross</Text>
          <Text style={s.p}>{matchLine(myDay, theirDay, city, date)}</Text>
          {note ? <Text style={s.noteLine}>{note === 'received' ? `${name} replied to your perfect off day` : `You replied to ${name}’s perfect off day`}</Text> : null}
          <View style={s.btns}>
            <Press onPress={onPlan} accessibilityRole="button" style={s.btn}><Text style={s.btnT}>{note ? 'Open your chat' : `Say hello to ${name}`}</Text></Press>
            <Press onPress={onClose} accessibilityRole="button" style={s.ghost}><Text style={s.ghostT}>Keep looking</Text></Press>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const s = StyleSheet.create({
  noteLine: { color: '#fff', fontSize: 15, fontWeight: '700', textAlign: 'center', marginTop: 8, opacity: 0.92 },
  match: { flex: 1, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 },
  art: { width: 260, height: 150, marginBottom: 4 },
  dot: { position: 'absolute', left: 119, top: 59, width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff' },
  faces: { position: 'absolute', left: 0, top: 0, width: 260, height: 150 },
  face: { position: 'absolute', top: 42, borderWidth: 4, borderColor: '#fff', backgroundColor: '#dfe5ff' },
  text: { alignItems: 'center', gap: 10, width: '100%' },
  k: { color: '#fff', fontWeight: '700', letterSpacing: 1.3 },
  h2: { color: '#fff', fontFamily: F.display, fontSize: 40, lineHeight: 44, letterSpacing: -1, textAlign: 'center', marginTop: 4, marginBottom: 6 },
  p: { color: '#fff', fontSize: 17, maxWidth: 300, textAlign: 'center', marginBottom: 6 },
  btns: { width: '100%', maxWidth: 360, gap: 10 },
  btn: { backgroundColor: '#fff', borderRadius: 14, height: 54, alignItems: 'center', justifyContent: 'center' },
  btnT: { color: C.blueInk, fontSize: 17, fontWeight: '700' },
  ghost: { height: 54, alignItems: 'center', justifyContent: 'center' },
  ghostT: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
