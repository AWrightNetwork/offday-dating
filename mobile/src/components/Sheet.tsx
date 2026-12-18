// Native twin of components/Sheet.tsx (approved 1 Dec 2026, "Soft"): slides up from the bottom (260 ms), follows the
// finger when dragged down and closes on a flick or past a third of its height; tap outside to close. Under reduced
// motion it fades in and out (120 ms). The sheet is the only scroller: content inside must not add its own (a nested
// scroller couldn't be scrolled on Android, which hid the Send button on phone-sized screens).
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, KeyboardAvoidingView, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { C, T_MOVE, T_REDUCED_FADE } from '../lib/motionTokens';
import { easeEnter, easeExit, reducedMotion } from '../lib/motion';
import { RevealContext, revealAboveKeyboard } from '../lib/reveal';

export default function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const [shown, setShown] = useState(open);
  const y = useRef(new Animated.Value(600)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const h = useRef(400);
  const scroller = useRef<ScrollViewInstance>(null);
  const reveal = useMemo(() => revealAboveKeyboard(scroller), []);   // fields in a sheet scroll the sheet, not the page
  useEffect(() => {
    const calm = reducedMotion();
    if (open) {
      setShown(true); y.setValue(calm ? 0 : h.current); fade.setValue(0);
      Animated.parallel([
        Animated.timing(fade, { toValue: 1, duration: calm ? T_REDUCED_FADE : T_MOVE, useNativeDriver: true }),
        ...(calm ? [] : [Animated.timing(y, { toValue: 0, duration: T_MOVE, easing: easeEnter, useNativeDriver: true })]),
      ]).start();
    } else if (shown) {
      Animated.parallel([
        Animated.timing(fade, { toValue: 0, duration: calm ? T_REDUCED_FADE : 200, useNativeDriver: true }),
        ...(calm ? [] : [Animated.timing(y, { toValue: h.current, duration: 200, easing: easeExit, useNativeDriver: true })]),
      ]).start(() => setShown(false));
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const closeRef = useRef(onClose); closeRef.current = onClose;
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_e, g) => { if (g.dy > 0) y.setValue(g.dy); },
    onPanResponderRelease: (_e, g) => {
      if (g.dy > h.current / 3 || g.vy > 0.5) closeRef.current();
      else Animated.timing(y, { toValue: 0, duration: 200, easing: easeEnter, useNativeDriver: true }).start();
    },
  })).current;
  if (!shown) return null;
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <Animated.View style={[StyleSheet.absoluteFill, s.scrim, { opacity: fade }]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
        </Animated.View>
        <Animated.View style={[s.sheet, { opacity: fade, transform: [{ translateY: y }] }]} onLayout={(e) => { h.current = e.nativeEvent.layout.height; }}
          accessibilityViewIsModal>
          <View {...pan.panHandlers} style={s.grab}><View style={s.handle} /><Text style={s.title} accessibilityRole="header">{title}</Text></View>
          <RevealContext.Provider value={reveal}><ScrollView ref={scroller} style={{ flexShrink: 1 }} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" nestedScrollEnabled>{children}</ScrollView></RevealContext.Provider>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
const s = StyleSheet.create({
  scrim: { backgroundColor: 'rgba(15,18,40,.45)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '88%', backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  grab: { alignItems: 'center', paddingTop: 10, paddingBottom: 6 },
  handle: { width: 40, height: 5, borderRadius: 3, backgroundColor: C.line, marginBottom: 10 },
  title: { fontSize: 15, fontWeight: '700', color: C.mute },
  body: { padding: 18, paddingBottom: 40, gap: 10 },
});
