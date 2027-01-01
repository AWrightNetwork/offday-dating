// Asks for notifications at the moment they make sense, in Off Day's words, before the phone's own prompt (31 Dec).
// Push used to be reachable only from Me → Notifications, so most members would never hear about a new crossroad,
// a match or a message, while Crossroads promised "We'll let you know when someone lands on one".
// Shown on Crossroads while notifications are off; "Not now" hides it on this phone (Me keeps the switch). The
// phone's prompt only opens after "Turn on", so a quick dismissal never spends the one system prompt iOS allows.
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Press from './Press';
import { enablePush, pushState, type PushState } from '../lib/push';
import { C } from '../lib/motionTokens';
import { supabase } from '../lib/supabase';
import { askDismissedFor, askDismissValue } from '../lib/pushDecision';

export const NOTIFY_ASK_KEY = 'offday.notifyAskDismissed';

/** where: Crossroads (members) or the waiting screen (applicants: the one thing they're waiting for is the
 *  "you're in" notification, so that's what it offers). */
export default function NotifyAsk({ where = 'crossroads' }: { where?: 'crossroads' | 'pending' } = {}) {
  const [state, setState] = useState<PushState | 'hidden' | 'done' | 'said_yes' | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    (async () => {
      // "Not now" is remembered per member ("<user id>:<date>"), so on a shared phone one person's answer never
      // hides the card from the next (31 Dec). Once a member says Not now it stays away for them; Me keeps the switch.
      const [saved, who] = await Promise.all([AsyncStorage.getItem(NOTIFY_ASK_KEY).catch(() => null), supabase.auth.getUser()]);
      const dismissed = askDismissedFor(saved, who.data.user?.id ?? null);
      const p = await pushState().catch(() => 'unavailable' as const);
      // Test build only (EXPO_PUBLIC_E2E_SHOW_ASK, set by the Android journey): show the card on the emulator, which
      // can't receive notifications, so screenshots can check it. Real builds never set it.
      const e2e = process.env.EXPO_PUBLIC_E2E_SHOW_ASK === '1' && p === 'unavailable' && !dismissed;
      setState(e2e ? 'off' : dismissed || p === 'on' || p === 'unavailable' || p === 'waiting' ? 'hidden' : p);   // 'waiting': they already said yes
    })();
  }, []);
  if (state === null || state === 'hidden') return null;
  // They said yes and the phone allows it, but Off Day couldn't register the phone yet (retried on launch and return).
  // Say so once, honestly, and don't ask again (1 Jan 2027: the card came back on every visit on build 19).
  // Never imply they're working until registration succeeds (Aubrey, 1 Jan): permission on the phone is one step,
  // setup on our side is another, and the member should see which one is done.
  if (state === 'said_yes') return <View style={s.card} accessibilityLiveRegion="polite"><Text style={s.title}>Almost there</Text><Text style={s.body}>Your phone allows notifications from Off Day. We haven’t finished setting them up on our side yet, so they aren’t arriving yet. They’ll start on their own once that’s done, with nothing more for you to do.</Text></View>;
  if (state === 'done') return <View style={s.card} accessibilityLiveRegion="polite"><Text style={s.title}>Notifications are on</Text><Text style={s.body}>Change them any time in Me.</Text></View>;
  const denied = state === 'denied';
  async function turnOn() {
    setBusy(true);
    const r = await enablePush().catch(() => 'unavailable' as const);
    setBusy(false);
    setState(r === 'on' ? 'done' : r === 'waiting' ? 'said_yes' : r === 'unavailable' ? 'hidden' : r);
  }
  async function notNow() {
    setState('hidden');
    const { data } = await supabase.auth.getUser();
    if (data.user) await AsyncStorage.setItem(NOTIFY_ASK_KEY, askDismissValue(data.user.id, new Date())).catch(() => {});
  }
  return (
    <View style={s.card}>
      <Text style={s.title} accessibilityRole="header">{where === 'pending' ? 'Know the moment you’re in' : 'Know when someone lands on your dates'}</Text>
      <Text style={s.body}>{denied ? (where === 'pending' ? 'Notifications are turned off for Off Day in your phone’s settings. Turn them on there so we can tell you when you’re in.'
        : 'Notifications are turned off for Off Day in your phone’s settings. Turn them on there to hear about new crossroads, matches and messages.')
        : where === 'pending' ? 'We’ll tell you when your profile is approved, then about new crossroads, matches and messages. Message text never shows on your lock screen.'
        : 'New crossroads, matches, messages and off-day plans. Message text never shows on your lock screen.'}</Text>
      <View style={s.row}>
        <Press onPress={denied ? () => Linking.openSettings() : turnOn} busy={busy} accessibilityRole="button" style={s.on}>
          <Text style={s.onT}>{denied ? 'Open settings' : 'Turn on'}</Text></Press>
        <Press onPress={notNow} accessibilityRole="button" style={s.later}><Text style={s.laterT}>Not now</Text></Press>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  card: { backgroundColor: C.tint, borderRadius: 20, padding: 16, gap: 6, marginTop: 12 },
  title: { fontSize: 16, fontWeight: '800', color: C.ink },
  body: { fontSize: 14, lineHeight: 20, color: C.ink },
  row: { flexDirection: 'row', gap: 10, marginTop: 6 },
  on: { backgroundColor: C.blue, borderRadius: 999, paddingHorizontal: 20, height: 44, alignItems: 'center', justifyContent: 'center' },
  onT: { color: '#fff', fontWeight: '800', fontSize: 15 },
  later: { borderRadius: 999, paddingHorizontal: 16, height: 44, alignItems: 'center', justifyContent: 'center' },
  laterT: { color: C.blueInk, fontWeight: '700', fontSize: 15 },
});
