// Matches: the same `my_matches` database function as the website. Chat screen is next.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, FlatList, StyleSheet, Text, View } from 'react-native';
import { C } from '../lib/motionTokens';
import { useReducedMotion } from '../lib/motion';
import { Link, useFocusEffect } from 'expo-router';
import { supabase } from '../lib/supabase';
import Skeleton from '../components/Skeleton';
import TabBar from '../components/TabBar';
import Avatar from '../components/Avatar';
import { usePhotoUrls } from '../lib/photos';
import { fmtDate } from '../../../lib/format';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Match = { match_id: string; first_name: string; last_body: string | null; unread: boolean; next_shared: string | null; photo_path: string | null };

export default function Matches() {
  const [rows, setRows] = useState<Match[] | null>(null);
  const insets = useSafeAreaInsets();
  const urls = usePhotoUrls((rows ?? []).map((r) => r.photo_path));
  const [error, setError] = useState<string | null>(null);
  useFocusEffect(useCallback(() => {
    supabase.rpc('my_matches').then(({ data, error: e }) => {
      if (e) { setError('Could not load your matches. Try again shortly.'); setRows((r) => r ?? []); return; }
      setError(null); setRows((data ?? []) as Match[]);
    });
  }, []));
  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
    <FlatList
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: 120 }}
        contentInsetAdjustmentBehavior="automatic"
        data={rows ?? []}
        keyExtractor={(m) => m.match_id}
        ListHeaderComponent={<><Text style={s.h1} accessibilityRole="header">Messages</Text>{error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}</>}
        ListEmptyComponent={rows ? (error ? undefined : <Text style={s.empty}>No matches yet. Like someone you’ll cross paths with.</Text>) : <Skeleton kind="rows" />}
        renderItem={({ item }) => (
          <Link href={{ pathname: '/chat/[id]', params: { id: item.match_id, name: item.first_name } }} style={s.row}
            accessibilityLabel={`${item.first_name}${item.unread ? ', unread' : ''}`}>
            <View style={s.inner}>
              <Avatar name={item.first_name} url={item.photo_path ? urls[item.photo_path] : undefined} size={52} />
              <View style={{ flex: 1 }}>
              <Text style={[s.name, item.unread && s.unread]}>{item.first_name}</Text>
              <Text style={s.last} numberOfLines={1}>{item.last_body ?? 'Say hello and plan the off day'}</Text>
              {item.next_shared && <Text style={s.same}>Same city · {fmtDate(item.next_shared)}</Text>}
              </View>
              {item.unread && <UnreadDot />}
            </View>
          </Link>
        )}
      />
      <TabBar />
    </View>
  );
}

// The unread dot pops in once when it appears (400 ms, slight overshoot, as on the web); still under reduced motion.
function UnreadDot() {
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => { if (!reduced) Animated.timing(v, { toValue: 1, duration: 400, easing: Easing.bezier(0.3, 1.6, 0.5, 1), useNativeDriver: true }).start(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <Animated.View style={[s.dot, { transform: [{ scale: v }] }]} accessibilityElementsHidden />;
}

const s = StyleSheet.create({
  h1: { fontSize: 30, fontWeight: '800', letterSpacing: -0.6, color: C.ink, paddingHorizontal: 16, marginBottom: 8 },
  row: { paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.line, minHeight: 64, backgroundColor: '#fff' },
  inner: { flexDirection: 'row', alignItems: 'center', gap: 12, width: '100%' },
  name: { fontSize: 17, fontWeight: '600', color: C.ink },
  unread: { color: C.blueInk },
  last: { color: C.mute, marginTop: 2 },
  same: { color: C.blueInk, fontWeight: '700', fontSize: 13, marginTop: 2 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.blue },
  empty: { padding: 24, color: C.mute },
  error: { color: C.warn, backgroundColor: C.warnBg, padding: 12, margin: 16, borderRadius: 12 },
});
