// Crossroads home: the same `crossroads` database function and the same city-run grouping (../../../lib/cityRuns.ts)
// the website uses, so both show identical results.
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Link, Redirect, useFocusEffect } from 'expo-router';
import { useSession } from '../lib/session';
import { supabase } from '../lib/supabase';
import { cityRuns, runDates, type CityRun, type RunStop } from '../../../lib/cityRuns';

export default function Crossroads() {
  const { session, loading } = useSession();
  const [runs, setRuns] = useState<CityRun[] | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!session) return;
    const me = await supabase.from('profiles').select('status').eq('id', session.user.id).maybeSingle();
    setStatus(me.data?.status ?? 'none');
    const { data } = await supabase.rpc('crossroads');
    setRuns(cityRuns((data ?? []) as RunStop[]));
  }, [session]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading) return <ActivityIndicator style={{ marginTop: 48 }} />;
  if (!session) return <Redirect href="/sign-in" />;
  if (status === 'none') return <Note title="Finish setting up" body="Create your profile at app.offdaydating.com for now. Profile setup in the app is next." />;
  if (status === 'pending') return <Note title="You’re on the list" body="We review every profile. Add every city and date you’ll be in so you’re ready the moment you’re approved." />;

  return (
    <FlatList
      data={runs ?? []}
      keyExtractor={(r) => r.key}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      ListHeaderComponent={<View style={s.head}><Link href="/discover" style={s.link}>Discover</Link><Link href="/matches" style={s.link}>Matches</Link>
        <Pressable onPress={() => supabase.auth.signOut()}><Text style={s.link}>Sign out</Text></Pressable></View>}
      ListEmptyComponent={runs ? <Note title="No crossroads yet" body="Add your upcoming cities and dates to see who’ll be there on the same days." /> : <ActivityIndicator style={{ marginTop: 48 }} />}
      renderItem={({ item }) => (
        <View style={s.card}>
          <Text style={s.city}>{item.city_name}{item.is_home ? ' · home' : ''}</Text>
          <Text style={s.dates}>{runDates(item)}</Text>
          <Text style={s.people}>{item.people.length === 0 ? 'Nobody else yet' : item.people.map((p) => p.first_name).join(', ')}</Text>
        </View>
      )}
    />
  );
}

function Note({ title, body }: { title: string; body: string }) {
  return <View style={s.note}><Text style={s.city}>{title}</Text><Text style={s.dates}>{body}</Text></View>;
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', padding: 16 },
  link: { color: '#1F2A44', fontWeight: '600', fontSize: 16 },
  card: { marginHorizontal: 16, marginBottom: 12, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#e4e7ec', gap: 4 },
  city: { fontSize: 19, fontWeight: '700' },
  dates: { fontSize: 15, color: '#475467' },
  people: { fontSize: 15 },
  note: { padding: 24, gap: 8 },
});
