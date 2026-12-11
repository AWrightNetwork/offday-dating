// The waiting screen for everyone with access who is not (yet) an approved member: the native twin of
// app/pending/page.tsx. Same states and wording (no time promises, no reasons): finish your profile and send it,
// in review, or declined with the reapply rules.
import { useCallback, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Press from '../components/Press';
import ActionButton from '../components/ActionButton';
import { supabase } from '../lib/supabase';
import { useSession } from '../lib/session';
import { fmtDate } from '../../../lib/format';
import { CONTACT_EMAIL } from '../../../lib/legal';
import { C } from '../lib/motionTokens';

type Mine = { status: string; reapply_after: string | null; reapply_blocked: boolean } | null;
export default function Pending() {
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const [me, setMe] = useState<Mine>(null);
  const [msg, setMsg] = useState('');
  useFocusEffect(useCallback(() => {
    if (!session) return;
    supabase.from('profiles').select('status, reapply_after, reapply_blocked').eq('id', session.user.id).maybeSingle().then(({ data: p }) => {
      if (!p) return router.replace('/onboarding');
      if (p.status === 'approved') return router.replace('/');
      if (p.status === 'suspended' || p.status === 'removed') return router.replace('/account-review');
      setMe(p as Mine);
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
        <Text style={s.brand}>Off Day</Text><Text style={s.pill}>Founding beta</Text></View>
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
          : me.reapply_after ? <Text style={s.meta}>You can apply again from {fmtDate(me.reapply_after.slice(0, 10))}.</Text> : null}
      </> : <>
        <Text style={s.h1} accessibilityRole="header">We’re reviewing your profile</Text>
        <Text style={s.sub}>Off Day is invite-only while we build with our founding members. You’ll get a notification when you’re in.</Text>
        <Press onPress={() => router.push('/route')} accessibilityRole="button" style={[s.ghost, { alignSelf: 'flex-start' }]}><Text style={s.ghostT}>Add your travel dates</Text></Press>
      </>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 24 }}>
        <Text style={s.meta}>Questions? Email </Text>
        <Press onPress={() => Linking.openURL(`mailto:${CONTACT_EMAIL}`)} accessibilityRole="link"><Text style={s.link}>{CONTACT_EMAIL}</Text></Press>
      </View>
      <Press onPress={async () => { await supabase.auth.signOut(); router.replace('/sign-in'); }} accessibilityRole="button" style={{ marginTop: 16, minHeight: 44, justifyContent: 'center' }}><Text style={s.link}>Sign out</Text></Press>
    </ScrollView>
  );
}
export const s = StyleSheet.create({
  brand: { fontSize: 20, fontWeight: '800', color: C.blue },
  pill: { fontSize: 12, fontWeight: '800', color: C.blueInk, backgroundColor: C.tint, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, overflow: 'hidden' },
  h1: { fontSize: 30, fontWeight: '800', color: C.ink, letterSpacing: -0.6, marginBottom: 8 },
  sub: { fontSize: 16, color: '#3f4150', lineHeight: 22, marginBottom: 16 },
  meta: { fontSize: 14, color: C.mute },
  link: { color: C.blueInk, fontWeight: '700', fontSize: 14 },
  warn: { color: C.warn, backgroundColor: C.warnBg, padding: 12, borderRadius: 12, marginBottom: 10 },
  ghost: { height: 52, paddingHorizontal: 18, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: '#fff', justifyContent: 'center' },
  ghostT: { fontWeight: '700', color: C.ink, fontSize: 16 },
});
