// Native twin of components/SwipeRow.tsx: a conversation row. Swipe left for Mute / Unmatch / Report, swipe right
// to mark read, tap to open, long-press for the full safety menu. Same distances as the web (three 64 px actions,
// 96 px to mark read). Screen readers get the same actions from the row's actions menu.
// Swiping left slides the three actions in over the row (iPhone QA, 23 Dec): the photo and name stay where they are,
// instead of the whole row sliding away and leaving a blank white strip on narrow phones. Swiping right still moves
// the row to show Mark read.
import { useRef, useState } from 'react';
import { Animated, PanResponder, StyleSheet, Text, View } from 'react-native';
import Press from './Press';
import { reducedMotion } from '../lib/motion';
import { C } from '../lib/motionTokens';

const OPEN = -192, READ = 96;
export default function SwipeRow({ children, onOpen, onMute, onUnmatch, onReport, onRead, onMenu, muted, label }: {
  children: React.ReactNode; onOpen: () => void; onMute: () => void; onUnmatch: () => void; onReport: () => void; onRead: () => void; onMenu: () => void; muted: boolean; label: string;
}) {
  const x = useRef(new Animated.Value(0)).current;
  const base = useRef(0);
  // The actions are only in the accessibility tree while they're showing (screen readers use the row's own actions).
  const [shown, setShown] = useState(false);
  const to = (v: number) => { base.current = v; setShown(v < 0); Animated.timing(x, { toValue: v, duration: reducedMotion() ? 0 : 220, useNativeDriver: true }).start(); };
  const pan = useRef(PanResponder.create({
    // Capture, so a sideways drag wins over the row's tap; vertical drags still scroll the list.
    onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_e, g) => x.setValue(Math.max(OPEN - 30, Math.min(READ + 20, base.current + g.dx))),
    onPanResponderRelease: (_e, g) => {
      const v = base.current + g.dx;
      if (v > READ * 0.8) { to(0); onRead(); } else if (v < OPEN / 2) to(OPEN); else to(0);
    },
    onPanResponderTerminate: () => to(0),
  })).current;
  const act = (fn: () => void) => () => { to(0); fn(); };
  return (
    <View style={s.row}>
      <View style={s.read} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Text style={s.actT}>Mark read</Text></View>
      <Animated.View style={[s.front, { transform: [{ translateX: x.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 0, 1] }) }] }]} {...pan.panHandlers}>
        <Press onPress={() => (base.current !== 0 ? to(0) : onOpen())} onLongPress={onMenu} delayLongPress={550} accessibilityRole="link" accessibilityLabel={label}
          accessibilityActions={[{ name: 'activate' }, { name: 'mute', label: muted ? 'Unmute' : 'Mute' }, { name: 'unmatch', label: 'Unmatch' }, { name: 'report', label: 'Report' }, { name: 'read', label: 'Mark read' }]}
          onAccessibilityAction={(e) => ({ activate: onOpen, mute: onMute, unmatch: onUnmatch, report: onReport, read: onRead } as Record<string, () => void>)[e.nativeEvent.actionName]?.()}
          style={s.inner}>{children}</Press>
      </Animated.View>
      <Animated.View accessibilityElementsHidden={!shown} importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'} style={[s.actions, { transform: [{ translateX: x.interpolate({ inputRange: [OPEN - 30, 0], outputRange: [-30, -OPEN], extrapolate: 'clamp' }) }] }]}>
        <Press onPress={act(onMute)} accessibilityRole="button" style={[s.act, { backgroundColor: '#5f6170' }]}><Text style={s.actT}>{muted ? 'Unmute' : 'Mute'}</Text></Press>
        <Press onPress={act(onUnmatch)} accessibilityRole="button" style={[s.act, { backgroundColor: '#1b1b1f' }]}><Text style={s.actT}>Unmatch</Text></Press>
        <Press onPress={act(onReport)} accessibilityRole="button" style={[s.act, { backgroundColor: '#b42318' }]}><Text style={s.actT}>Report</Text></Press>
      </Animated.View>
    </View>
  );
}
const s = StyleSheet.create({
  row: { borderRadius: 20, overflow: 'hidden', backgroundColor: '#fff', marginHorizontal: 16, marginBottom: 10 },
  read: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 96, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' },
  actions: { position: 'absolute', top: 0, bottom: 0, right: 0, flexDirection: 'row' },
  act: { width: 64, alignItems: 'center', justifyContent: 'center' },
  actT: { color: '#fff', fontSize: 13, fontWeight: '800' },
  front: { backgroundColor: '#fff' },
  inner: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, minHeight: 72 },
});
