// Same Supabase email sign-in as the website, but the member types the code from the email (8 digits today;
// 6 to 10 accepted in case the project setting changes), so a link opening in the wrong browser can't break sign-in.
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { supabase } from '../lib/supabase';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendCode() {
    setBusy(true); setError(null);
    const { error: e } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
    setBusy(false);
    if (e) setError('We couldn’t send the code. Check the email and try again.'); else setSent(true);
  }
  const digits = code.replace(/\D/g, '');
  const codeOk = digits.length >= 6 && digits.length <= 10;
  async function verify() {
    setBusy(true); setError(null);
    const { error: e } = await supabase.auth.verifyOtp({ email: email.trim(), token: digits, type: 'email' });
    setBusy(false);
    if (e) setError('That code didn’t work. Codes expire after an hour; send a new one if needed.'); else router.replace('/');
  }

  return (
    <KeyboardAvoidingView style={s.wrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Text style={s.h1}>Your next city could change everything.</Text>
      {!sent ? (
        <View style={s.form}>
          <Text style={s.label}>Email</Text>
          <TextInput style={s.input} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email"
            keyboardType="email-address" textContentType="emailAddress" placeholder="you@example.com" />
          <Pressable style={[s.btn, !email.includes('@') && s.off]} disabled={busy || !email.includes('@')} onPress={sendCode}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.btnText}>Email me a sign-in code</Text>}
          </Pressable>
        </View>
      ) : (
        <View style={s.form}>
          <Text style={s.label}>Enter the code we sent to {email.trim()}</Text>
          <TextInput style={s.input} value={code} onChangeText={(t) => setCode(t.replace(/\D/g, ''))} keyboardType="number-pad"
            textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={10} placeholder="8-digit code" accessibilityLabel="Sign-in code from your email" />
          <Pressable style={[s.btn, !codeOk && s.off]} disabled={busy || !codeOk} onPress={verify}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.btnText}>Sign in</Text>}
          </Pressable>
          <Pressable onPress={() => { setSent(false); setCode(''); }}><Text style={s.link}>Use a different email</Text></Pressable>
        </View>
      )}
      {error && <Text style={s.error}>{error}</Text>}
      <Text style={s.meta}>18+ only. By continuing you agree to the Terms and Privacy Policy at offdaydating.com.</Text>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, padding: 24, justifyContent: 'center', gap: 16 },
  h1: { fontSize: 28, fontWeight: '700' },
  form: { gap: 10 },
  label: { fontSize: 15, fontWeight: '600' },
  input: { borderWidth: 1, borderColor: '#c9ccd4', borderRadius: 10, padding: 14, fontSize: 17 },
  btn: { backgroundColor: '#1F2A44', borderRadius: 10, padding: 15, alignItems: 'center' },
  off: { opacity: 0.5 },
  btnText: { color: '#fff', fontSize: 17, fontWeight: '600' },
  link: { color: '#1F2A44', textAlign: 'center', padding: 8 },
  error: { color: '#b42318' },
  meta: { color: '#667085', fontSize: 13 },
});
