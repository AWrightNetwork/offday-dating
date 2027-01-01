// Me → Edit profile → Say yes to (development, 1 Jan 2027). Its own small section with its own Save, so the rest of
// the profile form is untouched. Optional: saving none is fine.
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import YesPicker from './YesPicker';
import ActionButton from './ActionButton';
import { supabase } from '../lib/supabase';
import { C } from '../lib/motionTokens';
import { limitMessage } from '../../../lib/errors';

export default function YesEditor({ uid }: { uid: string }) {
  const [saved, setSaved] = useState<string[] | null>(null);
  const [v, setV] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  useEffect(() => {
    supabase.from('profiles').select('yes_to').eq('id', uid).single()
      .then(({ data, error }) => { if (!error) { const y = ((data as { yes_to?: string[] } | null)?.yes_to ?? []); setSaved(y); setV(y); } });
  }, [uid]);
  if (saved === null) return null;   // not on this backend yet: show nothing rather than a broken section
  const changed = [...v].sort().join() !== [...saved].sort().join();
  async function save() {
    const { error } = await supabase.from('profiles').update({ yes_to: v }).eq('id', uid);
    setMsg(error ? { ok: false, t: limitMessage(error) ?? 'Could not save.' } : { ok: true, t: 'Saved.' });
    if (!error) setSaved(v); return !error;
  }
  return (
    <View style={{ gap: 12 }} testID="yes-editor">
      <Text style={e.h2}>Say yes to</Text>
      <Text style={e.sub}>Optional. Up to five things you’d happily do on an off day. Shared picks show up for people you cross paths with.</Text>
      <YesPicker value={v} onChange={(x) => { setV(x); setMsg(null); }} />
      <ActionButton label="Save picks" disabled={!changed} onAction={save} />
      {msg ? <Text style={{ color: msg.ok ? C.good : C.warn, fontWeight: '600' }} accessibilityRole="alert">{msg.t}</Text> : null}
    </View>
  );
}
const e = StyleSheet.create({
  h2: { fontSize: 20, fontWeight: '800', color: C.ink, marginTop: 18 },
  sub: { fontSize: 15, lineHeight: 21, color: C.mute },
});
