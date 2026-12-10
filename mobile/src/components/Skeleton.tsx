// Native twin of components/Skeleton.tsx: grey placeholders in the shape of the content instead of a spinner
// (approved 1 Dec 2026). A soft shine sweeps across every 1.3 s; under reduced motion it stays still.
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useReducedMotion } from '../lib/motion';

const BASE = '#eceef4', SHINE = '#f6f7fa';

function Sk({ style, shine }: { style: StyleProp<ViewStyle>; shine: Animated.AnimatedInterpolation<number> | null }) {
  return (
    <View style={[s.sk, style]}>
      {shine && <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: shine }] }]}>
        <LinearGradient colors={[BASE, SHINE, BASE]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: '240%', height: '100%' }} />
      </Animated.View>}
    </View>
  );
}

export default function Skeleton({ kind }: { kind: 'card' | 'rows' | 'runs' }) {
  const reduced = useReducedMotion();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 1300, easing: Easing.linear, useNativeDriver: true }));
    loop.start(); return () => loop.stop();
  }, [reduced]); // eslint-disable-line react-hooks/exhaustive-deps
  const shine = reduced ? null : t.interpolate({ inputRange: [0, 1], outputRange: [-600, 300] });
  const line = (w: DimensionValue, h = 14) => <Sk shine={shine} style={{ width: w, height: h, borderRadius: h / 2 }} />;
  return (
    <View style={s.wrap} accessibilityLabel="Loading" accessibilityRole="progressbar">
      {kind === 'card' && <>
        <Sk shine={shine} style={s.card} />
        <View style={s.acts}><Sk shine={shine} style={s.round} /><Sk shine={shine} style={s.round} /></View>
      </>}
      {kind === 'rows' && [0, 1, 2, 3, 4].map((i) => (
        <View key={i} style={s.row}><Sk shine={shine} style={s.av} /><View style={{ flex: 1, gap: 8 }}>{line('40%')}{line('70%')}</View></View>
      ))}
      {kind === 'runs' && [0, 1, 2].map((i) => (
        <View key={i} style={s.run}>{line('50%', 22)}{line('30%')}{line('60%')}</View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, padding: 16, gap: 12 },
  sk: { backgroundColor: BASE, overflow: 'hidden' },
  card: { flex: 1, minHeight: 420, borderRadius: 28 },
  acts: { flexDirection: 'row', justifyContent: 'center', gap: 28, marginTop: 6 },
  round: { width: 64, height: 64, borderRadius: 32 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  av: { width: 52, height: 52, borderRadius: 26 },
  run: { padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#e6e8f0', gap: 8 },
});
