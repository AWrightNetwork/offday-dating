// Settings: the native home of the web's Me → Notifications switches. Sounds (off by default), vibration for key
// moments (on by default) and Reduce motion. All saved on this device only. Wording follows the website.
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import Press from '../components/Press';
import { buzz, hapticsOn, play, setHaptics, setSound, soundOn } from '../lib/feedback';
import { phoneReducesMotion, setAppReducedMotion, useReducedMotion } from '../lib/motion';
import { C } from '../lib/motionTokens';

function Row({ title, note, value, onChange, disabled }: { title: string; note: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <View style={s.row}>
      <View style={{ flex: 1, gap: 2 }}><Text style={s.title}>{title}</Text><Text style={s.note}>{note}</Text></View>
      <Switch value={value} onValueChange={onChange} disabled={disabled} accessibilityLabel={title}
        trackColor={{ true: C.blue, false: C.line }} thumbColor="#fff" />
    </View>
  );
}

export default function Settings() {
  const [snd, setS] = useState(soundOn());
  const [hap, setH] = useState(hapticsOn());
  const reduced = useReducedMotion();
  const phone = phoneReducesMotion();
  useEffect(() => { setS(soundOn()); setH(hapticsOn()); }, []);
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <Text style={s.h}>Notifications and feel</Text>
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
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 16, gap: 4, backgroundColor: C.bg },
  h: { fontSize: 13, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: C.mute, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderTopWidth: 1, borderTopColor: C.page, minHeight: 64 },
  title: { fontSize: 16, fontWeight: '700', color: C.ink },
  note: { fontSize: 13, color: C.mute, lineHeight: 18 },
  try: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 8 },
  tryBtn: { paddingHorizontal: 14, borderRadius: 999, backgroundColor: C.tint, justifyContent: 'center' },
  tryT: { color: C.blueInk, fontWeight: '700' },
});
