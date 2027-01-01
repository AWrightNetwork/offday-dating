// The waiting screen for everyone with access who is not (yet) an approved member: the native twin of
// app/pending/page.tsx. Same states and wording (no time promises, no reasons): finish your profile and send it,
// in review, or declined with the reapply rules.
import NotifyAsk from '../components/NotifyAsk';
import { useCallback, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View, Image } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Press from '../components/Press';
import ActionButton from '../components/ActionButton';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { signOutHere } from '../lib/push';
import { ONBOARDING_STEP_KEY, savedStep } from '../../../lib/onboardingStep';
import { useSession } from '../lib/session';
import { fmtDate, localDateOf } from '../../../lib/format';
import { CONTACT_EMAIL } from '../../../lib/legal';
import { C, F, TYPE } from '../lib/motionTokens';
import { WORDMARK } from '../lib/brand';

type Mine = { status: string; reapply_after: string | null; reapply_blocked: boolean } | null;
export default function Pending() {
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const [me, setMe] = useState<Mine>(null);
  const [msg, setMsg] = useState('');
  const [dates, setDates] = useState<number | null>(null);
  useFocusEffect(useCallback(() => {
    if (!session) return;
    supabase.from('profiles').select('status, reapply_after, reapply_blocked').eq('id', session.user.id).maybeSingle().then(async ({ data: p }) => {
      if (!p) return router.replace('/onboarding');
      if (p.status === 'approved') return router.replace('/');
      if (p.status === 'suspended' || p.status === 'removed') return router.replace('/account-review');
      // Left part-way through setup on this phone: carry on with the guided steps, not this page.
      if (p.status === 'profile_setup') {
        const step = savedStep(await AsyncStorage.getItem(ONBOARDING_STEP_KEY).catch(() => null), session.user.id);
        if (Number.isFinite(step) && step >= 1) return router.replace('/onboarding');
      }
      setMe(p as Mine);
      supabase.from('stops').select('id', { count: 'exact', head: true }).eq('user_id', session.user.id).then(({ count }) => setDates(count ?? 0));
    });
  }, [session]));
  async function submit() {
    setMsg('');
    const { error } = await supabase.rpc('submit_for_review');
    if (error) { setMsg(/photo|name|reapply|available/i.test(error.message) ? error.message.charAt(0).toUpperCase() + error.message.slice(1) + '.' : 'Something went wrong. Try again.'); return false; }
    setMe((m) => (m ? { ...m, status: 'in_review' } : m)); return true;
  }
  const canReapply = me?.status === 'rejected' && !me.reapply_blocked && (!me.reapply_after || new Date(me.reapply_after) <= new Date());
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.page }} contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: insets.bottom + 40 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <Image source={WORDMARK} style={[s.logo]} resizeMode="contain" accessible accessibilityLabel="Off Day Dating" /><Text style={s.pill}>Founding beta</Text></View>
      {!me ? <Text style={s.sub}>Loading…</Text> : me.status === 'profile_setup' ? <>
        <Text style={s.h1} accessibilityRole="header">Finish your profile</Text>
        <Text style={s.sub}>Add your name and at least one photo, then send it to the team for review.</Text>
        {msg ? <Text style={s.warn} accessibilityRole="alert">{msg}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Press onPress={() => router.push('/me/profile')} accessibilityRole="button" style={s.ghost}><Text style={s.ghostT}>Edit profile</Text></Press>
          <ActionButton label="Send for review" done="Sent" style={{ flex: 1 }} onAction={submit} />
        </View>
      </> : me.status === 'rejected' ? <>
        <Text style={s.h1} accessibilityRole="header">Thanks for applying</Text>
        <Text style={s.sub}>We can’t offer membership right now.</Text>
        {me.reapply_blocked ? <Text style={s.meta}>Reapplying isn’t available for this account.</Text>
          : canReapply ? <>{msg ? <Text style={s.warn} accessibilityRole="alert">{msg}</Text> : null}<ActionButton label="Apply again" done="Sent" onAction={submit} /></>
          : me.reapply_after ? <Text style={s.meta}>You can apply again from {fmtDate(localDateOf(me.reapply_after))}.</Text> : null}
      </> : <>
        <Text style={s.h1} accessibilityRole="header">We’re reviewing your profile</Text>
        <Text style={s.sub}>Off Day is invite-only while we build with our founding members. You’ll get a notification when you’re in.</Text>
        <View accessibilityLabel="Your progress" style={{ gap: 12, marginBottom: 16 }}>
          <Step state="done" text="Profile sent" />
          {dates ? <Step state="done" text="Travel dates added" />
            : <Step state="todo" text="Add your travel dates so people on your route are ready when you’re in" />}
          <Step state="now" text="Review by the Off Day team" />
        </View>
        {!dates && <Press onPress={() => router.push('/route')} accessibilityRole="button" style={[s.ghost, { alignSelf: 'flex-start' }]}><Text style={s.ghostT}>Add your travel dates</Text></Press>}
        {/* The screen promises a notification when they're in: offer it here, where they're waiting for it (31 Dec). */}
        <NotifyAsk where="pending" />
      </>}
      <Text style={[s.meta, { marginTop: 24, lineHeight: 20 }]}>Questions? Email{' '}
        <Text style={s.link} onPress={() => Linking.openURL(`mailto:${CONTACT_EMAIL}`)} accessibilityRole="link">{CONTACT_EMAIL}</Text>.</Text>
      <Press onPress={async () => { await signOutHere(); router.replace('/sign-in'); }} accessibilityRole="button" style={{ marginTop: 16, minHeight: 44, justifyContent: 'center' }}><Text style={s.link}>Sign out</Text></Press>
    </ScrollView>
  );
}
function Step({ state, text }: { state: 'done' | 'now' | 'todo'; text: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }} accessibilityLabel={`${text}${state === 'done' ? ', done' : state === 'now' ? ', in progress' : ''}`}>
      <View style={[st.dot, state === 'done' && st.dotDone, state === 'now' && st.dotNow]}>{state === 'done' && <Text style={st.tick}>✓</Text>}</View>
      <Text style={{ flex: 1, fontSize: 16, color: C.ink, lineHeight: 22 }}>{text}</Text>
    </View>
  );
}
const st = StyleSheet.create({
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: C.line, marginTop: 1, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: C.blue, borderColor: C.blue },
  dotNow: { borderColor: C.blue },
  tick: { color: '#fff', fontSize: 11, fontWeight: '800', lineHeight: 13 },
});
export const s = StyleSheet.create({
  logo: { width: 154, height: 28, marginBottom: 6 }, // the approved logo, same size as the website (audit D6)
  pill: { fontSize: 12, fontWeight: '800', color: C.blueInk, backgroundColor: C.tint, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, overflow: 'hidden' },
  h1: { fontFamily: F.display, fontSize: TYPE.title, color: C.ink, letterSpacing: -0.5, marginBottom: 8 },
  sub: { fontSize: 16, color: '#3f4150', lineHeight: 22, marginBottom: 16 },
  meta: { fontSize: 14, color: C.mute },
  link: { color: C.blueInk, fontWeight: '700', fontSize: 14 },
  warn: { color: C.warn, backgroundColor: C.warnBg, padding: 12, borderRadius: 12, marginBottom: 10 },
  ghost: { height: 52, paddingHorizontal: 18, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: '#fff', justifyContent: 'center' },
  ghostT: { fontWeight: '700', color: C.ink, fontSize: 16 },
});
