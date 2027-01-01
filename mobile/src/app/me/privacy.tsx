// Me → Privacy: the native twin of components/DiscretionForm.tsx. Same fields and wording; the tour and company are
// never shown to anyone and only used to keep you hidden.
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import SubScreen, { sub } from '../../components/SubScreen';
import ActionButton from '../../components/ActionButton';
import Skeleton from '../../components/Skeleton';
import { Toggle } from '../../components/ProfileForm';
import { supabase } from '../../lib/supabase';
import { useSession } from '../../lib/session';
import { limitMessage } from '../../../../lib/errors';
import { C } from '../../lib/motionTokens';

type D = { tour_name: string; company: string; hide_from_own_tour: boolean; hide_from_company: boolean; reveal_city_on_day: boolean; snoozed: boolean };
export default function Privacy() {
  const { session } = useSession();
  const uid = session?.user.id;
  const [v, setV] = useState<D | null>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    if (!uid) return;
    supabase.from('profiles').select('tour_name, company, hide_from_own_tour, hide_from_company, reveal_city_on_day, snoozed').eq('id', uid).single()
      .then(({ data }) => data && setV({ ...(data as D), tour_name: data.tour_name ?? '', company: data.company ?? '' }));
  }, [uid]);
  const set = <K extends keyof D>(k: K, val: D[K]) => setV((p) => (p ? { ...p, [k]: val } : p));
  async function save() {
    const { error } = await supabase.from('profiles').update({ ...v!, tour_name: v!.tour_name.trim() || null, company: v!.company.trim() || null }).eq('id', uid!);
    setMsg(error ? (limitMessage(error) ?? 'Could not save.') : 'Saved.');
    return !error;
  }
  return (
    <SubScreen title="Privacy">
      {!v ? <Skeleton kind="rows" /> : <>
        <Text style={sub.meta}>Your tour, production or team and your company are never shown to anyone. They’re only used to keep you hidden.</Text>
        <View style={{ height: 12 }} />
        <Text style={s.label}>Tour, production or team</Text>
        <TextInput style={s.input} maxLength={80} value={v.tour_name} onChangeText={(t) => set('tour_name', t)} accessibilityLabel="Tour, production or team" />
        <Text style={s.label}>Company</Text>
        <TextInput style={s.input} maxLength={80} value={v.company} onChangeText={(t) => set('company', t)} accessibilityLabel="Company" />
        <Toggle title="Hide me from my own tour, production or team" sub="People who enter the same name never see you" value={v.hide_from_own_tour} onChange={(x) => set('hide_from_own_tour', x)} />
        <Toggle title="Hide me from my company" sub="People who enter the same company never see you" value={v.hide_from_company} onChange={(x) => set('hide_from_company', x)} />
        <Toggle title="Reveal my city on the day" sub="You appear in a city only from the day before you're there" value={v.reveal_city_on_day} onChange={(x) => set('reveal_city_on_day', x)} />
        <Toggle title="Take a break" sub="Snooze: you’re hidden and Discover and Crossroads pause. Your matches and chats stay. Turn it off any time." value={v.snoozed} onChange={(x) => set('snoozed', x)} />
        <View style={{ height: 12 }} />
        <ActionButton label="Save privacy settings" done="Saved" onAction={save} />
        {msg ? <Text style={[sub.meta, { marginTop: 8 }]} accessibilityLiveRegion="polite">{msg}</Text> : null}
      </>}
    </SubScreen>);
}
const s = StyleSheet.create({
  label: { fontSize: 14, fontWeight: '700', color: C.ink, marginBottom: 6 },
  input: { height: 48, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: '#fff', paddingHorizontal: 14, fontSize: 16, color: C.ink, marginBottom: 12 },
});
