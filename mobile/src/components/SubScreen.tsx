// A Me sub-screen: back button, title, scrolling content. Keeps every Me page the same shape.
// The header is opaque warm white and shows a hairline once the page scrolls, so photos and fields pass cleanly under
// it instead of looking clipped (iPhone QA, 23 Dec). Titles use Fraunces, like Crossroads, Discover and Me.
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import Press from './Press';
import { C, F } from '../lib/motionTokens';

/** True once the page has scrolled, for the header's hairline. */
export function useScrolled() {
  const [scrolled, setScrolled] = useState(false);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => { const v = e.nativeEvent.contentOffset.y > 2; if (v !== scrolled) setScrolled(v); };
  return { scrolled, onScroll };
}

/** The back button and title, fixed above the scrolling content. Shared by every Me sub-screen and Preview. */
export function SubHeader({ title, scrolled, onBack }: { title: string; scrolled: boolean; onBack?: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.top, { paddingTop: insets.top + 6 }, scrolled && s.topLine]}>
      <Press onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/settings')))} accessibilityRole="button" accessibilityLabel="Back" style={s.circle}>
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={C.ink} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round"><Path d="M15 5l-7 7 7 7" /></Svg></Press>
      <Text style={s.h1} accessibilityRole="header" numberOfLines={1}>{title}</Text>
    </View>);
}

export default function SubScreen({ title, children }: { title: string; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const { scrolled, onScroll } = useScrolled();
  return (
    <View style={s.page}>
      <SubHeader title={title} scrolled={scrolled} />
      <ScrollView onScroll={onScroll} scrollEventThrottle={32} automaticallyAdjustKeyboardInsets keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 40 }}>{children}</ScrollView>
    </View>);
}
export const sub = StyleSheet.create({
  h2: { fontSize: 18, fontWeight: '800', color: C.ink, marginTop: 20, marginBottom: 10 },
  meta: { color: C.mute, fontSize: 14, lineHeight: 20 },
  good: { color: C.good, backgroundColor: C.goodBg, padding: 12, borderRadius: 12, overflow: 'hidden', fontWeight: '700' },
  note: { color: C.ink, backgroundColor: '#fff', padding: 12, borderRadius: 12, overflow: 'hidden' },
  warn: { color: C.warn, backgroundColor: C.warnBg, padding: 12, borderRadius: 12, overflow: 'hidden', marginBottom: 10 },
});
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.page },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 10, backgroundColor: C.page, zIndex: 2, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'transparent' },
  topLine: { borderBottomColor: C.line },
  circle: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  h1: { fontFamily: F.display, fontSize: 28, color: C.ink, letterSpacing: -0.4, flexShrink: 1 },
});
