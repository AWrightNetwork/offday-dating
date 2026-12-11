// Native twin of components/PersonRow.tsx: one person on Crossroads or a day page. Tap for their profile (or the chat
// once matched); Like, or Message once matched, on the right.
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Press from './Press';
import Avatar from './Avatar';
import { IconChat, IconHeart } from './Icons';
import { play } from '../lib/feedback';
import { C } from '../lib/motionTokens';

type Person = { id: string; first_name: string; match_id: string | null; photo: string | null };
export default function PersonRow({ person: x, photoUrl, subtitle, extra, tag, liked, busy, onLike, first }: {
  person: Person; photoUrl?: string; subtitle: string; extra?: string; tag: { text: string; on: boolean }; liked: boolean; busy: boolean; onLike: () => void; first?: boolean;
}) {
  const open = () => (x.match_id ? router.push({ pathname: '/chat/[id]', params: { id: x.match_id, name: x.first_name } }) : router.push({ pathname: '/people/[id]', params: { id: x.id } }));
  return (
    <View style={[s.person, !first && s.line]}>
      <Press style={s.who} accessibilityRole="button" onPress={open} accessibilityLabel={`${x.first_name}${x.match_id ? ', matched' : ''}, ${tag.text}`}>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
          <Avatar name={x.first_name} url={photoUrl} size={46} style={x.match_id ? s.ring : undefined} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Text style={s.name}>{x.first_name}</Text>{x.match_id && <Text style={s.matched}>Matched</Text>}</View>
            <Text style={s.small} numberOfLines={1}>{subtitle}</Text>
            {extra ? <Text style={s.extra}>{extra}</Text> : null}
            <Text style={[s.tag, tag.on && s.tagOn]}>{tag.text}</Text>
          </View>
        </View>
      </Press>
      {x.match_id ? (
        <Press style={[s.act, s.soft]} accessibilityRole="button" accessibilityLabel={`Message ${x.first_name}`} onPress={open}><IconChat color={C.blue} /></Press>
      ) : liked ? (
        <View style={[s.act, s.soft]} accessibilityLabel={`You liked ${x.first_name}`}><IconHeart color={C.blue} /></View>
      ) : (
        <Press style={[s.act, s.like]} disabled={busy} accessibilityRole="button" accessibilityLabel={`Like ${x.first_name}`} onPress={() => { play('like'); onLike(); }}><IconHeart /></Press>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  person: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  line: { borderTopWidth: 1, borderTopColor: '#eceef4' },
  who: { flex: 1, paddingVertical: 10 },
  ring: { borderWidth: 2, borderColor: C.blue },
  name: { fontSize: 15, fontWeight: '700', color: C.ink },
  matched: { fontSize: 11, fontWeight: '800', color: C.good, backgroundColor: C.goodBg, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  small: { color: C.mute, fontSize: 13 },
  extra: { color: C.blueInk, fontSize: 12, fontWeight: '700', marginTop: 2 },
  tag: { alignSelf: 'flex-start', marginTop: 4, fontSize: 11, fontWeight: '700', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, backgroundColor: C.tint, color: C.blueInk, overflow: 'hidden' },
  tagOn: { backgroundColor: C.blue, color: '#fff' },
  act: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  like: { backgroundColor: C.blue }, soft: { backgroundColor: C.tint },
});
