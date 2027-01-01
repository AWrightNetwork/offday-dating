// A member's full profile: the web's `get_profile_card` function, the same layout (ProfileView), like / pass, the
// safety menu, and the "no background checks" disclosure. Tapping a card in Discover or a person in Crossroads opens it.
import NoteSheet from '../../components/NoteSheet';
import { noteDayLine, type IncomingNote } from '../../../../lib/notes';
import { useEffect, useState } from 'react';
import { screenTimer } from '../../lib/perf';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { supabase } from '../../lib/supabase';
import ProfileView, { heroHeight } from '../../components/ProfileView';
import ActionMenu from '../../components/ActionMenu';
import MatchScreen from '../../components/MatchScreen';
import Press from '../../components/Press';
import Skeleton from '../../components/Skeleton';
import { IconHeart } from '../../components/Icons';
import { play } from '../../lib/feedback';
import { limitMessage } from '../../../../lib/errors';
import { NO_BACKGROUND_CHECKS } from '../../../../lib/legal';
import type { Card } from '../../../../lib/format';
import { C, F } from '../../lib/motionTokens';
import { fmtDate } from '../../../../lib/format';
import { overlapTag } from '../../../../lib/overlap';

export default function Person() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [card, setCard] = useState<Card | null | undefined>(undefined);
  const [barH, setBarH] = useState(72);
  const [perfReady] = useState(() => screenTimer('profile'));
  const [liked, setLiked] = useState(false);
  const [match, setMatch] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [likeErr, setLikeErr] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const [sentNote, setSentNote] = useState(false);
  const [incoming, setIncoming] = useState<IncomingNote | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const { width, height } = useWindowDimensions();
  useEffect(() => {
    if (!id) return;
    supabase.rpc('get_profile_card', { target: id }).then(({ data, error }) => { setCard(error ? null : ((data ?? []) as Card[])[0] ?? null); perfReady(); });
    supabase.from('likes').select('likee_id').eq('likee_id', id).then(({ data }) => setLiked(!!data?.length));
    // A note they sent you (prototype). Missing function (e.g. not on this backend) just means no note.
    supabase.rpc('my_notes').then(({ data, error }) => { if (!error) setIncoming(((data ?? []) as IncomingNote[]).find((n) => n.liker_id === id) ?? null); });
  }, [id]);
  async function like() {
    const { data, error } = await supabase.rpc('like_member', { target: id });
    if (error) { setLikeErr(limitMessage(error) ?? 'That did not save. Try again.'); return; }
    setLikeErr(''); setLiked(true); if (data) setMatch(data as string);
  }
  async function pass() { await supabase.rpc('pass_member', { target: id }); router.back(); }

  // Back and options float over the first photo (frosted); after it scrolls away a slim header with the name appears.
  const light = !card || !scrolled;
  const first = card?.shared?.[0];
  const firstTag = first ? overlapTag(first.my_day as never, first.their_day as never) : null;
  const top = (
    <View style={[s.top, { paddingTop: insets.top + 6 }, scrolled && s.topSolid]} pointerEvents="box-none">
      <Press onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" style={[s.circle, light && card ? s.glass : null]}>
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={light && card ? '#fff' : C.ink} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round"><Path d="M15 5l-7 7 7 7" /></Svg></Press>
      {card && scrolled ? <View style={s.slim}><Text style={s.slimName} numberOfLines={1}>{card.first_name}</Text>
        {firstTag?.on ? <Text style={s.slimTag} numberOfLines={1}>Both off · {fmtDate(first!.date)}</Text> : null}</View> : <View style={{ flex: 1 }} />}
      {card ? <Press onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel={`Options for ${card.first_name}`} style={[s.circle, light ? s.glass : null]}>
        <Svg width={20} height={20} viewBox="0 0 24 24" fill={light ? '#fff' : C.ink}><Circle cx={5} cy={12} r={2} /><Circle cx={12} cy={12} r={2} /><Circle cx={19} cy={12} r={2} /></Svg></Press> : <View />}
    </View>
  );
  if (card === undefined) return <View style={s.page}><View style={{ paddingTop: insets.top + 60, paddingHorizontal: 16 }}><Skeleton kind="card" /></View>{top}</View>;
  if (card === null) return <View style={s.page}><View style={s.empty}><Text style={s.emptyB}>Profile not available</Text><Text style={s.meta}>This person isn’t visible to you right now.</Text></View>{top}</View>;
  return (
    <View style={s.page}>
      {/* The end of the profile (the safety notice and Report or block) always clears the floating bar, whatever its
          height (an error line makes it taller) (audit D7, 23 Dec). */}
      <ScrollView contentContainerStyle={{ paddingBottom: barH + Math.max(insets.bottom, 12) + 8 + 56 }} scrollEventThrottle={32}
        onScroll={(e) => { const sc = e.nativeEvent.contentOffset.y > heroHeight(width, height) - insets.top - 60; if (sc !== scrolled) setScrolled(sc); }}>
        <ProfileView card={card} incoming={incoming ? { note: incoming.note, day: noteDayLine(incoming) } : null}
          onReply={!card.match_id && !liked && card.bio ? () => setNoteOpen(true) : undefined} />
        <View style={s.safety}>
          <Text style={s.disclosure}>{NO_BACKGROUND_CHECKS}</Text>
          <Press onPress={() => setMenu(true)} accessibilityRole="button" style={s.linkBtn}><Text style={s.link}>Report or block {card.first_name}</Text></Press>
        </View>
      </ScrollView>
      {top}
      <View onLayout={(e) => setBarH(e.nativeEvent.layout.height)} style={[s.bar, { bottom: Math.max(insets.bottom, 12) + 8 }]}>
        {likeErr ? <Text style={s.warn} accessibilityRole="alert">{likeErr}</Text> : null}
        {card.match_id ? (
          <Press onPress={() => router.push({ pathname: '/chat/[id]', params: { id: card.match_id!, name: card.first_name } })} accessibilityRole="button" style={s.btn}>
            <Text style={s.btnT}>Message {card.first_name}</Text></Press>
        ) : liked ? <Text style={[s.meta, { textAlign: 'center' }]}>{sentNote ? `You sent ${card.first_name} a note. If they like you back, it starts your chat.` : `You liked ${card.first_name}. If they like you back, you’ll match.`}</Text>
        : <View style={s.actions}>
            <Press onPress={pass} accessibilityRole="button" accessibilityLabel={`Pass on ${card.first_name}`} style={s.passBtn}><Text style={s.passT}>Pass</Text></Press>
            <Press onPress={() => { play('like'); like(); }} accessibilityRole="button" accessibilityLabel={`Like ${card.first_name}`} style={s.likeBtn}><IconHeart size={18} /><Text style={s.likeT}>Like {card.first_name}</Text></Press>
          </View>}
      </View>
      {card.bio ? <NoteSheet open={noteOpen} onClose={() => setNoteOpen(false)} targetId={card.id} name={card.first_name} bio={card.bio}
        shared={(card.shared ?? []).map((d) => ({ date: d.date, city: d.city }))}
        onSent={(m) => { play('like'); setNoteOpen(false); setLiked(true); setSentNote(true); setLikeErr(''); if (m) setMatch(m); }} /> : null}
      <ActionMenu open={menu} onClose={() => setMenu(false)} name={card.first_name} otherId={card.id} matchId={card.match_id ?? undefined} />
      {match && <MatchScreen name={card.first_name} note={sentNote ? 'sent' : incoming ? 'received' : null} city={card.shared?.[0]?.city} date={card.shared?.[0]?.date} myDay={card.shared?.[0]?.my_day} theirDay={card.shared?.[0]?.their_day} photoPath={card.photo_paths?.[0]}
        onPlan={() => { const m = match; setMatch(null); router.replace({ pathname: '/chat/[id]', params: { id: m, name: card.first_name } }); }} onClose={() => setMatch(null)} />}
    </View>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.page },
  top: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
  topSolid: { backgroundColor: 'rgba(247,245,241,.97)', borderBottomWidth: 1, borderBottomColor: '#e7e4dc' },
  circle: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  glass: { backgroundColor: 'rgba(255,255,255,.2)', borderWidth: 1, borderColor: 'rgba(255,255,255,.3)' },
  slim: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  slimName: { fontFamily: F.display, fontSize: 20, color: C.ink },
  slimTag: { fontSize: 13, fontWeight: '700', color: C.blue, flexShrink: 1 },
  safety: { paddingHorizontal: 24, paddingTop: 24, gap: 4 },
  disclosure: { fontSize: 12, color: C.mute, lineHeight: 17 },
  linkBtn: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  link: { fontSize: 14, fontWeight: '700', color: C.ink },
  bar: { position: 'absolute', left: 16, right: 16, padding: 8, borderRadius: 26, backgroundColor: 'rgba(255,255,255,.96)', gap: 8,
    shadowColor: '#111a33', shadowOpacity: 0.22, shadowRadius: 20, shadowOffset: { width: 0, height: 14 }, elevation: 10 },
  actions: { flexDirection: 'row', gap: 8 },
  passBtn: { flex: 1, height: 54, borderRadius: 19, borderWidth: 1.5, borderColor: '#dcdfe9', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  passT: { fontSize: 16, fontWeight: '700', color: C.ink },
  likeBtn: { flex: 2, height: 54, borderRadius: 19, backgroundColor: C.blue, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  likeT: { fontSize: 16, fontWeight: '800', color: '#fff' },
  btn: { height: 54, borderRadius: 19, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' },
  btnT: { color: '#fff', fontSize: 17, fontWeight: '700' },
  warn: { color: C.warn, backgroundColor: C.warnBg, padding: 12, borderRadius: 12 },
  meta: { color: C.mute, fontSize: 14, padding: 10 },
  empty: { alignItems: 'center', padding: 40, paddingTop: 140, gap: 6 }, emptyB: { fontSize: 18, fontWeight: '800', color: C.ink },
});
