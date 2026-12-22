// Me → Blocked people: the native twin of components/BlockedList.tsx (my_blocks, unblock_member, same wording).
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import SubScreen, { sub } from '../../components/SubScreen';
import ActionButton from '../../components/ActionButton';
import Press from '../../components/Press';
import Skeleton from '../../components/Skeleton';
import { supabase } from '../../lib/supabase';
import { fmtDate, localDateOf } from '../../../../lib/format';
import { C } from '../../lib/motionTokens';

type B = { blocked_id: string; first_name: string; blocked_at: string };
export default function Blocked() {
  const [rows, setRows] = useState<B[] | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => supabase.rpc('my_blocks').then(({ data }) => setRows((data ?? []) as B[])), []);
  useEffect(() => { load(); }, [load]);
  async function unblock(id: string) {
    setErr('');
    const { error } = await supabase.rpc('unblock_member', { target: id });
    if (error) { setErr('That did not go through. Try again.'); return false; }
    setConfirm(null); load(); return true;
  }
  return (
    <SubScreen title="Blocked people">
      {err ? <Text style={sub.warn} accessibilityRole="alert">{err}</Text> : null}
      {rows === null ? <Skeleton kind="rows" /> : rows.length === 0 ? <Text style={sub.meta}>You haven’t blocked anyone.</Text> : rows.map((r) => (
        <View key={r.blocked_id} style={s.item}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}><Text style={s.name}>{r.first_name}</Text><Text style={sub.meta}>Blocked {fmtDate(localDateOf(r.blocked_at))}</Text></View>
            {confirm !== r.blocked_id && <Press onPress={() => setConfirm(r.blocked_id)} accessibilityRole="button" style={s.ghost}><Text style={s.ghostT}>Unblock</Text></Press>}
          </View>
          {confirm === r.blocked_id && <View style={{ marginTop: 10, gap: 8 }}>
            <Text style={sub.meta}>{r.first_name} will be able to see you again in Discover and Crossroads. Your old match and chat won’t come back.</Text>
            <ActionButton label={`Unblock ${r.first_name}`} onAction={() => unblock(r.blocked_id)} />
            <Press onPress={() => setConfirm(null)} accessibilityRole="button" style={[s.ghost, { alignSelf: 'stretch', alignItems: 'center' }]}><Text style={s.ghostT}>Cancel</Text></Press>
          </View>}
        </View>))}
    </SubScreen>);
}
const s = StyleSheet.create({
  item: { backgroundColor: '#fff', borderRadius: 16, padding: 14, marginBottom: 10 },
  name: { fontWeight: '800', fontSize: 16, color: C.ink },
  ghost: { height: 40, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1.5, borderColor: C.line, justifyContent: 'center' },
  ghostT: { color: C.ink, fontWeight: '700' },
});
