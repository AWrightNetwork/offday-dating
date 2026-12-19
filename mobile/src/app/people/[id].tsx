// A member's full profile: the web's `get_profile_card` function, the same layout (ProfileView), like / pass, the
// safety menu, and the "no background checks" disclosure. Tapping a card in Discover or a person in Crossroads opens it.
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { supabase } from '../../lib/supabase';
import ProfileView from '../../components/ProfileView';
import ActionMenu from '../../components/ActionMenu';
import MatchScreen from '../../components/MatchScreen';
import Press from '../../components/Press';
import Skeleton from '../../components/Skeleton';
import { IconHeart } from '../../components/Icons';
import { play } from '../../lib/feedback';
import { limitMessage } from '../../../../lib/errors';
import { NO_BACKGROUND_CHECKS } from '../../../../lib/legal';
import type { Card } from '../../../../lib/format';
import { C } from '../../lib/motionTokens';

export default function Person() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [card, setCard] = useState<Card | null | undefined>(undefined);
  const [liked, setLiked] = useState(false);
  const [match, setMatch] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [likeErr, setLikeErr] = useState('');
  useEffect(() => {
    if (!id) return;
    supabase.rpc('get_profile_card', { target: id }).then(({ data, error }) => setCard(error ? null : ((data ?? []) as Card[])[0] ?? null));
    supabase.from('likes').select('likee_id').eq('likee_id', id).then(({ data }) => setLiked(!!data?.length));
  }, [id]);
  async function like() {
    const { data, error } = await supabase.rpc('like_member', { target: id });
    if (error) { setLikeErr(limitMessage(error) ?? 'That did not save. Try again.'); return; }
    setLikeErr(''); setLiked(true); if (data) setMatch(data as string);
  }
  async function pass() { await supabase.rpc('pass_member', { target: id }); router.back(); }

  const top = (
    <View style={[s.top, { paddingTop: insets.top + 6 }]}>
      <Press onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" style={s.circle}>
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={C.ink} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round"><Path d="M15 5l-7 7 7 7" /></Svg></Press>
      {card ? <Press onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel={`Options for ${card.first_name}`} style={s.circle}>
        <Svg width={20} height={20} viewBox="0 0 24 24" fill={C.ink}><Circle cx={5} cy={12} r={2} /><Circle cx={12} cy={12} r={2} /><Circle cx={19} cy={12} r={2} /></Svg></Press> : <View />}
    </View>
  );
  if (card === undefined) return <View style={s.page}>{top}<Skeleton kind="card" /></View>;
  if (card === null) return <View style={s.page}>{top}<View style={s.empty}><Text style={s.emptyB}>Profile not available</Text><Text style={s.meta}>This person isn’t visible to you right now.</Text></View></View>;
  return (
    <View style={s.page}>
      {top}
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 160 }}>
        <ProfileView card={card} />
        <Text style={s.disclosure}>{NO_BACKGROUND_CHECKS}</Text>
      </ScrollView>
      <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
        {likeErr ? <Text style={s.warn} accessibilityRole="alert">{likeErr}</Text> : null}
        {card.match_id ? (
          <Press onPress={() => router.push({ pathname: '/chat/[id]', params: { id: card.match_id!, name: card.first_name } })} accessibilityRole="button" style={s.btn}>
            <Text style={s.btnT}>Message {card.first_name}</Text></Press>
        ) : liked ? <Text style={[s.meta, { textAlign: 'center' }]}>You liked {card.first_name}. If they like you back, you’ll match.</Text>
        : <View style={s.actions}>
            <Press onPress={pass} accessibilityRole="button" accessibilityLabel={`Pass on ${card.first_name}`} style={s.round}><Text style={s.x}>✕</Text></Press>
            <Press onPress={() => { play('like'); like(); }} accessibilityRole="button" accessibilityLabel={`Like ${card.first_name}`} style={[s.round, s.like]}><IconHeart size={26} /></Press>
          </View>}
      </View>
      <ActionMenu open={menu} onClose={() => setMenu(false)} name={card.first_name} otherId={card.id} matchId={card.match_id ?? undefined} />
      {match && <MatchScreen name={card.first_name} city={card.shared?.[0]?.city} date={card.shared?.[0]?.date} myDay={card.shared?.[0]?.my_day} theirDay={card.shared?.[0]?.their_day} photoPath={card.photo_paths?.[0]}
        onPlan={() => { const m = match; setMatch(null); router.replace({ pathname: '/chat/[id]', params: { id: m, name: card.first_name } }); }} onClose={() => setMatch(null)} />}
    </View>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.page },
  top: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
  circle: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  disclosure: { fontSize: 12, color: C.mute, marginTop: 18, lineHeight: 17 },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 12, paddingHorizontal: 16, backgroundColor: 'rgba(244,245,249,.96)', gap: 10 },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 28 },
  round: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', borderWidth: 1, borderColor: C.line },
  like: { backgroundColor: C.blue, borderColor: C.blue },
  x: { fontSize: 24, fontWeight: '700', color: C.ink },
  btn: { height: 54, borderRadius: 14, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' },
  btnT: { color: '#fff', fontSize: 17, fontWeight: '700' },
  warn: { color: C.warn, backgroundColor: C.warnBg, padding: 12, borderRadius: 12 },
  meta: { color: C.mute, fontSize: 14 },
  empty: { alignItems: 'center', padding: 40, gap: 6 }, emptyB: { fontSize: 18, fontWeight: '800', color: C.ink },
});
