// Where a suspended or removed member lands: the native twin of app/account-review/page.tsx. Wording from the
// report playbook: never says who reported them or why.
import { useEffect, useState } from 'react';
import { Linking, ScrollView, Text, View, Image } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Press from '../components/Press';
import { supabase } from '../lib/supabase';
import { signOutHere } from '../lib/push';
import { useSession } from '../lib/session';
import { s } from './pending';
import { C } from '../lib/motionTokens';
import { WORDMARK } from '../lib/brand';

export default function AccountReview() {
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const [removed, setRemoved] = useState<boolean | null>(null);
  useEffect(() => {
    if (!session) return;
    supabase.from('profiles').select('status, removed_at').eq('id', session.user.id).maybeSingle().then(({ data: p }) => {
      if (!p) return router.replace('/onboarding');
      if (p.status !== 'suspended' && p.status !== 'removed') return router.replace('/');
      setRemoved(p.status === 'removed' || !!p.removed_at);
    });
  }, [session]);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.page }} contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: insets.bottom + 40 }}>
      <Image source={WORDMARK} style={{ width: 154, height: 28, marginBottom: 20 }} resizeMode="contain" accessible accessibilityLabel="Off Day Dating" />
      {removed === null ? <Text style={s.sub}>Loading…</Text> : removed ? <>
        <Text style={s.h1} accessibilityRole="header">Your account has been removed</Text>
        <Text style={s.sub}>Your Off Day account has been removed for breaking our community rules. This decision is final.</Text>
      </> : <>
        <Text style={s.h1} accessibilityRole="header">Your account is temporarily restricted</Text>
        <Text style={s.sub}>Your account is temporarily restricted while we review something. You can’t use Off Day during this time. If you think this is a mistake or want to share information, email us.</Text>
      </>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
        <Text style={s.meta}>Questions? Email </Text>
        <Press onPress={() => Linking.openURL('mailto:hello@offdaydating.com')} accessibilityRole="link"><Text style={s.link}>hello@offdaydating.com</Text></Press>
      </View>
      <Press onPress={async () => { await signOutHere(); router.replace('/sign-in'); }} accessibilityRole="button" style={[s.ghost, { marginTop: 20, alignItems: 'center' }]}><Text style={s.ghostT}>Sign out</Text></Press>
    </ScrollView>
  );
}
