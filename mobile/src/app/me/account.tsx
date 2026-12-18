// Me → Account: sign out, and delete the account for good (type DELETE), the native twin of
// components/AccountActions.tsx. The app calls the website's own delete endpoint with the member's access token;
// it removes photo files, then the user, and every row cascades with it.
import { useState } from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';
import { router } from 'expo-router';
import SubScreen, { sub } from '../../components/SubScreen';
import ActionButton from '../../components/ActionButton';
import Press from '../../components/Press';
import { SITE_URL } from '../../lib/supabase';
import { signOutHere } from '../../lib/push';
import { useSession } from '../../lib/session';
import { C } from '../../lib/motionTokens';

export default function Account() {
  const { session } = useSession();
  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState('');
  async function del() {
    setErr('');
    try {
      const res = await fetch(`${SITE_URL}/api/account/delete`, { method: 'POST', headers: { Authorization: `Bearer ${session?.access_token}` } });
      if (!res.ok) throw new Error(String(res.status));
    } catch { setErr('Could not delete your account. Contact support.'); return false; }
    await signOutHere(); router.replace('/sign-in'); return true;
  }
  return (
    <SubScreen title="Account">
      <Press onPress={async () => { await signOutHere(); router.replace('/sign-in'); }} accessibilityRole="button" style={s.ghost}><Text style={s.ghostT}>Sign out</Text></Press>
      <Text style={sub.h2}>Delete account</Text>
      <Text style={sub.meta}>This permanently deletes your profile, photos, travel dates, likes, matches and messages. It can’t be undone.</Text>
      {err ? <Text style={[sub.warn, { marginTop: 10 }]} accessibilityRole="alert">{err}</Text> : null}
      <Text style={s.label}>Type DELETE to confirm</Text>
      <TextInput style={s.input} testID="delete-confirm" value={confirm} onChangeText={setConfirm} autoCapitalize="characters" autoCorrect={false} accessibilityLabel="Type DELETE to confirm" />
      <ActionButton label="Delete my account" variant="danger" disabled={confirm !== 'DELETE'} onAction={del} />
    </SubScreen>);
}
const s = StyleSheet.create({
  ghost: { height: 52, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  ghostT: { color: C.blueInk, fontWeight: '700', fontSize: 16 },
  label: { fontSize: 14, fontWeight: '700', color: C.ink, marginTop: 14, marginBottom: 6 },
  input: { height: 48, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: '#fff', paddingHorizontal: 14, fontSize: 16, color: C.ink, marginBottom: 12 },
});
