// Settings: the native home of the web's Me → Notifications switches. Sounds (off by default), vibration for key
// moments (on by default) and Reduce motion. All saved on this device only. Wording follows the website.
import { useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import Press from '../components/Press';
import TabBar, { tabSpace } from '../components/TabBar';
import { SITE_URL } from '../lib/supabase';
import { CONTACT_EMAIL } from '../../../lib/legal';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { buzz, hapticsOn, play, setHaptics, setSound, soundOn } from '../lib/feedback';
import { phoneReducesMotion, setAppReducedMotion, useReducedMotion } from '../lib/motion';
import { C } from '../lib/motionTokens';
import { SWITCH_WEB } from '../lib/switchStyle';
import { disablePush, enablePush, pushState, type PushState } from '../lib/push';

function Row({ title, note, value, onChange, disabled }: { title: string; note: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <View style={s.row}>
      <View style={{ flex: 1, gap: 2 }}><Text style={s.title}>{title}</Text><Text style={s.note}>{note}</Text></View>
      <Switch value={value} onValueChange={onChange} disabled={disabled} accessibilityLabel={title}
        trackColor={{ true: C.blue, false: C.line }} thumbColor="#fff" {...SWITCH_WEB} />
    </View>
  );
}

function Nav({ to, title, note }: { to: '/me/profile' | '/route' | '/me/privacy' | '/me/blocked' | '/me/account'; title: string; note: string }) {
  return (
    <Press onPress={() => router.push(to)} accessibilityRole="button" style={[s.navRow, { marginBottom: 8 }]}>
      <View style={{ flex: 1 }}><Text style={s.title}>{title}</Text><Text style={s.note}>{note}</Text></View>
      <Text style={s.chev}>›</Text></Press>);
}

export default function Settings() {
  const [snd, setS] = useState(soundOn());
  const [hap, setH] = useState(hapticsOn());
  const reduced = useReducedMotion();
  const phone = phoneReducesMotion();
  const insets = useSafeAreaInsets();
  const [push, setPush] = useState<PushState | null>(null);
  useEffect(() => { setS(soundOn()); setH(hapticsOn()); pushState().then(setPush).catch(() => setPush('unavailable')); }, []);
  async function togglePush(v: boolean) {
    if (v) { setPush(await enablePush().catch(() => 'unavailable' as const)); }
    else { await disablePush(); setPush('off'); }
  }
  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
    <ScrollView contentContainerStyle={[s.wrap, { paddingTop: insets.top + 8, paddingBottom: tabSpace(insets.bottom) }]}>
      <Text style={s.h1} accessibilityRole="header">Me</Text>
      <Text style={[s.h, { marginTop: 12 }]}>You</Text>
      <Nav to="/me/profile" title="Edit profile" note="Photos, name, work, home base and My perfect off day." />
      <Nav to="/route" title="My travel schedule" note="Private. Others only see the days you share a city with them." />
      <Nav to="/me/privacy" title="Privacy" note="Hide from your tour or company, reveal your city on the day, snooze." />
      <Nav to="/me/blocked" title="Blocked people" note="See who you blocked and unblock them." />
      <Text style={[s.h, { marginTop: 18 }]}>Notifications and feel</Text>
      {/* Always in place (disabled until the phone's setting is known) so the rows below never jump under a finger. */}
      <Row title="Notifications" value={push === 'on'} disabled={push === null || push === 'denied' || push === 'unavailable'} onChange={togglePush}
        note={push === 'denied' ? 'Notifications are blocked for Off Day. Turn them on in your phone’s settings.'
          : push === 'unavailable' ? 'Notifications aren’t available on this phone yet.'
          : 'Matches, messages and off-day plans. Message text never shows on your lock screen.'} />
      <Row title="Sounds" note="Soft sounds for likes, messages and saves, and a chime when you match. Follows your phone’s silent switch."
        value={snd} onChange={(v) => { setS(v); setSound(v); if (v) play('match', true); }} />
      {snd && <View style={s.try}><Text style={s.note}>Hear them:</Text>
        {(['like', 'msg', 'match'] as const).map((e) => (
          <Press key={e} onPress={() => play(e, true)} accessibilityRole="button" style={s.tryBtn}>
            <Text style={s.tryT}>{e === 'like' ? 'Like' : e === 'msg' ? 'Message' : 'Match'}</Text></Press>))}</View>}
      <Row title="Vibration" note="A tap when you match, when something goes wrong, and for urgent alerts."
        value={hap} onChange={(v) => { setH(v); setHaptics(v); if (v) buzz('match', true); }} />
      <Row title="Reduce motion" note={phone ? 'Already on from your phone’s settings.' : 'Fades instead of sliding and zooming, on this device.'}
        value={reduced} disabled={phone} onChange={(v) => setAppReducedMotion(v)} />
      <Text style={[s.h, { marginTop: 18 }]}>Help and safety</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 }}>
        {([['safety', 'Safety tips and policy'], ['terms', 'Terms'], ['privacy', 'Privacy']] as const).map(([p, t]) => (
          <Press key={p} onPress={() => Linking.openURL(`${SITE_URL}/${p}`)} accessibilityRole="link" style={{ minHeight: 40, justifyContent: 'center' }}><Text style={s.link}>{t}</Text></Press>))}
        <Press onPress={() => Linking.openURL(`mailto:${CONTACT_EMAIL}`)} accessibilityRole="link" style={{ minHeight: 40, justifyContent: 'center' }}><Text style={s.link}>{CONTACT_EMAIL}</Text></Press>
      </View>
      <Text style={[s.h, { marginTop: 18 }]}>Account</Text>
      <Nav to="/me/account" title="Account" note="Sign out, or delete your account." />
    </ScrollView>
    <TabBar />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: 16, gap: 4 },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: '#fff', minHeight: 64 },
  chev: { fontSize: 24, color: C.mute },
  link: { color: C.blueInk, fontWeight: '700', fontSize: 14 },
  h1: { fontSize: 30, fontWeight: '800', letterSpacing: -0.6, color: C.ink, marginBottom: 6 },
  signOut: { marginTop: 24, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', height: 52 },
  signOutT: { color: C.blueInk, fontWeight: '700', fontSize: 16 },
  h: { fontSize: 13, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: C.mute, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderTopWidth: 1, borderTopColor: C.page, minHeight: 64 },
  title: { fontSize: 16, fontWeight: '700', color: C.ink },
  note: { fontSize: 13, color: C.mute, lineHeight: 18 },
  try: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 8 },
  tryBtn: { paddingHorizontal: 14, borderRadius: 999, backgroundColor: C.tint, justifyContent: 'center' },
  tryT: { color: C.blueInk, fontWeight: '700' },
});
