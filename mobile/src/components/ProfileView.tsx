// Native twin of components/ProfileView.tsx (stage 4, approved 19 Dec): an immersive, photo-led profile. The first
// photo fills the top of the screen with the name on it; then where you cross paths, their perfect off day set large,
// further photos edge to edge, and work. Lifestyle details and prompts are a later, separately approved stage.
import { offDayQuoteSize } from '../../../lib/offDay';
import { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import CachedPhoto from './Photo';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path, Rect } from 'react-native-svg';
import { overlapTag, roleLine } from '../../../lib/overlap';
import { dayParts, fmtDate, type Card } from '../../../lib/format';
import Press from './Press';
import { usePhotoUrls } from '../lib/photos';
import { usePhotoFailed } from '../lib/usePhotoFailed';
import { C, F } from '../lib/motionTokens';

const TONES = ['#46557c', '#6b5a4e', '#4f6458', '#5a6488', '#7a5a6e'];
const LIGHT = ['#d6d2c9', '#cfd3de', '#d9d4cc'];

/** Height of the first photo: tall, but never more than the screen less room for the bottom bar. */
export function heroHeight(width: number, height: number): number { return Math.round(Math.min(height * 0.78, width * 1.7)); }

// Prototype (1 Jan 2027): `incoming` shows a note this person sent you, above their answer; `onReply` adds
// "Reply to this" under their perfect off day (like with a note). Both optional; nothing changes without them.
export default function ProfileView({ card, preview = false, incoming, onReply }: { card: Card; preview?: boolean; incoming?: { note: string; day: string | null } | null; onReply?: () => void }) {
  const { width, height } = useWindowDimensions();
  const urls = usePhotoUrls(card.photo_paths ?? []);
  const { shown, fail } = usePhotoFailed();
  // A photo that fails to load drops out: the next one moves up, or the letter shows (as with no photos).
  const photos = (card.photo_paths ?? []).map((p) => urls[p]).filter(shown);
  const tone = TONES[card.first_name.length % TONES.length];
  const [allDates, setAllDates] = useState(false);
  const role = roleLine(card.role_title, card.role_category);
  const shared = card.shared ?? [];
  const dates = allDates ? shared : shared.slice(0, 3);
  const first = shared[0];
  const firstTag = first ? overlapTag(first.my_day as never, first.their_day as never) : null;
  const hero = heroHeight(width, height);
  const name = card.first_name;
  return (
    <View>
      <View style={[s.hero, { height: hero, backgroundColor: tone }]}>
        {photos[0] ? <CachedPhoto uri={photos[0]} style={StyleSheet.absoluteFill} accessibilityLabel={`Photo 1 of ${name}`} perfLabel="profile hero" onError={() => fail(photos[0])} />
          : <Text style={s.ini}>{name.charAt(0)}</Text>}
        <LinearGradient pointerEvents="none" colors={['rgba(8,12,26,0.55)', 'rgba(8,12,26,0)']} style={[s.fade, { top: 0, height: 150 }]} />
        <LinearGradient pointerEvents="none" colors={['rgba(8,12,26,0)', 'rgba(8,12,26,0.85)']} locations={[0, 0.7]} style={[s.fade, { bottom: 0, height: 300 }]} />
        <View style={s.heroText}>
          <View style={s.chipRow}>
            {firstTag?.on ? <Text style={s.chipBlue}>Both off · {fmtDate(first!.date)}</Text> : null}
            {card.verified ? <Text style={s.chipGreen}>Work checked</Text> : null}
          </View>
          <Text style={s.name} accessibilityRole="header">{name} <Text style={s.age}>{card.age}</Text></Text>
          {(role || card.home_city) ? <Text style={s.role}>{[role, card.home_city ? `based in ${card.home_city}` : ''].filter(Boolean).join(' · ')}</Text> : null}
        </View>
      </View>

      {shared.length > 0 ? (
        <View style={s.card} accessibilityLabel="Where you cross paths">
          <View style={s.cardHead}>
            <Text style={s.k}>{shared.length === 1 ? 'WHERE YOU CROSS PATHS' : `YOU CROSS PATHS ${shared.length} TIMES`}</Text>
          </View>
          {dates.map((x, n) => {
            const tag = overlapTag(x.my_day as never, x.their_day as never);
            const p = dayParts(x.date);
            return (
              <Press key={x.date} onPress={() => router.push({ pathname: '/day/[date]', params: { date: x.date } })} accessibilityRole="button"
                accessibilityLabel={`${x.city}, ${fmtDate(x.date)}, ${tag.text}. Open the day`} style={[s.stop, n > 0 && s.stopLine]}>
                <View style={s.when}><Text style={s.dow}>{p.dow}</Text><Text style={s.dnum}>{p.day}</Text></View>
                <View style={{ flex: 1 }}><Text style={s.city}>{x.city}</Text><Text style={[s.tag, tag.on && s.tagOn]}>{tag.text}</Text></View>
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#8a8d9c" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"><Path d="M9 6l6 6-6 6" /></Svg>
              </Press>
            );
          })}
          {shared.length > 3 && !allDates && <Press onPress={() => setAllDates(true)} accessibilityRole="button" style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
            <Text style={s.more}>+{shared.length - 3} more</Text></Press>}
          <View style={s.lock}>
            <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={C.mute} strokeWidth={2.2} strokeLinecap="round"><Rect x={5} y={11} width={14} height={10} rx={2} /><Path d="M8 11V8a4 4 0 018 0v3" /></Svg>
            <Text style={s.lockT}>Only the days you share are shown, to both of you.</Text>
          </View>
        </View>
      ) : preview ? (
        <View style={s.previewNote}><Text style={s.k}>WHERE YOU CROSS PATHS</Text>
          <Text style={s.small}>Each member sees only the days you’re both in the same city. Your full schedule is never shown.</Text></View>
      ) : <Text style={s.noroute}>Not on your route yet</Text>}

      {card.bio ? (
        <View style={s.bio}>
          {incoming ? <View style={s.incoming} accessible accessibilityLabel={`${name} replied to your perfect off day: ${incoming.note}`}>
            <Text style={s.incomingK}>{name.toUpperCase()} REPLIED TO YOUR PERFECT OFF DAY</Text>
            <Text style={s.incomingT}>{incoming.note}</Text>
            {incoming.day ? <Text style={s.incomingDay}>{incoming.day}</Text> : null}
          </View> : null}
          <Text style={s.k}>{name.toUpperCase()}’S PERFECT OFF DAY</Text>
          <Text style={[s.quote, { fontSize: offDayQuoteSize(card.bio)[0], lineHeight: offDayQuoteSize(card.bio)[1] }]}>“{card.bio}”</Text>
          {onReply ? <Press onPress={onReply} accessibilityRole="button" accessibilityLabel={`Reply to ${name}'s perfect off day`} style={s.reply} testID="reply-off-day">
            <Text style={s.replyT}>Reply to this</Text></Press> : null}
        </View>
      ) : <View style={{ height: 24 }} />}

      {photos.slice(1).map((uri, k) => (
        <View key={k} style={[s.photo, { backgroundColor: LIGHT[k % LIGHT.length] }]}>
          <CachedPhoto uri={uri} style={StyleSheet.absoluteFill} accessibilityLabel={`Photo ${k + 2} of ${name}`} onError={() => fail(uri)} />
        </View>
      ))}

      {role ? (
        <View style={[s.card, { marginTop: 24 }]}>
          <Text style={s.k}>WORK</Text>
          <View style={s.workRow}>
            {card.verified ? <View style={s.check}><Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={C.good} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"><Path d="M5 12l5 5 9-10" /></Svg></View> : null}
            <View style={{ flex: 1 }}>
              <Text style={s.workT}>{role}</Text>
              {card.verified ? <Text style={s.small}>Work checked by the Off Day team</Text> : null}
            </View>
          </View>
          <Text style={s.small}>Tour and company names stay private unless {name} shares them.</Text>
        </View>
      ) : null}
    </View>
  );
}
const s = StyleSheet.create({
  incoming: { backgroundColor: C.blue, borderRadius: 18, padding: 16, gap: 6, marginBottom: 18 },
  incomingK: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, color: 'rgba(255,255,255,.8)' },
  incomingT: { fontSize: 19, lineHeight: 26, color: '#fff', fontWeight: '600' },
  incomingDay: { fontSize: 14, fontWeight: '700', color: '#fff', opacity: 0.9 },
  reply: { alignSelf: 'flex-start', marginTop: 14, height: 44, borderRadius: 999, paddingHorizontal: 18, backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#dcdfe9', justifyContent: 'center' },
  replyT: { fontSize: 15, fontWeight: '800', color: C.blueInk },
  hero: { width: '100%', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  ini: { fontSize: 120, fontWeight: '800', color: 'rgba(255,255,255,.55)' },
  fade: { position: 'absolute', left: 0, right: 0 },
  heroText: { position: 'absolute', left: 24, right: 24, bottom: 26, gap: 6 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  chipBlue: { backgroundColor: '#fff', color: C.blueInk, fontSize: 12, fontWeight: '800', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6, overflow: 'hidden' },
  chipGreen: { backgroundColor: C.goodBg, color: C.good, fontSize: 12, fontWeight: '700', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6, overflow: 'hidden' },
  name: { fontFamily: F.display, fontSize: 46, letterSpacing: -0.8, color: '#fff', lineHeight: 52 },
  age: { fontFamily: undefined, fontSize: 24, fontWeight: '600', color: 'rgba(255,255,255,.78)' },
  role: { fontSize: 17, fontWeight: '600', color: 'rgba(255,255,255,.92)' },
  card: { marginHorizontal: 16, marginTop: 24, backgroundColor: '#fff', borderRadius: 22, padding: 18, gap: 4 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  k: { fontSize: 11, fontWeight: '800', letterSpacing: 1.4, color: C.mute },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, minHeight: 44 },
  stopLine: { borderTopWidth: 1, borderTopColor: '#eeece6' },
  when: { width: 46, alignItems: 'center' },
  dow: { fontSize: 11, fontWeight: '800', letterSpacing: 1.1, color: C.mute },
  dnum: { fontSize: 26, fontWeight: '800', color: C.ink, lineHeight: 30 },
  city: { fontFamily: F.display, fontSize: 22, color: C.ink },
  tag: { fontSize: 14, fontWeight: '700', color: C.mute },
  tagOn: { color: C.blue },
  more: { color: C.blueInk, fontWeight: '800', fontSize: 14, paddingVertical: 8 },
  lock: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  lockT: { fontSize: 12, color: C.mute, flex: 1 },
  previewNote: { marginHorizontal: 16, marginTop: 24, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#c9cee0', borderRadius: 20, padding: 16, gap: 6 },
  noroute: { marginTop: 20, marginHorizontal: 24, color: C.mute, fontWeight: '700', fontSize: 14 },
  bio: { paddingHorizontal: 24, paddingTop: 36, paddingBottom: 32, gap: 12 },
  quote: { fontFamily: F.displayItalic, fontSize: 27, lineHeight: 35, letterSpacing: -0.3, color: '#14151a' },
  photo: { width: '100%', aspectRatio: 4 / 5, overflow: 'hidden' },
  workRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 8 },
  check: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.goodBg, alignItems: 'center', justifyContent: 'center' },
  workT: { fontSize: 17, fontWeight: '700', color: C.ink },
  small: { fontSize: 14, color: C.mute, lineHeight: 20 },
});
