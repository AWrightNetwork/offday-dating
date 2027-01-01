// Sign-up and onboarding: the native twin of app/onboarding/page.tsx, five steps with the same data, rules and
// wording: 1 You (name, birth date, home base, 18+, the no-background-checks disclosure, Terms) creates the profile;
// 2 Your work (industry, department, role, and who shouldn't see you); 3 Photos (at least one); 4 Where you'll be
// (the travel schedule editor; can be skipped); 5 Your perfect off day, then the profile goes to the team for review
// (submit_for_review). The step is remembered on the phone, so leaving and coming back resumes where you were.
import YesPicker from '../components/YesPicker';
import { offDayExamples, offDayHint, offDayOk } from '../../../lib/offDay';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance, Image } from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Press from '../components/Press';
import Sheet from '../components/Sheet';
import CityPicker from '../components/CityPicker';
import DateField from '../components/DateField';
import PhotoManager from '../components/PhotoManager';
import RouteEditor from '../components/RouteEditor';
import ActionButton from '../components/ActionButton';
import { Toggle } from '../components/ProfileForm';
import { supabase, SITE_URL } from '../lib/supabase';
import { useSession } from '../lib/session';
import { limitMessage } from '../../../lib/errors';
import { localToday } from '../../../lib/format';
import { TERMS_VERSION, NO_BACKGROUND_CHECKS } from '../../../lib/legal';
import { latestAdultBirthDate } from '../../../lib/birthDate';
import { C, F, TYPE } from '../lib/motionTokens';
import { RevealContext, revealAboveKeyboard } from '../lib/reveal';

const STEPS = ['You', 'Your work', 'Photos', 'Where you’ll be', 'Your off day'] as const;   // labels as on the web
const DONE = STEPS.length;
import { ONBOARDING_STEP_KEY as KEY, savedStep, stepValue } from '../../../lib/onboardingStep';
import { FIRST_NAME_HINT, FIRST_NAME_PROMPT, looksLikeSeveralNames } from '../../../lib/firstName';
import StatusScrim from '../components/StatusScrim';
import { WORDMARK } from '../lib/brand';
type Role = { id: number; name: string; industry: string };

export default function Onboarding() {
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const uid = session?.user.id ?? null;
  const [step, setStepState] = useState<number | null>(null);
  const [err, setErr] = useState('');
  const [roles, setRoles] = useState<Role[]>([]);
  const [first, setFirst] = useState(''); const [dob, setDob] = useState('');
  const [adult, setAdult] = useState(false); const [terms, setTerms] = useState(false);
  const [home, setHome] = useState<number | null>(null);
  const [industry, setIndustry] = useState(''); const [roleCat, setRoleCat] = useState<number | null>(null); const [roleTitle, setRoleTitle] = useState('');
  const [deptOpen, setDeptOpen] = useState(false);
  const [tour, setTour] = useState(''); const [company, setCompany] = useState('');
  const [hideTour, setHideTour] = useState(true); const [hideCompany, setHideCompany] = useState(false);
  const [photoCount, setPhotoCount] = useState(0);
  const [bio, setBio] = useState('');
  const [askYes, setAskYes] = useState(false);   // the optional Say yes to screen, between the last step and the payoff
  const [yes, setYes] = useState<string[]>([]);
  const [ideas, setIdeas] = useState(0);   // which three examples show
  const [payoff, setPayoff] = useState<{ dates: number; cities: number; people: number | null; approved: boolean } | null>(null);
  const scroller = useRef<ScrollViewInstance>(null);
  const reveal = useMemo(() => revealAboveKeyboard(scroller), []);
  // Each new step starts at its heading, as on the website (the scroll position used to carry over, hiding it).
  const setStep = useCallback((n: number) => { setStepState(n); setErr(''); if (uid) (n === DONE ? AsyncStorage.removeItem(KEY) : AsyncStorage.setItem(KEY, stepValue(uid, n))).catch(() => {}); /* setup is done at the summary, so leaving from there never resumes setup */ scroller.current?.scrollTo({ y: 0, animated: false }); }, [uid]);

  useEffect(() => { supabase.from('role_categories').select('id, name, industry').order('sort').then(({ data }) => setRoles((data ?? []) as Role[])); }, []);
  useEffect(() => { if (roleCat && !industry) { const r = roles.find((x) => x.id === roleCat); if (r) setIndustry(r.industry); } }, [roles, roleCat, industry]);
  // Resume where the member left off.
  useEffect(() => {
    if (!uid) return;
    (async () => {
      const { data: p, error } = await supabase.from('profiles')
        .select('first_name, role_category_id, role_title, home_city_id, bio, tour_name, company, hide_from_own_tour, hide_from_company').eq('id', uid).maybeSingle();
      if (error) { setErr('Could not load your account. Close the app and open it again.'); setStepState(0); return; }
      if (!p) { setStep(0); return; }
      const saved = savedStep(await AsyncStorage.getItem(KEY).catch(() => null), uid);
      if (!Number.isFinite(saved) || saved < 1) { router.replace('/'); return; }   // an existing member, not mid-setup
      setFirst(p.first_name); setRoleCat(p.role_category_id); setRoleTitle(p.role_title ?? ''); setHome(p.home_city_id); setBio(p.bio ?? '');
      setTour(p.tour_name ?? ''); setCompany(p.company ?? ''); setHideTour(p.hide_from_own_tour); setHideCompany(p.hide_from_company);
      setStep(Math.min(saved, STEPS.length - 1));
    })();
  }, [uid, setStep]);

  async function createProfile() {
    setErr('');
    const { error } = await supabase.from('profiles').insert({ id: uid, first_name: first.trim(), birth_date: dob, home_city_id: home, mode: 'date', terms_version: TERMS_VERSION });
    if (error) { setErr(error.message.includes('adults_only') ? 'Off Day is for adults 18 and over.' : (limitMessage(error) ?? 'Could not save. Try again.')); return false; }
    setStep(1); return true;
  }
  async function update(patch: Record<string, unknown>, next: number) {
    setErr('');
    const { error } = await supabase.from('profiles').update(patch).eq('id', uid!);
    if (error) { setErr(limitMessage(error) ?? 'Could not save. Try again.'); return false; }
    setStep(next); return true;
  }
  async function toPayoff() {
    if (!offDayOk(bio)) return;   // required (31 Dec); the button is disabled too
    setErr('');
    const { error } = await supabase.from('profiles').update({ mode: 'date', bio: bio.trim() || null }).eq('id', uid!);
    if (error) { setErr(limitMessage(error) ?? 'Could not save. Try again.'); return false; }
    const today = localToday();
    const [{ data: stops }, { data: prof }, { data: n }] = await Promise.all([
      supabase.from('stops').select('stop_date, city_id').gte('stop_date', today),
      supabase.from('profiles').select('status').eq('id', uid!).maybeSingle(),
      supabase.rpc('my_route_count'),   // a number only, and null below 3 so it can't reveal one person's whereabouts
    ]);
    setPayoff({ dates: stops?.length ?? 0, cities: new Set((stops ?? []).map((x: { city_id: number }) => x.city_id)).size, people: typeof n === 'number' ? n : null, approved: prof?.status === 'approved' });
    setAskYes(true); setStep(DONE); return true;
  }
  async function saveYes() {
    if (yes.length) {
      const { error } = await supabase.from('profiles').update({ yes_to: yes }).eq('id', uid!);
      if (error) { setErr(limitMessage(error) ?? 'Could not save. Try again.'); return false; }
    }
    setErr(''); setAskYes(false); return true;
  }
  async function finish() {
    await AsyncStorage.removeItem(KEY).catch(() => {});
    await supabase.rpc('submit_for_review');   // if something is missing, the waiting screen says what
    const { data } = await supabase.from('profiles').select('status').eq('id', uid!).maybeSingle();
    router.replace(data?.status === 'approved' ? '/' : '/pending');
    return true;
  }

  const industries = [...new Set(roles.map((r) => r.industry))];
  const maxBirth = latestAdultBirthDate();
  if (step === null) return <View style={[s.page, { paddingTop: insets.top + 24, paddingHorizontal: 20 }]}><Text style={s.meta}>{err || 'Loading…'}</Text></View>;
  const role = roles.find((r) => r.id === roleCat);
  return (
    <View style={s.page}>
      <RevealContext.Provider value={reveal}>
      <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" ref={scroller} contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: insets.bottom + 40 }} automaticallyAdjustKeyboardInsets>
        <Image source={WORDMARK} style={[s.logo]} resizeMode="contain" accessible accessibilityLabel="Off Day Dating" />
        {step < DONE && <>
          <View style={s.steps} accessibilityLabel={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}>
            {STEPS.map((x, i) => <View key={x} style={[s.dot, i < step && s.dotDone, i === step && s.dotOn]} />)}
          </View>
          <Text style={s.stepN}>Step {step + 1} of {STEPS.length}</Text>
        </>}
        {err ? <Text style={s.warn} accessibilityRole="alert">{err}</Text> : null}

        {step === 0 && <>
          <Text style={[s.h1, { fontSize: 28 }]} accessibilityRole="header">Welcome to Off Day</Text>
          <Text style={s.sub}>Dating for people who travel for work. Setup takes about 3 minutes.</Text>
          <Text style={s.label}>First name</Text>
          <TextInput style={s.input} maxLength={40} autoComplete="given-name" textContentType="givenName" value={first} onChangeText={setFirst} accessibilityLabel="First name" accessibilityHint={FIRST_NAME_HINT} testID="first-name" />
          <Text style={s.hint}>{FIRST_NAME_HINT}</Text>
          {looksLikeSeveralNames(first) && <Text style={s.nudge} accessibilityLiveRegion="polite">{FIRST_NAME_PROMPT}</Text>}
          <Text style={s.label}>Date of birth</Text>
          <DateField value={dob} onChange={setDob} min="1920-01-01" max={maxBirth} />
          <Text style={s.hint}>Only your age is shown. You can’t change this later.</Text>
          <View style={{ marginTop: 10 }}><CityPicker label="Home base" value={home} onChange={setHome} /></View>
          <Toggle title="I’m 18 or older" sub="Off Day is for adults only" value={adult} onChange={setAdult} testID="adult" />
          <Text style={s.disclosure}>{NO_BACKGROUND_CHECKS}</Text>
          <Toggle title="I agree to the Terms and Privacy Policy" sub="I’ve read the Terms, Privacy Policy and Safety tips." value={terms} onChange={setTerms} testID="terms" />
          <View style={s.links}>{(['terms', 'privacy', 'safety'] as const).map((p) => (
            <Press key={p} onPress={() => Linking.openURL(`${SITE_URL}/${p}`)} accessibilityRole="link"><Text style={s.link}>{p === 'terms' ? 'Terms' : p === 'privacy' ? 'Privacy Policy' : 'Safety tips'}</Text></Press>))}</View>
          <ActionButton label="Continue" disabled={!first.trim() || !dob || dob > maxBirth || !adult || !terms} onAction={createProfile} />
        </>}

        {step === 1 && <>
          <Text style={s.h1} accessibilityRole="header">Your work</Text>
          <Text style={s.sub}>Helps people know who they’re meeting.</Text>
          <Text style={s.label}>Industry</Text>
          <View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel="Industry">
            {industries.map((ind) => (
              <Press key={ind} onPress={() => { setIndustry(ind); if (roles.find((r) => r.id === roleCat)?.industry !== ind) setRoleCat(null); }}
                accessibilityRole="radio" accessibilityState={{ checked: industry === ind }} style={[s.chip, industry === ind && s.chipOn]}>
                <Text style={[s.chipT, industry === ind && s.chipOnT]}>{ind}</Text></Press>))}
          </View>
          {industry ? <>
            <Text style={s.label}>Department</Text>
            <Press onPress={() => setDeptOpen(true)} accessibilityRole="button" accessibilityLabel={`Department, ${role && role.industry === industry ? role.name : 'choose'}`} style={[s.input, { justifyContent: 'center' }]}>
              <Text style={{ fontSize: 16, color: role ? C.ink : '#9a9db0' }}>{role && role.industry === industry ? role.name : 'Choose'}</Text></Press>
          </> : null}
          <Text style={s.label}>Your role</Text>
          <TextInput style={s.input} maxLength={60} placeholder="Monitor engineer, 1st AD, flight attendant" placeholderTextColor="#9a9db0" value={roleTitle} onChangeText={setRoleTitle} accessibilityLabel="Your role" />
          <View style={s.private}>
            <Text style={s.privB}>Who shouldn’t see you?</Text>
            <Text style={s.hint}>Never shown on your profile. We only use these to hide you from people you work with.</Text>
            <Text style={s.label}>Tour, production or team</Text>
            <TextInput style={s.input} maxLength={80} placeholder="Optional" placeholderTextColor="#9a9db0" value={tour} onChangeText={setTour} accessibilityLabel="Tour, production or team" />
            <Toggle title="Hide me from my own tour, production or team" sub="On by default" value={hideTour} onChange={setHideTour} />
            <Text style={s.label}>Company</Text>
            <TextInput style={s.input} maxLength={80} placeholder="Optional" placeholderTextColor="#9a9db0" value={company} onChangeText={setCompany} accessibilityLabel="Company" />
            <Toggle title="Hide me from people at my company" sub="" value={hideCompany} onChange={setHideCompany} />
            {((hideTour && !tour.trim()) || (hideCompany && !company.trim())) ? <Text style={s.hint}>Add the name above for this to work.</Text> : null}
          </View>
          <Nav back={() => setStep(0)}>
            <ActionButton label="Continue" disabled={!roleCat} style={{ flex: 1 }} onAction={() => update({ role_category_id: roleCat, role_title: roleTitle.trim() || null, tour_name: tour.trim() || null, company: company.trim() || null, hide_from_own_tour: hideTour, hide_from_company: hideCompany }, 2)} />
          </Nav>
          <Sheet open={deptOpen} onClose={() => setDeptOpen(false)} title="Department" titleHidden>
            <Text style={s.sheetH} accessibilityRole="header">Department</Text>
            <View>{roles.filter((r) => r.industry === industry).map((r) => (
              <Press key={r.id} onPress={() => { setRoleCat(r.id); setDeptOpen(false); }} accessibilityRole="radio" accessibilityState={{ checked: roleCat === r.id }} style={s.roleRow}>
                <Text style={[s.roleT, roleCat === r.id && { color: C.blueInk, fontWeight: '800' }]}>{r.name}</Text>{roleCat === r.id && <Text style={{ color: C.blue, fontWeight: '800' }}>✓</Text>}</Press>))}
            </View>
          </Sheet>
        </>}

        {step === 2 && uid && <>
          <Text style={s.h1} accessibilityRole="header">Add your photos</Text>
          <Text style={s.sub}>Real, recent photos of you. Location data is removed before upload. Add at least one; three or more works best.</Text>
          <PhotoManager uid={uid} onCount={setPhotoCount} />
          <Nav back={() => setStep(1)}>
            <ActionButton label={photoCount < 1 ? 'Add a photo to continue' : 'Continue'} disabled={photoCount < 1} style={{ flex: 1 }} onAction={async () => { setStep(3); return true; }} />
          </Nav>
        </>}

        {step === 3 && uid && <>
          <Text style={s.h1} accessibilityRole="header">Where you’ll be</Text>
          <Text style={s.sub}>Off Day matches you with people in the same city on the same day, so it needs your upcoming dates. <Text style={{ fontWeight: '800' }}>Your schedule is never shown to anyone.</Text> Others only see the days you share a city with them.</Text>
          <RouteEditor embedded />
          <Nav back={() => setStep(2)}>
            <ActionButton label="Continue" style={{ flex: 1 }} onAction={async () => { setStep(4); return true; }} />
          </Nav>
          <Text style={[s.meta, { textAlign: 'center' }]}>No dates yet? Skip this and add them later from Crossroads.</Text>
        </>}

        {step === 4 && <>
          <Text style={s.h1} accessibilityRole="header">Your perfect off day</Text>
          <Text style={s.sub}>Beyond your photos and your route: how you like to spend a free day. It’s what people read first, and the easiest thing to message you about.</Text>
          <TextInput style={[s.input, s.area]} multiline maxLength={300} placeholder="Sleep in, find the best tacos in town, catch someone else's show…" placeholderTextColor="#9a9db0" value={bio} onChangeText={setBio} accessibilityLabel="My perfect off day" testID="bio" />
          <Text style={[s.hint, offDayOk(bio) && { color: C.good }]} accessibilityLiveRegion="polite">{offDayHint(bio)}</Text>
          <View style={s.examples} accessibilityLabel="Examples">
            <Text style={s.k}>FOR EXAMPLE</Text>
            {offDayExamples(ideas).map((x) => <Text key={x} style={s.example}>“{x}”</Text>)}
            <Press onPress={() => setIdeas((n) => n + 1)} accessibilityRole="button" hitSlop={8}><Text style={s.moreIdeas}>More ideas</Text></Press>
          </View>
          <Nav back={() => setStep(3)}><ActionButton label="Finish" disabled={!offDayOk(bio)} style={{ flex: 1 }} onAction={toPayoff} /></Nav>
        </>}

        {step === DONE && askYes && <>
          <Text style={s.stepN}>OPTIONAL</Text>
          <Text style={s.h1} accessibilityRole="header">What would you say yes to on an off day?</Text>
          <Text style={s.sub}>Pick up to five. When someone you cross paths with picks the same, we’ll show you both. You can change these any time.</Text>
          <Press onPress={() => { setErr(''); setAskYes(false); }} accessibilityRole="button" hitSlop={8} testID="yes-skip"><Text style={s.skip}>Skip for now</Text></Press>
          <YesPicker value={yes} onChange={setYes} />
          <ActionButton label={yes.length ? 'Continue' : 'Skip for now'} onAction={saveYes} style={{ marginTop: 18 }} />
        </>}
        {step === DONE && !askYes && payoff && <>
          <Text style={s.h1} accessibilityRole="header">You’re all set, {first}</Text>
          {payoff.dates === 0 ? <Text style={s.sub}>Add your upcoming dates and Off Day will show you who’s in the same city on the same day.</Text> : (
            <View style={s.payoff}>
              <Text style={s.payoffN}>{payoff.dates}</Text>
              <View style={{ flex: 1 }}><Text style={s.privB}>{payoff.dates === 1 ? 'date' : 'dates'} in {payoff.cities} {payoff.cities === 1 ? 'city' : 'cities'}</Text>
                <Text style={s.hint}>{payoff.people !== null ? `${payoff.people} people cross your route already.${payoff.approved ? '' : ' You’ll see who once your profile is approved.'}`
                  : payoff.approved ? 'Crossroads fills in as more people add their schedules. We’ll tell you when someone lands on your route.'
                  : 'Once your profile is approved, Crossroads shows who’s there on the same days.'}</Text></View>
            </View>)}
          {MORE_DATES_BELOW > payoff.dates && (
            <View style={s.more}>
              <Text style={s.privB}>{payoff.dates === 0 ? 'Add your next few months' : 'Add the rest of your next few months'}</Text>
              <Text style={s.hint}>Every date is another chance to cross paths. Paste a whole tour schedule or add them one by one.</Text>
              <Press onPress={() => router.push('/route')} accessibilityRole="button" style={s.moreBtn}><Text style={s.moreT}>Add more dates</Text></Press>
            </View>)}
          <Text style={[s.meta, { marginVertical: 12 }]}>You can change who sees you, reveal your city only on the day, or take a break any time in Me → Privacy.</Text>
          <ActionButton label={payoff.approved ? 'See your Crossroads' : 'Continue'} onAction={finish} />
        </>}
      </ScrollView>
      </RevealContext.Provider>
      <StatusScrim />
    </View>
  );
}
function Nav({ back, children }: { back: () => void; children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, marginVertical: 16 }}>
      <Press onPress={back} accessibilityRole="button" style={s.back}><Text style={s.backT}>Back</Text></Press>
      {children}
    </View>);
}
// Fewer dates than this at the end of setup: invite the rest (31 Dec). Overlap grows with every date added.
const MORE_DATES_BELOW = 5;
const s = StyleSheet.create({
  skip: { fontSize: 15, fontWeight: '800', color: C.blueInk, paddingVertical: 6, marginBottom: 6 },
  k: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, color: C.mute },
  moreIdeas: { fontSize: 15, fontWeight: '800', color: C.blueInk, paddingTop: 4 },
  examples: { backgroundColor: C.soft, borderRadius: 14, padding: 14, gap: 8, marginTop: 4 },
  example: { fontSize: 15, lineHeight: 21, color: C.ink, fontStyle: 'italic' },
  more: { backgroundColor: C.tint, borderRadius: 18, padding: 16, gap: 6, marginTop: 12 },
  moreBtn: { alignSelf: 'flex-start', marginTop: 6, borderRadius: 999, paddingHorizontal: 18, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  moreT: { color: C.blueInk, fontWeight: '800', fontSize: 15 },
  page: { flex: 1, backgroundColor: C.page },
  logo: { width: 154, height: 28, marginBottom: 16 }, // the approved logo, same size as the website (audit D6)
  steps: { flexDirection: 'row', gap: 6, marginBottom: 6 },
  dot: { flex: 1, height: 5, borderRadius: 3, backgroundColor: '#e1e4ee' }, dotDone: { backgroundColor: '#9fb0f5' }, dotOn: { backgroundColor: C.blue },
  stepN: { fontWeight: '700', color: C.mute, fontSize: 13, marginBottom: 14 },
  h1: { fontFamily: F.display, fontSize: TYPE.title, color: C.ink, letterSpacing: -0.5, marginBottom: 6 },
  sub: { fontSize: 16, color: '#3f4150', lineHeight: 22, marginBottom: 16 },
  label: { fontSize: 14, fontWeight: '700', color: C.ink, marginTop: 10, marginBottom: 6 },
  input: { minHeight: 48, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: '#fff', paddingHorizontal: 14, fontSize: 16, color: C.ink },
  area: { minHeight: 120, paddingTop: 12, textAlignVertical: 'top' },
  hint: { fontSize: 12, color: C.mute, marginTop: 4 },
  nudge: { fontSize: 13, lineHeight: 18, color: C.ink, backgroundColor: C.tint, borderRadius: 12, padding: 10, marginTop: 8 },
  meta: { fontSize: 13, color: C.mute },
  disclosure: { fontSize: 12, color: C.mute, marginVertical: 10, lineHeight: 17 },
  links: { flexDirection: 'row', gap: 16, marginBottom: 12 }, link: { color: C.blueInk, fontWeight: '700', fontSize: 14, minHeight: 32 },
  warn: { color: C.warn, backgroundColor: C.warnBg, padding: 12, borderRadius: 12, marginBottom: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 999, borderWidth: 1.5, borderColor: C.line, backgroundColor: '#fff', paddingVertical: 9, paddingHorizontal: 14 },
  chipOn: { backgroundColor: C.blue, borderColor: C.blue }, chipT: { fontWeight: '700', color: C.ink, fontSize: 14 }, chipOnT: { color: '#fff' },
  private: { marginTop: 18, padding: 14, borderRadius: 18, backgroundColor: '#fff', borderWidth: 1, borderColor: C.line },
  privB: { fontWeight: '800', color: C.ink, fontSize: 15 },
  back: { height: 52, paddingHorizontal: 20, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: '#fff', justifyContent: 'center' },
  backT: { fontWeight: '700', color: C.ink, fontSize: 16 },
  sheetH: { fontSize: 22, fontWeight: '800', color: C.ink, marginBottom: 8 },
  roleRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#eceef4' },
  roleT: { fontSize: 15, color: C.ink },
  payoff: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 20, backgroundColor: C.tint, marginVertical: 8 },
  payoffN: { fontSize: 44, fontWeight: '800', color: C.blue },
});
