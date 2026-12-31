// Snooze is a break from dating, not leaving (31 Dec, Aubrey). While snoozed, Discover and Crossroads say so and
// offer the way back, instead of an empty screen that looks broken. Matches and chats are untouched.
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Press from './Press';
import TabBar from './TabBar';
import { supabase } from '../lib/supabase';
import { C, F } from '../lib/motionTokens';

/** true while the signed-in member is snoozed; null until known. Re-read each time the screen comes into view, so
 *  turning snooze on or off in Me → Privacy shows straight away. */
export function useSnoozed(): [boolean | null, (v: boolean) => void] {
  const [snoozed, setSnoozed] = useState<boolean | null>(null);
  useFocusEffect(useCallback(() => {
    let live = true;
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      const { data: p } = await supabase.from('profiles').select('snoozed').eq('id', data.user.id).single();
      if (live) setSnoozed(!!p?.snoozed);
    });
    return () => { live = false; };
  }, []));
  return [snoozed, setSnoozed];
}

export default function BreakScreen({ where, onEnded }: { where: 'Discover' | 'Crossroads'; onEnded: () => void }) {
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function end() {
    setBusy(true); setErr('');
    const { data } = await supabase.auth.getUser();
    const { error } = data.user ? await supabase.from('profiles').update({ snoozed: false }).eq('id', data.user.id) : { error: new Error('signed out') };
    setBusy(false);
    if (error) { setErr('Could not end your break. Try again.'); return; }
    onEnded();
  }
  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <View style={[s.card, { marginTop: insets.top + 24 }]} accessibilityLiveRegion="polite">
        <Text style={s.h} accessibilityRole="header">You’re taking a break</Text>
        <Text style={s.p}>You’re hidden from other members, and {where} is paused for you. Your matches and chats are still here.</Text>
        <View style={s.row}>
          <Press onPress={end} busy={busy} accessibilityRole="button" style={s.on}><Text style={s.onT}>{busy ? 'Ending your break…' : 'End my break'}</Text></Press>
          <Press onPress={() => router.push('/matches')} accessibilityRole="button" style={s.ghost}><Text style={s.ghostT}>Go to Messages</Text></Press>
        </View>
        {err ? <Text style={s.err} accessibilityRole="alert">{err}</Text> : null}
      </View>
      <TabBar />
    </View>
  );
}
const s = StyleSheet.create({
  card: { marginHorizontal: 16, backgroundColor: C.tint, borderRadius: 24, padding: 22, gap: 10 },
  h: { fontFamily: F.display, fontSize: 28, color: C.ink },
  p: { fontSize: 16, lineHeight: 23, color: C.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  on: { backgroundColor: C.blue, borderRadius: 999, paddingHorizontal: 22, height: 48, alignItems: 'center', justifyContent: 'center' },
  onT: { color: '#fff', fontWeight: '800', fontSize: 16 },
  ghost: { borderRadius: 999, paddingHorizontal: 18, height: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  ghostT: { color: C.blueInk, fontWeight: '700', fontSize: 16 },
  err: { color: '#b3261e', fontWeight: '600' },
});
