// Me → Preview (stage 5, approved 19 Dec): your profile exactly as other members see it, built from your own rows.
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ProfileView from '../../components/ProfileView';
import { SubHeader, useScrolled } from '../../components/SubScreen';
import Skeleton from '../../components/Skeleton';
import EditPreviewSwitch from '../../components/EditPreviewSwitch';
import DiscoverStrip from '../../components/DiscoverStrip';
import { supabase } from '../../lib/supabase';
import { useSession } from '../../lib/session';
import { localToday, type Card } from '../../../../lib/format';
import { OWN_SELECT, toOwnCard, type OwnRow } from '../../../../lib/ownCard';
import { C } from '../../lib/motionTokens';

export default function Preview() {
  const { session } = useSession();
  const uid = session?.user.id;
  const insets = useSafeAreaInsets();
  const [card, setCard] = useState<Card | null>(null);
  const { scrolled, onScroll } = useScrolled();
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
      {/* Same fixed header as the Edit side (Me sub-screens), so switching Edit/Preview doesn't move the title. */}
      <SubHeader title="Edit profile" scrolled={scrolled} />
      <ScrollView onScroll={onScroll} scrollEventThrottle={32} contentContainerStyle={{ paddingTop: 16, paddingBottom: insets.bottom + 60 }}>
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
  note: { marginHorizontal: 16, marginBottom: 14, backgroundColor: '#fff', borderRadius: 18, padding: 14, gap: 4 },
  noteB: { fontSize: 15, fontWeight: '700', color: C.ink },
  noteT: { fontSize: 14, color: C.mute, lineHeight: 20 },
});
