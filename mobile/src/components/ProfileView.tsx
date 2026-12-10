// Native twin of components/ProfileView.tsx: a full, scrolling profile where photos alternate with what people say
// about themselves, and where you cross paths sits right after the first photo.
import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { overlapTag, daysUntil, inDays, roleLine } from '../../../lib/overlap';
import { fmtDate, type Card } from '../../../lib/format';
import Press from './Press';
import { usePhotoUrls } from '../lib/photos';
import { C } from '../lib/motionTokens';

const TONES = ['#9fb0f5', '#f2b9a0', '#9fd1bb', '#e3d4f7', '#f5d98f'];

export default function ProfileView({ card }: { card: Card }) {
  const urls = usePhotoUrls(card.photo_paths ?? []);
  const photos = (card.photo_paths ?? []).map((p) => urls[p]).filter(Boolean) as string[];
  const tone = TONES[card.first_name.length % TONES.length];
  const [allDates, setAllDates] = useState(false);
  const role = roleLine(card.role_title, card.role_category);
  const shared = card.shared ?? [];
  const dates = allDates ? shared : shared.slice(0, 3);
  const Photo = ({ i, tall }: { i: number; tall?: boolean }) => (
    <View style={[s.photo, { backgroundColor: tone, aspectRatio: tall ? 4 / 5.2 : 4 / 5 }, !tall && { marginTop: 16 }]}>
      {photos[i] ? <Image source={{ uri: photos[i] }} style={StyleSheet.absoluteFill} accessibilityLabel={`Photo ${i + 1} of ${card.first_name}`} />
        : <Text style={s.ini}>{card.first_name.charAt(0)}</Text>}
      {i === 0 && card.verified && <Text style={s.badge}>Work checked</Text>}
    </View>
  );
  return (
    <View>
      <Photo i={0} tall />
      <Text style={s.name} accessibilityRole="header">{card.first_name}, {card.age}</Text>
      {shared.length > 0 ? (
        <View style={s.cross} accessibilityLabel="Where you cross paths">
          <Text style={s.k}>{shared.length === 1 ? 'WHERE YOU CROSS PATHS' : `YOU CROSS PATHS ${shared.length} TIMES`}</Text>
          {dates.map((x) => {
            const tag = overlapTag(x.my_day as never, x.their_day as never);
            return (
              <View key={x.date} style={s.stop}>
                <View style={{ flex: 1 }}><Text style={s.city}>{x.city}</Text><Text style={s.small}>{fmtDate(x.date)} · {inDays(daysUntil(x.date))}</Text></View>
                <Text style={[s.tag, tag.on && s.tagOn]}>{tag.text}</Text>
              </View>
            );
          })}
          {shared.length > 3 && !allDates && <Press onPress={() => setAllDates(true)} accessibilityRole="button" style={{ alignSelf: 'flex-start' }}>
            <Text style={s.more}>+{shared.length - 3} more</Text></Press>}
        </View>
      ) : <Text style={s.noroute}>Not on your route yet</Text>}
      <View style={s.chips}>
        {role ? <Text style={s.chip}>{role}</Text> : null}
        {card.home_city ? <Text style={s.chip}>{card.home_city}</Text> : null}
      </View>
      {card.bio ? <View style={s.prompt}><Text style={s.promptK}>My perfect off day</Text><Text style={s.promptP}>{card.bio}</Text></View> : null}
      {photos.slice(1).map((_, k) => <Photo key={k} i={k + 1} />)}
    </View>
  );
}
const s = StyleSheet.create({
  photo: { borderRadius: 26, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', width: '100%' },
  ini: { fontSize: 110, fontWeight: '800', color: 'rgba(255,255,255,.85)' },
  badge: { position: 'absolute', top: 14, left: 14, backgroundColor: C.goodBg, color: C.good, fontSize: 12, fontWeight: '800', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, overflow: 'hidden' },
  name: { fontSize: 32, fontWeight: '800', letterSpacing: -0.6, color: C.ink, marginTop: 16, marginBottom: 8 },
  cross: { marginTop: 12, marginBottom: 14, borderRadius: 22, backgroundColor: C.tint, padding: 16, gap: 10 },
  k: { fontSize: 12, fontWeight: '800', color: C.blueInk, letterSpacing: 0.7 },
  stop: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, gap: 8 },
  city: { fontWeight: '700', fontSize: 15, color: C.ink }, small: { color: C.mute, fontSize: 13 },
  tag: { borderWidth: 1.5, borderColor: C.blue, color: C.blueInk, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, fontSize: 12, fontWeight: '800', overflow: 'hidden' },
  tagOn: { backgroundColor: C.blue, color: '#fff' },
  more: { color: C.blueInk, fontWeight: '800', fontSize: 14, paddingVertical: 2, paddingHorizontal: 4 },
  noroute: { marginTop: 6, marginBottom: 12, color: C.mute, fontWeight: '700', fontSize: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: '#eceef4', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, fontSize: 13, fontWeight: '700', color: C.ink, overflow: 'hidden' },
  prompt: { marginTop: 18, borderRadius: 22, borderWidth: 1.5, borderColor: C.line, padding: 16, backgroundColor: '#fff' },
  promptK: { fontSize: 13, fontWeight: '700', color: C.mute },
  promptP: { fontSize: 20, fontWeight: '700', lineHeight: 27, marginTop: 6, color: C.ink },
});
