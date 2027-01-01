// Same Supabase email sign-in as the website, but the member types the code from the email (8 digits today;
// 6 to 10 accepted in case the project setting changes), so a link opening in the wrong browser can't break sign-in.
import { useEffect, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, Image } from 'react-native';
import ActionButton from '../components/ActionButton';
import Press from '../components/Press';
import { C, F } from '../lib/motionTokens';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WORDMARK_WHITE } from '../lib/brand';
import { router } from 'expo-router';
import { supabase } from '../lib/supabase';
import { e2ePreview } from '../lib/e2ePreview';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  // While typing, the hero folds to just the logo so the email or code box is never under the keyboard
  // (found by rendering this mockup: the code box sat under the number pad).
  const [kb, setKb] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKb(true));
    const b = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKb(false));
    return () => { a.remove(); b.remove(); };
  }, []);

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
    <ScrollView style={s.wrap} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" bounces={false}>
    <Pressable style={{ flex: 1 }} onPress={Keyboard.dismiss} accessible={false}>
      {/* U1 mockup: the website's blue hero (same colours as app.offdaydating.com sign-in), Fraunces headline (U2). */}
      <LinearGradient colors={['#4a63ff', '#2944e6', '#14205f']} locations={[0, 0.38, 1]} start={{ x: 0.85, y: 0 }} end={{ x: 0.15, y: 1 }}
        style={[s.hero, { paddingTop: insets.top + (kb ? 12 : 28) }, kb && { paddingBottom: 18 }]}>
        <Image source={WORDMARK_WHITE} style={[s.logo, kb && { marginBottom: 0 }]} resizeMode="contain" accessible accessibilityLabel="Off Day Dating" accessibilityRole="header" />
        {!kb && <Text style={s.h1}>Your next city could change everything.</Text>}
        {!kb && <Text style={s.heroSub}>Same city. Same off day. For people who travel for work.</Text>}
        {!kb && <View style={s.pills}><Text style={s.pill}>Dating</Text><Text style={s.pill}>On the road</Text></View>}
      </LinearGradient>
      <View style={s.body}>
      <Text style={s.join}>Join Off Day or sign in</Text>
      {/* Test builds only (EXPO_PUBLIC_E2E_PREVIEW=1): opens the reply sheet with sample text for the small-iPhone check. */}
      {e2ePreview() && <Press onPress={() => router.push('/e2e-preview' as never)} style={s.center} accessibilityRole="button"
        accessibilityLabel="Test preview: note sheet"><Text style={s.link}>Test preview: note sheet</Text></Press>}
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
      </View>
    </Pressable>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: C.page },
  hero: { paddingHorizontal: 24, paddingBottom: 28, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, gap: 10 },
  heroSub: { color: '#fff', opacity: 0.9, fontSize: 16, fontWeight: '600', lineHeight: 22 },
  pills: { flexDirection: 'row', gap: 8, marginTop: 6 },
  pill: { color: '#fff', backgroundColor: 'rgba(255,255,255,.16)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, fontSize: 13, fontWeight: '700', overflow: 'hidden' },
  body: { padding: 24, gap: 14 },
  join: { fontSize: 18, fontWeight: '700', color: C.ink },
  logo: { width: 187, height: 34, marginBottom: 18 }, // the approved logo, same size as the website (audit D6)
  h1: { fontFamily: F.display, fontSize: 34, lineHeight: 39, color: '#fff', letterSpacing: -0.5 },
  form: { gap: 10 },
  label: { fontSize: 15, fontWeight: '600' },
  input: { borderWidth: 1, borderColor: '#e6e8f0', borderRadius: 10, padding: 14, fontSize: 17 },
  center: { alignItems: 'center', justifyContent: 'center' },
  link: { color: '#1f35b8', textAlign: 'center', padding: 8 },
  error: { color: '#b42318' },
  meta: { color: '#5f6170', fontSize: 13 },
});
