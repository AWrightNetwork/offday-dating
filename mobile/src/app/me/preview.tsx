// Me → Preview (stage 5, approved 19 Dec): your profile exactly as other members see it, built from your own rows.
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import ProfileView from '../../components/ProfileView';
import Press from '../../components/Press';
import Skeleton from '../../components/Skeleton';
import EditPreviewSwitch from '../../components/EditPreviewSwitch';
import DiscoverStrip from '../../components/DiscoverStrip';
import { supabase } from '../../lib/supabase';
import { useSession } from '../../lib/session';
import { localToday, type Card } from '../../../../lib/format';
import { OWN_SELECT, toOwnCard, type OwnRow } from '../../../../lib/ownCard';
import { C, F } from '../../lib/motionTokens';

export default function Preview() {
  const { session } = useSession();
  const uid = session?.user.id;
  const insets = useSafeAreaInsets();
  const [card, setCard] = useState<Card | null>(null);
  useEffect(() => {
    if (!uid) return;
    Promise.all([
      supabase.from('profiles').select(OWN_SELECT).eq('id', uid).single(),
      supabase.from('photos').select('storage_path').order('position'),
    ]).then(([p, ph]) => {
      if (p.data) setCard(toOwnCard(p.data as unknown as OwnRow, ((ph.data ?? []) as { storage_path: string }[]).map((x) => x.storage_path), localToday()));
    });
  }, [uid]);
  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }}>
        <View style={[s.head, { paddingTop: insets.top + 6 }]}>
          <Press onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" style={s.circle}>
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={C.ink} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round"><Path d="M15 5l-7 7 7 7" /></Svg></Press>
          <Text style={s.title} accessibilityRole="header">Edit profile</Text>
          <View style={{ width: 44 }} />
        </View>
        <View style={{ paddingHorizontal: 16 }}><EditPreviewSwitch on="preview" /></View>
        <View style={s.note}><Text style={s.noteB}>This is what other members see.</Text>
          <Text style={s.noteT}>Shared days are worked out for each member, so they aren’t shown here.</Text></View>
        {card ? <View style={{ paddingHorizontal: 16 }}><DiscoverStrip card={card} /></View> : null}
        {card ? <ProfileView card={card} preview /> : <View style={{ padding: 16 }}><Skeleton kind="card" /></View>}
      </ScrollView>
    </View>
  );
}
const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 12 },
  circle: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: F.display, fontSize: 24, color: C.ink },
  edit: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  editT: { color: C.blueInk, fontWeight: '700', fontSize: 15 },
  note: { marginHorizontal: 16, marginBottom: 14, backgroundColor: '#fff', borderRadius: 18, padding: 14, gap: 4 },
  noteB: { fontSize: 15, fontWeight: '700', color: C.ink },
  noteT: { fontSize: 14, color: C.mute, lineHeight: 20 },
});
