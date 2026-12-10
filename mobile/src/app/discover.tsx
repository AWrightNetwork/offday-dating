// Discover: the website's own `discover_feed`, `like_member` and `pass_member` functions, and the same overlap
// wording (../../../lib/overlap.ts), so who you see, and why, is identical on web and in the app.
// Photos come from the private bucket as short-lived signed links, only where the database allows it.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import Press from '../components/Press';
import { router, useFocusEffect } from 'expo-router';
import { supabase } from '../lib/supabase';
import { cardOverlap, roleLine, type SharedDay } from '../../../lib/overlap';

type Card = {
  id: string; first_name: string; age: number; role_title: string | null; role_category: string | null;
  home_city: string | null; bio: string | null; verified: boolean; photo_paths: string[] | null; shared: SharedDay[] | null;
};

export default function Discover() {
  const [cards, setCards] = useState<Card[] | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.rpc('discover_feed', { max_results: 20 });
    setCards((data ?? []) as Card[]);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const top = cards?.[0];
  useEffect(() => {
    setPhoto(null);
    const path = top?.photo_paths?.[0];
    if (!path) return;
    supabase.storage.from('photos').createSignedUrl(path, 3600).then(({ data }) => setPhoto(data?.signedUrl ?? null));
  }, [top?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function act(kind: 'like' | 'pass') {
    if (!top) return;
    setBusy(true); setNote(null);
    const { data, error } = kind === 'like'
      ? await supabase.rpc('like_member', { target: top.id })
      : await supabase.rpc('pass_member', { target: top.id });
    setBusy(false);
    if (error) { setNote('That didn’t go through. Try again in a moment.'); return; }
    setCards((c) => (c ?? []).slice(1));
    if (kind === 'like' && data) setNote(`It’s a match with ${top.first_name}. Plan the off day.`);
  }

  if (!cards) return <ActivityIndicator style={{ marginTop: 48 }} />;
  if (!top) return (
    <View style={s.empty}><Text style={s.name}>You’re all caught up</Text>
      <Text style={s.meta}>Add more cities and dates to cross paths with more people.</Text></View>
  );
  const overlap = cardOverlap(top.shared ?? []);
  return (
    <View style={s.wrap}>
      <View style={s.card}>
        {photo ? <Image source={{ uri: photo }} style={s.photo} accessibilityIgnoresInvertColors /> : <View style={[s.photo, s.noPhoto]} />}
        <View style={s.body}>
          <Text style={s.name}>{top.first_name}, {top.age}{top.verified ? ' · Verified' : ''}</Text>
          <Text style={s.meta}>{roleLine(top.role_title, top.role_category)}</Text>
          {overlap && <Text style={s.overlap}>{overlap.lead}{overlap.more > 0 ? ` +${overlap.more} more` : ''}</Text>}
          {top.bio ? <Text style={s.bio} numberOfLines={3}>{top.bio}</Text> : null}
        </View>
      </View>
      {note && <Press onPress={() => router.push('/matches')} accessibilityRole="link"><Text style={s.note}>{note}</Text></Press>}
      <View style={s.actions}>
        <Press style={[s.btn, s.pass]} busy={busy} disabled={busy} accessibilityRole="button" onPress={() => act('pass')} accessibilityLabel={`Pass on ${top.first_name}`}>
          <Text style={s.passText}>Pass</Text></Press>
        <Press style={[s.btn, s.like]} busy={busy} disabled={busy} accessibilityRole="button" onPress={() => act('like')} accessibilityLabel={`Like ${top.first_name}`}>
          <Text style={s.likeText}>Like</Text></Press>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, padding: 16, gap: 12 },
  card: { flex: 1, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: '#e4e7ec' },
  photo: { flex: 1, width: '100%' },
  noPhoto: { backgroundColor: '#eaecf0' },
  body: { padding: 16, gap: 4 },
  name: { fontSize: 22, fontWeight: '700' },
  meta: { fontSize: 15, color: '#475467' },
  overlap: { fontSize: 15, fontWeight: '600', color: '#1f35b8' },
  bio: { fontSize: 15, marginTop: 4 },
  note: { textAlign: 'center', color: '#1f35b8', fontWeight: '600' },
  actions: { flexDirection: 'row', gap: 12 },
  btn: { flex: 1, borderRadius: 12, padding: 16, alignItems: 'center' },
  pass: { borderWidth: 1, borderColor: '#c9ccd4' },
  like: { backgroundColor: '#2944e6' },
  passText: { fontSize: 17, fontWeight: '600' },
  likeText: { fontSize: 17, fontWeight: '600', color: '#fff' },
  empty: { padding: 24, gap: 8 },
});
