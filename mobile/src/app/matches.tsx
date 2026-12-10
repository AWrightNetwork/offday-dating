// Matches: the same `my_matches` database function as the website. Chat screen is next.
import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { Link, useFocusEffect } from 'expo-router';
import { supabase } from '../lib/supabase';
import Skeleton from '../components/Skeleton';

type Match = { match_id: string; first_name: string; last_body: string | null; unread: boolean; next_shared: string | null };

export default function Matches() {
  const [rows, setRows] = useState<Match[] | null>(null);
  useFocusEffect(useCallback(() => {
    supabase.rpc('my_matches').then(({ data }) => setRows((data ?? []) as Match[]));
  }, []));
  return (
    <FlatList
      data={rows ?? []}
      keyExtractor={(m) => m.match_id}
      ListEmptyComponent={rows ? <Text style={s.empty}>No matches yet. Like someone you’ll cross paths with.</Text> : <Skeleton kind="rows" />}
      renderItem={({ item }) => (
        <Link href={{ pathname: '/chat/[id]', params: { id: item.match_id } }} style={s.row}>
          <View>
            <Text style={[s.name, item.unread && s.unread]}>{item.first_name}</Text>
            <Text style={s.last} numberOfLines={1}>{item.last_body ?? 'Say hello and plan the off day'}</Text>
          </View>
        </Link>
      )}
    />
  );
}

const s = StyleSheet.create({
  row: { paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#eaecf0' },
  name: { fontSize: 17, fontWeight: '600' },
  unread: { color: '#1f35b8' },
  last: { color: '#667085', marginTop: 2 },
  empty: { padding: 24, color: '#667085' },
});
