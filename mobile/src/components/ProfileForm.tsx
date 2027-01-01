// Native twin of components/ProfileForm.tsx: first name, industry and department, role, home base and "My perfect
// off day". Used to edit a profile (Me → Edit profile) and, with isNew, in onboarding: there it also asks for date
// of birth, the 18+ confirmation, the no-background-checks disclosure and the Terms agreement, exactly as the web.
import { useEffect, useState } from 'react';
import { OFF_DAY_MAX, offDayHint, offDayOk, offDaySaveOk } from '../../../lib/offDay';
import { Linking, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import Press from './Press';
import Sheet from './Sheet';
import CityPicker from './CityPicker';
import ActionButton from './ActionButton';
import DateField from './DateField';
import { supabase, SITE_URL } from '../lib/supabase';
import { NO_BACKGROUND_CHECKS } from '../../../lib/legal';
import { latestAdultBirthDate } from '../../../lib/birthDate';
import { C } from '../lib/motionTokens';
import { SWITCH_WEB } from '../lib/switchStyle';
import { FIRST_NAME_HINT, FIRST_NAME_PROMPT, looksLikeSeveralNames } from '../../../lib/firstName';

export type ProfileValues = { first_name: string; birth_date?: string; role_category_id: number | null; role_title: string; home_city_id: number | null; bio: string; mode: string };
type Role = { id: number; name: string; industry: string };

export default function ProfileForm({ initial, isNew, onSave, saveLabel }: { initial: ProfileValues; isNew: boolean; onSave: (v: ProfileValues) => Promise<boolean>; saveLabel?: string }) {
  const [v, setV] = useState<ProfileValues>(initial);
  const [roles, setRoles] = useState<Role[]>([]);
  const [rolesOpen, setRolesOpen] = useState(false);
  const [adult, setAdult] = useState(!isNew);
  const [terms, setTerms] = useState(!isNew);
  useEffect(() => { setV(initial); }, [initial]);
  useEffect(() => { supabase.from('role_categories').select('id, name, industry').order('sort').then(({ data }) => setRoles((data ?? []) as Role[])); }, []);
  const set = <K extends keyof ProfileValues>(k: K, val: ProfileValues[K]) => setV((p) => ({ ...p, [k]: val }));
  const maxBirth = latestAdultBirthDate();
  const role = roles.find((r) => r.id === v.role_category_id);
  const industries = [...new Set(roles.map((r) => r.industry))];
  const ok = v.first_name.trim().length > 0 && (!isNew || (adult && terms && !!v.birth_date && v.birth_date <= maxBirth)) && (isNew || offDaySaveOk(initial.bio, v.bio));
  return (
    <View>
      <Field label="First name" hint={FIRST_NAME_HINT}><TextInput style={s.input} maxLength={40} value={v.first_name} onChangeText={(t) => set('first_name', t)} accessibilityLabel="First name" accessibilityHint={FIRST_NAME_HINT} autoComplete="given-name" textContentType="givenName" /></Field>
      {looksLikeSeveralNames(v.first_name) && <Text style={s.nudge} accessibilityLiveRegion="polite">{FIRST_NAME_PROMPT}</Text>}
      {isNew && <>
        <Field label="Date of birth" hint="Only your age is shown. You can’t change this later.">
          <DateField value={v.birth_date ?? ''} onChange={(d) => set('birth_date', d)} min="1920-01-01" max={maxBirth} />
        </Field>
        <Toggle title="I’m 18 or older" sub="Off Day is for adults only" value={adult} onChange={setAdult} />
      </>}
      <Field label="Industry and department">
        <Press onPress={() => setRolesOpen(true)} accessibilityRole="button" accessibilityLabel={`Industry and department, ${role ? role.name : 'choose'}`} style={[s.input, { justifyContent: 'center' }]}>
          <Text style={{ fontSize: 16, color: role ? C.ink : '#9a9db0' }}>{role ? `${role.industry} · ${role.name}` : 'Choose'}</Text></Press>
      </Field>
      <Field label="Your role"><TextInput style={s.input} maxLength={60} placeholder="Monitor engineer, 1st AD, stage manager" placeholderTextColor="#9a9db0" value={v.role_title} onChangeText={(t) => set('role_title', t)} accessibilityLabel="Your role" testID="role-title" /></Field>
      <CityPicker label="Home base" value={v.home_city_id} onChange={(id) => set('home_city_id', id)} />
      <Field label="My perfect off day"><TextInput style={[s.input, s.area]} multiline maxLength={OFF_DAY_MAX} placeholder="Sleep past call time, find the best tacos in town…" placeholderTextColor="#9a9db0" value={v.bio} onChangeText={(t) => set('bio', t)} accessibilityLabel="My perfect off day" />
        <Text style={[s.bioHint, offDayOk(v.bio) && { color: C.good }]} accessibilityLiveRegion="polite">{offDayHint(v.bio)}</Text></Field>
      {isNew && <>
        <Text style={s.disclosure}>{NO_BACKGROUND_CHECKS}</Text>
        <Toggle title="I agree to the Terms and Privacy Policy" sub="Read the Terms, Privacy Policy and Safety tips first." value={terms} onChange={setTerms} />
        <View style={{ flexDirection: 'row', gap: 16, marginBottom: 12 }}>
          {(['terms', 'privacy', 'safety'] as const).map((p) => <Press key={p} onPress={() => Linking.openURL(`${SITE_URL}/${p}`)} accessibilityRole="link"><Text style={s.link}>{p === 'terms' ? 'Terms' : p === 'privacy' ? 'Privacy Policy' : 'Safety tips'}</Text></Press>)}
        </View>
      </>}
      <ActionButton label={saveLabel ?? (isNew ? 'Create my profile' : 'Save profile')} done={isNew ? undefined : 'Saved'} disabled={!ok} onAction={() => onSave(v)} />
      <Sheet open={rolesOpen} onClose={() => setRolesOpen(false)} title="Industry and department" titleHidden>
        <Text style={s.sheetH} accessibilityRole="header">Industry and department</Text>
        <View>
          {industries.map((ind) => (
            <View key={ind}>
              <Text style={s.ind}>{ind}</Text>
              {roles.filter((r) => r.industry === ind).map((r) => (
                <Press key={r.id} onPress={() => { set('role_category_id', r.id); setRolesOpen(false); }} accessibilityRole="radio" accessibilityState={{ checked: v.role_category_id === r.id }} style={s.roleRow}>
                  <Text style={[s.roleT, v.role_category_id === r.id && { color: C.blueInk, fontWeight: '800' }]}>{r.name}</Text>
                  {v.role_category_id === r.id && <Text style={{ color: C.blue, fontWeight: '800' }}>✓</Text>}
                </Press>))}
            </View>))}
        </View>
      </Sheet>
    </View>
  );
}
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <View style={s.field}><Text style={s.label}>{label}</Text>{children}{hint ? <Text style={s.hint}>{hint}</Text> : null}</View>;
}
export function Toggle({ title, sub, value, onChange, testID }: { title: string; sub: string; value: boolean; onChange: (v: boolean) => void; testID?: string }) {
  return (
    <View style={s.toggle}>
      <View style={{ flex: 1 }}><Text style={s.toggleB}>{title}</Text><Text style={s.hint}>{sub}</Text></View>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={title} testID={testID} trackColor={{ true: C.blue, false: C.switchOff }} thumbColor="#fff" {...SWITCH_WEB} />
    </View>);
}
const s = StyleSheet.create({
  bioHint: { fontSize: 13, color: C.mute, marginTop: 6, lineHeight: 18 },
  field: { marginBottom: 12, gap: 6 },
  label: { fontSize: 14, fontWeight: '700', color: C.ink },
  hint: { fontSize: 12, color: C.mute },
  nudge: { fontSize: 13, lineHeight: 18, color: C.ink, backgroundColor: C.tint, borderRadius: 12, padding: 10, marginTop: -6, marginBottom: 12 },
  input: { minHeight: 48, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: '#fff', paddingHorizontal: 14, fontSize: 16, color: C.ink },
  area: { minHeight: 110, paddingTop: 12, textAlignVertical: 'top' },
  disclosure: { fontSize: 12, color: C.mute, marginVertical: 10, lineHeight: 17 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#eceef4' },
  toggleB: { fontWeight: '700', color: C.ink, fontSize: 15 },
  link: { color: C.blueInk, fontWeight: '700', fontSize: 14, minHeight: 32 },
  sheetH: { fontSize: 22, fontWeight: '800', color: C.ink, marginBottom: 8 },
  ind: { fontSize: 12, fontWeight: '800', color: C.mute, letterSpacing: 0.6, marginTop: 14, marginBottom: 4, textTransform: 'uppercase' },
  roleRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#eceef4' },
  roleT: { fontSize: 15, color: C.ink },
});
