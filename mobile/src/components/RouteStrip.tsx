// Native twin of the web Crossroads route strip (approved 1 Dec 2026, "Travel"): your stops in order, a count of people
// in each, the next stop with people filled blue. Tapping a stop with people moves a ring along the route to it
// (300 ms), then the list follows. Under reduced motion the ring jumps and the list goes straight there.
import { useEffect, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, View } from 'react-native';
import { runDates, stripDates, type CityRun } from '../../../lib/cityRuns';
import Press from './Press';
import { C } from '../lib/motionTokens';
import { easeMove, reducedMotion } from '../lib/motion';

// Stops size to their words (iPhone QA, 19 Dec: fixed 84 pt columns cut off "Minneapolis" and the dates at larger
// text sizes). The ring follows each stop's measured position; until measured, the old even spacing stands in.
const STOP_W = 84, GAP = 4, PAD = 18, DOT = 28, RING = 36;
export const ringX = (i: number, xs?: number[]) => (xs?.[i] ?? PAD + i * (STOP_W + GAP)) + DOT / 2 - RING / 2;

export default function RouteStrip({ runs, onJump }: { runs: CityRun[]; onJump: (key: string, index: number) => void }) {
  const next = runs.findIndex((r) => r.people.length > 0);
  const x = useRef(new Animated.Value(ringX(Math.max(0, next)))).current;
  const [placed, setPlaced] = useState<number | null>(null);
  const [xs, setXs] = useState<number[]>([]);
  const measured = xs.filter((v) => v !== undefined).length === runs.length;
  useEffect(() => { x.setValue(ringX(placed ?? Math.max(0, next), measured ? xs : undefined)); }, [next, measured, xs]); // eslint-disable-line react-hooks/exhaustive-deps
  const at = (i: number) => ringX(i, measured ? xs : undefined);

  function tap(i: number) {
    const r = runs[i]; if (!r.people.length) return;
    setPlaced(i);
    if (reducedMotion()) { x.setValue(at(i)); onJump(r.key, i); return; }
    Animated.timing(x, { toValue: at(i), duration: 300, easing: easeMove, useNativeDriver: true }).start();
    setTimeout(() => onJump(r.key, i), 300);
  }

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.route} accessibilityLabel="Your route">
      <View style={[s.line, { width: Math.max(0, measured ? xs[runs.length - 1] - xs[0] : runs.length * (STOP_W + GAP) - 32) }]} />
      {next >= 0 && <Animated.View style={[s.ring, { transform: [{ translateX: x }] }]} pointerEvents="none" />}
      {runs.map((r, i) => (
        <Press key={r.key} onPress={() => tap(i)} style={s.stop} onLayout={(e) => { const v = e.nativeEvent.layout.x; setXs((old) => { if (old[i] === v) return old; const n = [...old]; n[i] = v; return n; }); }} accessibilityRole="button" disabled={!r.people.length}
          accessibilityLabel={`${r.city_name}, ${runDates(r)}, ${r.people.length} ${r.people.length === 1 ? 'person' : 'people'}`}>
          <View style={[s.dot, r.people.length > 0 && s.has, i === next && s.next]}>
            <Text style={[s.count, i === next && { color: '#fff' }]}>{r.people.length || ''}</Text>
          </View>
          <Text style={s.city} numberOfLines={2}>{r.city_name}</Text>
          <Text style={s.dates} numberOfLines={1}>{stripDates(r)}</Text>
        </Press>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  route: { paddingHorizontal: PAD, paddingTop: 4, paddingBottom: 8, gap: GAP },
  line: { position: 'absolute', left: PAD + 14, top: 4 + 12.5, height: 3, backgroundColor: C.line },
  ring: { position: 'absolute', left: 0, top: 0, width: RING, height: RING, borderRadius: RING / 2, borderWidth: 2.5, borderColor: C.ink, zIndex: 2 },
  stop: { minWidth: STOP_W, maxWidth: 150, paddingRight: 10, alignItems: 'flex-start', minHeight: 44 },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: '#fff', borderWidth: 3, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  has: { borderColor: C.blue, backgroundColor: C.tint },
  next: { backgroundColor: C.blue, borderColor: C.blue },
  count: { fontSize: 12, fontWeight: '800', color: C.blueInk },
  city: { fontSize: 13, fontWeight: '800', color: C.ink, marginTop: 6 },
  dates: { fontSize: 11, fontWeight: '600', color: C.mute },
});
