// Native twin of components/Sheet.tsx (approved 1 Dec 2026, "Soft"): slides up from the bottom (260 ms), follows the
// finger when dragged down and closes on a flick or past a third of its height; tap outside to close. Under reduced
// motion it fades in and out (120 ms). The sheet is the only scroller: content inside must not add its own (a nested
// scroller couldn't be scrolled on Android, which hid the Send button on phone-sized screens).
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Animated, Keyboard, KeyboardAvoidingView, LayoutAnimation, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type HostInstance, type ScrollViewInstance } from 'react-native';
import { C, T_MOVE, T_REDUCED_FADE } from '../lib/motionTokens';
import { easeEnter, easeExit, reducedMotion } from '../lib/motion';
import { RevealContext, REVEAL_GAP } from '../lib/reveal';

// `titleHidden`: the sheet's own content opens with the same words as a bold heading, so the grey title is left out
// (approved 19 Dec for Plan our off day); screen readers still hear the title as the sheet's name.
export default function Sheet({ open, onClose, title, children, titleHidden = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; titleHidden?: boolean }) {
  const [shown, setShown] = useState(open);
  const y = useRef(new Animated.Value(600)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const h = useRef(400);
  const scroller = useRef<ScrollViewInstance>(null);
  // iPhone QA, 19 Dec: on iOS the keyboard covered the sheet (Where, Note and Send hid behind it). The sheet now
  // sits on top of the keyboard and shrinks to the space left; the focused field scrolls into view inside it.
  const ios = Platform.OS === 'ios';
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const [kb, setKb] = useState(0);
  const offset = useRef(0); const viewH = useRef(0); const focused = useRef<HostInstance | null>(null);
  const reveal = useMemo(() => (node: HostInstance | null) => {
    focused.current = node;
    const sv = scroller.current as unknown as { getInnerViewRef?: () => HostInstance | null; scrollTo: (o: { y: number; animated: boolean }) => void } | null;
    const inner = sv?.getInnerViewRef?.();
    if (!node || !sv || !inner) return;
    node.measureLayout(inner, (_x, y, _w, h) => {
      const top = offset.current, bottom = top + viewH.current;
      if (y + h + REVEAL_GAP > bottom) sv.scrollTo({ y: y + h + REVEAL_GAP - viewH.current, animated: true });
      else if (y - REVEAL_GAP < top) sv.scrollTo({ y: Math.max(0, y - REVEAL_GAP), animated: true });
    }, () => {});
  }, []);
  useEffect(() => {
    if (!ios) return;
    // Move with the keyboard, same duration and curve (as React Native's KeyboardAvoidingView does), so the sheet
    // never jumps ahead of it or lags behind.
    const follow = (e: { duration?: number; easing?: string }) => {
      if (e.duration) LayoutAnimation.configureNext({ duration: e.duration, update: { duration: e.duration, type: (e.easing as 'keyboard') ?? 'keyboard' } });
    };
    const a = Keyboard.addListener('keyboardWillShow', (e) => { follow(e); setKb(e.endCoordinates.height); });
    const b = Keyboard.addListener('keyboardWillHide', (e) => { follow(e); setKb(0); focused.current = null; });
    return () => { a.remove(); b.remove(); };
  }, [ios]);
  const maxH = ios ? Math.min(win.height * 0.88, win.height - kb - insets.top - 12) : undefined;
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
  // Swipe down to close (iPhone QA, 19 Dec): from the handle, and from the content too once it is scrolled to the
  // top (as iOS sheets do). The content doesn't bounce, so at the top a downward drag has nothing to scroll and
  // reaches the sheet instead of the scroller (iOS hands a bouncing scroller the gesture first). If the system takes the gesture away part-way, the sheet springs back instead of
  // staying half pulled down.
  const settle = () => Animated.timing(y, { toValue: 0, duration: 200, easing: easeEnter, useNativeDriver: true }).start();
  const drag = {
    onPanResponderGrant: () => Keyboard.dismiss(),
    onPanResponderMove: (_e: unknown, g: { dy: number }) => { y.setValue(Math.max(0, g.dy)); },
    onPanResponderRelease: (_e: unknown, g: { dy: number; vy: number }) => {
      if (g.dy > h.current / 3 || (g.vy > 0.5 && g.dy > 24)) closeRef.current();
      else settle();
    },
    onPanResponderTerminate: settle,
    onPanResponderTerminationRequest: () => false,
  };
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
    ...drag,
  })).current;
  const bodyPan = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_e, g) => offset.current <= 0 && g.dy > 10 && g.dy > Math.abs(g.dx) * 2,
    ...drag,
  })).current;
  if (!shown) return null;
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      {/* Android (31 Dec, like-with-note journey 12d1b): the sheet sits at the end of the column, not absolutely at the
          bottom, so the keyboard's padding lifts it. Absolutely placed, it only got shorter and stayed under the keyboard,
          hiding the field being typed in and the Send button. iPhone keeps its own keyboard tracking (bottom: kb). */}
      <KeyboardAvoidingView style={{ flex: 1, justifyContent: 'flex-end' }} behavior="padding" enabled={!ios}>
        <Animated.View style={[StyleSheet.absoluteFill, s.scrim, { opacity: fade }]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
        </Animated.View>
        <Animated.View style={[s.sheet, !ios && s.inFlow, ios && { bottom: kb, maxHeight: maxH }, { opacity: fade, transform: [{ translateY: y }] }]} onLayout={(e) => { h.current = e.nativeEvent.layout.height; }}
          accessibilityViewIsModal accessibilityLabel={titleHidden ? title : undefined}>
          <View {...pan.panHandlers} style={s.grab}><View style={s.handle} />{!titleHidden && <Text style={s.title} accessibilityRole="header">{title}</Text>}</View>
          <RevealContext.Provider value={reveal}><View style={{ flexShrink: 1 }} {...bodyPan.panHandlers}><ScrollView ref={scroller} style={{ flexShrink: 1 }} contentContainerStyle={[s.body, kb > 0 && { paddingBottom: 16 }]}
            keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" nestedScrollEnabled scrollEventThrottle={32}
            bounces={false} overScrollMode="never"
            onScroll={(e) => { offset.current = e.nativeEvent.contentOffset.y; }}
            onLayout={(e) => { viewH.current = e.nativeEvent.layout.height; if (focused.current) setTimeout(() => reveal(focused.current), 30); }}>{children}</ScrollView></View></RevealContext.Provider>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
const s = StyleSheet.create({
  scrim: { backgroundColor: 'rgba(15,18,40,.45)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '88%', backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  grab: { alignItems: 'center', paddingTop: 10, paddingBottom: 6, minHeight: 32 },
  handle: { width: 40, height: 5, borderRadius: 3, backgroundColor: C.line, marginBottom: 10 },
  title: { fontSize: 15, fontWeight: '700', color: C.mute },
  body: { padding: 18, paddingBottom: 40, gap: 10 },
  inFlow: { position: 'relative' },
});
