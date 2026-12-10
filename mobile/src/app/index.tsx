// Crossroads home: the same `crossroads` database function and the same city-run grouping (../../../lib/cityRuns.ts)
// the website uses, so both show identical results.
import React, { useCallback, useRef, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Link, Redirect, useFocusEffect } from 'expo-router';
import { useSession } from '../lib/session';
import Press from '../components/Press';
import RouteStrip from '../components/RouteStrip';
import Skeleton from '../components/Skeleton';
import { reducedMotion } from '../lib/motion';
import { supabase } from '../lib/supabase';
import { cityRuns, runDates, type CityRun, type RunStop } from '../../../lib/cityRuns';

export default function Crossroads() {
  const { session, loading } = useSession();
  const [runs, setRuns] = useState<CityRun[] | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [access, setAccess] = useState<boolean | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const list = useRef<FlatList<CityRun>>(null);

  const load = useCallback(async () => {
    if (!session) return;
    // Private testing: the database refuses everyone not on the access list. Ask first so the screen says why.
    const ok = await supabase.rpc('has_app_access');
    setAccess(ok.data === true);
    if (ok.data !== true) return;
    const me = await supabase.from('profiles').select('status').eq('id', session.user.id).maybeSingle();
    setStatus(me.data?.status ?? 'none');
    const { data } = await supabase.rpc('crossroads');
    setRuns(cityRuns((data ?? []) as RunStop[]));
  }, [session]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading) return <Skeleton kind="runs" />;
  if (!session) return <Redirect href="/sign-in" />;
  if (access === false) return <Note title="You’re on the waitlist" body="Off Day is in private testing. We’ll email you when your city opens." action={<Press onPress={() => supabase.auth.signOut()} accessibilityRole="button" style={s.tap}><Text style={s.link}>Sign out</Text></Press>} />;
  if (access === null) return <Skeleton kind="runs" />;
  if (status === 'none') return <Note title="Finish setting up" body="Create your profile at app.offdaydating.com for now. Profile setup in the app is next." />;
  if (status === 'pending') return <Note title="You’re on the list" body="We review every profile. Add every city and date you’ll be in so you’re ready the moment you’re approved." />;

  return (
    <FlatList
      contentInsetAdjustmentBehavior="automatic"
      ref={list}
      onScrollToIndexFailed={(i) => list.current?.scrollToOffset({ offset: i.averageItemLength * i.index, animated: !reducedMotion() })}
      data={runs ?? []}
      keyExtractor={(r) => r.key}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      ListHeaderComponent={<><View style={s.head}><Link href="/discover" asChild><Press accessibilityRole="link" style={s.tap}><Text style={s.link}>Discover</Text></Press></Link><Link href="/matches" asChild><Press accessibilityRole="link" style={s.tap}><Text style={s.link}>Matches</Text></Press></Link><Link href="/settings" asChild><Press accessibilityRole="link" style={s.tap}><Text style={s.link}>Settings</Text></Press></Link>
        <Press onPress={() => supabase.auth.signOut()} accessibilityRole="button" style={s.tap}><Text style={s.link}>Sign out</Text></Press></View>
        {runs && runs.length > 0 && <RouteStrip runs={runs} onJump={(_k, i) => list.current?.scrollToIndex({ index: i, animated: !reducedMotion(), viewOffset: 8 })} />}</>}
      ListEmptyComponent={runs ? <Note title="No crossroads yet" body="Add your upcoming cities and dates to see who’ll be there on the same days." /> : <Skeleton kind="runs" />}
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

function Note({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return <View style={s.note}><Text style={s.city}>{title}</Text><Text style={s.dates}>{body}</Text>{action}</View>;
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 },
  tap: { justifyContent: 'center' },
  link: { color: '#1f35b8', fontWeight: '600', fontSize: 16 },
  card: { marginHorizontal: 16, marginBottom: 12, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#e6e8f0', gap: 4, backgroundColor: '#ffffff' },
  city: { fontSize: 19, fontWeight: '700' },
  dates: { fontSize: 15, color: '#5f6170' },
  people: { fontSize: 15 },
  note: { padding: 24, gap: 8 },
});
