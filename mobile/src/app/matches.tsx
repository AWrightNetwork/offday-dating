// Matches: the same `my_matches` database function as the website. Chat screen is next.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, FlatList, StyleSheet, Text, View } from 'react-native';
import { C } from '../lib/motionTokens';
import { useReducedMotion } from '../lib/motion';
import { Link, useFocusEffect } from 'expo-router';
import { supabase } from '../lib/supabase';
import Skeleton from '../components/Skeleton';

type Match = { match_id: string; first_name: string; last_body: string | null; unread: boolean; next_shared: string | null };

export default function Matches() {
  const [rows, setRows] = useState<Match[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useFocusEffect(useCallback(() => {
    supabase.rpc('my_matches').then(({ data, error: e }) => {
      if (e) { setError('Could not load your matches. Try again shortly.'); setRows((r) => r ?? []); return; }
      setError(null); setRows((data ?? []) as Match[]);
    });
  }, []));
  return (
    <FlatList
      contentInsetAdjustmentBehavior="automatic"
      data={rows ?? []}
      keyExtractor={(m) => m.match_id}
      ListHeaderComponent={error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : undefined}
      ListEmptyComponent={rows ? (error ? undefined : <Text style={s.empty}>No matches yet. Like someone you’ll cross paths with.</Text>) : <Skeleton kind="rows" />}
      renderItem={({ item }) => (
        <Link href={{ pathname: '/chat/[id]', params: { id: item.match_id, name: item.first_name } }} style={s.row}
          accessibilityLabel={`${item.first_name}${item.unread ? ', unread' : ''}`}>
          <View style={s.inner}>
            <View style={{ flex: 1 }}>
            <Text style={[s.name, item.unread && s.unread]}>{item.first_name}</Text>
            <Text style={s.last} numberOfLines={1}>{item.last_body ?? 'Say hello and plan the off day'}</Text>
            </View>
            {item.unread && <UnreadDot />}
          </View>
        </Link>
      )}
    />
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
  row: { paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.line, minHeight: 64 },
  inner: { flexDirection: 'row', alignItems: 'center', gap: 12, width: '100%' },
  name: { fontSize: 17, fontWeight: '600', color: C.ink },
  unread: { color: C.blueInk },
  last: { color: C.mute, marginTop: 2 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.blue },
  empty: { padding: 24, color: C.mute },
  error: { color: C.warn, backgroundColor: C.warnBg, padding: 12, margin: 16, borderRadius: 12 },
});
