// Edit profile ⇄ Preview (approved 19 Dec). Preview shows your profile exactly as other members see it.
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Press from './Press';
import { C } from '../lib/motionTokens';

export default function EditPreviewSwitch({ on }: { on: 'edit' | 'preview' }) {
  const tab = (key: 'edit' | 'preview', label: string) => (
    <Press key={key} onPress={() => { if (key !== on) router.replace(key === 'edit' ? '/me/profile' : '/me/preview'); }}
      accessibilityRole="tab" accessibilityState={{ selected: key === on }} style={[s.tab, key === on && s.on]}>
      <Text style={[s.t, key === on && s.tOn]}>{label}</Text></Press>
  );
  return <View style={s.wrap} accessibilityRole="tablist">{tab('edit', 'Edit')}{tab('preview', 'Preview')}</View>;
}
const s = StyleSheet.create({
  wrap: { flexDirection: 'row', padding: 4, borderRadius: 14, backgroundColor: '#ebe8e1', marginBottom: 14 },
  tab: { flex: 1, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  t: { fontSize: 14, fontWeight: '700', color: C.mute }, tOn: { color: C.ink },
});
