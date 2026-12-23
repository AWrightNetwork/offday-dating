// Same Supabase email sign-in as the website, but the member types the code from the email (8 digits today;
// 6 to 10 accepted in case the project setting changes), so a link opening in the wrong browser can't break sign-in.
import { useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput, View, Image } from 'react-native';
import ActionButton from '../components/ActionButton';
import Press from '../components/Press';
import { C } from '../lib/motionTokens';
import { router } from 'expo-router';
import { supabase } from '../lib/supabase';
import { WORDMARK } from '../lib/brand';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendCode() {
    setError(null);
    let e: unknown = null;
    try { ({ error: e } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } })); }
    catch (thrown) { e = thrown; }   // no connection: say so instead of only shaking the button
    if (e) { setError('We couldn’t send the code. Check the email and try again.'); return false; }
    setSent(true); return true;
  }
  const digits = code.replace(/\D/g, '');
  const codeOk = digits.length >= 6 && digits.length <= 10;
  async function verify() {
    setError(null);
    let e: unknown = null;
    try { ({ error: e } = await supabase.auth.verifyOtp({ email: email.trim(), token: digits, type: 'email' })); }
    catch (thrown) {
      // Not the code: the connection dropped or the phone couldn't save the sign-in. Say so instead of doing nothing.
      console.warn('sign-in failed', thrown);
      setError('We couldn’t sign you in. Check your connection and try again.'); return false;
    }
    if (e) { setError('That code didn’t work. Codes expire after an hour; send a new one if needed.'); return false; }
    router.replace('/'); return true;
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
    {/* Tapping outside a field closes the keyboard (iPhone's email keyboard has no key for it). */}
    <Pressable style={s.wrap} onPress={Keyboard.dismiss} accessible={false}>
      <Image source={WORDMARK} style={[s.logo]} resizeMode="contain" accessible accessibilityLabel="Off Day Dating" accessibilityRole="header" />
      <Text style={s.h1}>Your next city could change everything.</Text>
      {!sent ? (
        <View style={s.form}>
          <Text style={s.label}>Email</Text>
          <TextInput style={s.input} value={email} onChangeText={setEmail} accessibilityLabel="Email" testID="email" autoCapitalize="none" autoComplete="email"
            keyboardType="email-address" textContentType="emailAddress" placeholder="you@example.com"
            returnKeyType="send" onSubmitEditing={() => { if (email.includes('@')) sendCode(); }} />
          <ActionButton label="Email me a sign-in code" disabled={!email.includes('@')} onAction={sendCode} />
        </View>
      ) : (
        <View style={s.form}>
          <Text style={s.label}>Enter the code we sent to {email.trim()}</Text>
          <TextInput style={s.input} testID="code" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, ''))} keyboardType="number-pad"
            textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={10} placeholder="8-digit code" accessibilityLabel="Sign-in code from your email" />
          <ActionButton label="Sign in" disabled={!codeOk} onAction={verify} />
          <Press onPress={() => { setSent(false); setCode(''); }} style={s.center} accessibilityRole="button"><Text style={s.link}>Use a different email</Text></Press>
        </View>
      )}
      {error && <Text style={s.error} accessibilityRole="alert">{error}</Text>}
      <Text style={s.meta}>18+ only. By continuing you agree to the Terms and Privacy Policy at offdaydating.com.</Text>
    </Pressable>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, padding: 24, justifyContent: 'center', gap: 16, backgroundColor: C.page },
  logo: { width: 154, height: 28, marginBottom: 6 }, // the approved logo, same size as the website (audit D6)
  h1: { fontSize: 30, fontWeight: '800', color: C.ink, letterSpacing: -0.6 },
  form: { gap: 10 },
  label: { fontSize: 15, fontWeight: '600' },
  input: { borderWidth: 1, borderColor: '#e6e8f0', borderRadius: 10, padding: 14, fontSize: 17 },
  center: { alignItems: 'center', justifyContent: 'center' },
  link: { color: '#1f35b8', textAlign: 'center', padding: 8 },
  error: { color: '#b42318' },
  meta: { color: '#5f6170', fontSize: 13 },
});
