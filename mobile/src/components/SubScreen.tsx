// A Me sub-screen: back button, title, scrolling content. Keeps every Me page the same shape.
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import Press from './Press';
import { C } from '../lib/motionTokens';

export default function SubScreen({ title, children }: { title: string; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={s.page}>
      <View style={[s.top, { paddingTop: insets.top + 6 }]}>
        <Press onPress={() => (router.canGoBack() ? router.back() : router.replace('/settings'))} accessibilityRole="button" accessibilityLabel="Back" style={s.circle}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={C.ink} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round"><Path d="M15 5l-7 7 7 7" /></Svg></Press>
        <Text style={s.h1} accessibilityRole="header">{title}</Text>
      </View>
      <ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 40 }}>{children}</ScrollView>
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
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
  circle: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  h1: { fontSize: 24, fontWeight: '800', color: C.ink, letterSpacing: -0.4, flexShrink: 1 },
});
