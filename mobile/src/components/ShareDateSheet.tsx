// Native twin of components/ShareDateSheet.tsx: Share My Date when there's no accepted plan yet.
import { useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View, type HostInstance, type TextInputProps } from 'react-native';
import { useReveal } from '../lib/reveal';
import Sheet from './Sheet';
import Press from './Press';
import { freeShareText } from '../../../lib/starters';
import { sendToFriend } from '../lib/share';
import { C } from '../lib/motionTokens';

export default function ShareDateSheet({ open, onClose, name, whenPlaceholder = 'Thursday, 7pm', defaultWhen = '' }: {
  open: boolean; onClose: () => void; name?: string; whenPlaceholder?: string; defaultWhen?: string;
}) {
  const [who, setWho] = useState(''); const [when, setWhen] = useState(''); const [where, setWhere] = useState('');
  return (
    <Sheet open={open} onClose={onClose} title="Share My Date" titleHidden>
      <Text style={f.h} accessibilityRole="header">Share My Date</Text>
      {name ? <Text style={f.meta}>Send a friend where you’ll be. Nothing is shared with {name} or Off Day.</Text> : (
        <Field label="Who you’re meeting (first name)" value={who} onChange={setWho} max={40} />)}
      <Field label="When" value={when} onChange={setWhen} max={60} placeholder={whenPlaceholder} />
      <Field label="Where" value={where} onChange={setWhere} max={80} placeholder="Name of the place" />
      <Press accessibilityRole="button" style={f.btn} onPress={() => { onClose(); sendToFriend(freeShareText(name ?? (who.trim() || 'someone'), when || defaultWhen, where)); }}>
        <Text style={f.btnT}>Choose who to send it to</Text></Press>
    </Sheet>
  );
}

export function Field({ label, value, onChange, max, placeholder, hint, keyboardType }: { label: string; value: string; onChange: (t: string) => void; max: number; placeholder?: string; hint?: string; keyboardType?: TextInputProps['keyboardType'] }) {
  const reveal = useReveal();
  const wrap = useRef<HostInstance>(null);
  return (
    <View style={f.field} ref={wrap}>
      <Text style={f.label}>{label}</Text>
      <TextInput style={f.input} value={value} onChangeText={onChange} maxLength={max} placeholder={placeholder} placeholderTextColor="#9a9db0" accessibilityLabel={label}
        keyboardType={keyboardType} returnKeyType="done" onFocus={() => reveal(wrap.current)} />
      {hint ? <Text style={f.hint}>{hint}</Text> : null}
    </View>
  );
}
export const f = StyleSheet.create({
  h: { fontSize: 22, fontWeight: '800', color: C.ink, marginBottom: 6 },
  meta: { color: C.mute, fontSize: 14, marginBottom: 10 },
  field: { marginBottom: 12, gap: 6 },
  label: { fontSize: 14, fontWeight: '700', color: C.ink },
  input: { height: 48, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: '#fff', paddingHorizontal: 14, fontSize: 16, color: C.ink },
  hint: { fontSize: 12, color: C.mute },
  btn: { height: 52, borderRadius: 14, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  btnT: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
