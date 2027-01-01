// Like with a note (PRIVATE PROTOTYPE, 1 Jan 2027): reply to someone's perfect off day. Their answer sits at the top
// so the note reads as a reply to it; one optional chip names a day you share ("Sat, Jan 9 in Denver"), which is what
// makes an Off Day note different: it points at a real day you could meet. Sends like_with_note; ordinary Like is
// unchanged. The database applies the real rules (filters, contact details, one per person, 10 a day).
import { useEffect, useState } from 'react';
import { Keyboard, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import Sheet from './Sheet';
import ActionButton from './ActionButton';
import Press from './Press';
import { supabase } from '../lib/supabase';
import { C, F } from '../lib/motionTokens';
import { NOTE_MAX, looksLikeContact, noteReady, shortDay } from '../../../lib/notes';
import { limitMessage } from '../../../lib/errors';

type Shared = { date: string; city: string };
export default function NoteSheet({ open, onClose, targetId, name, bio, shared, onSent }: {
  open: boolean; onClose: () => void; targetId: string; name: string; bio: string; shared: Shared[]; onSent: (matchId: string | null) => void;
}) {
  const [text, setText] = useState('');
  const [day, setDay] = useState<string | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { if (open) { setErr(''); } }, [open]);
  // While typing, the sheet keeps only what's needed to write and send (their answer on one line, the box, Send), so
  // all of it stays above the keyboard on small phones (1 Jan: at 320x640 Send was under the keyboard).
  const [kb, setKb] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKb(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKb(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const next = shared[0];
  const left = NOTE_MAX - text.trim().length;
  const contact = looksLikeContact(text);

  async function send(): Promise<boolean> {
    const { data, error } = await supabase.rpc('like_with_note', { target: targetId, note: text.trim(), on_day: day });
    if (error) { setErr(limitMessage(error) ?? 'That did not send. Try again.'); return false; }
    setText(''); setDay(null); onSent((data as string | null) ?? null); return true;
  }

  return (
    <Sheet open={open} onClose={onClose} title={`Reply to ${name}`} titleHidden>
      <View style={{ gap: kb ? 8 : 12 }}>
        {!kb && <Text style={f.h} accessibilityRole="header">Reply to {name}</Text>}
        <View style={f.quoteBox} accessible accessibilityLabel={`${name}'s perfect off day: ${bio}`}>
          {!kb && <Text style={f.k}>{name.toUpperCase()}’S PERFECT OFF DAY</Text>}
          <Text style={f.quote} numberOfLines={kb ? 1 : 2}>“{bio}”</Text>
        </View>
        {next ? (
          <Press onPress={() => setDay((d) => (d ? null : next.date))} accessibilityRole="checkbox" accessibilityState={{ checked: !!day }}
            accessibilityLabel={`Mention ${shortDay(next.date)} in ${next.city}`} style={[f.chip, day && f.chipOn]}>
            <Text style={[f.chipT, day && f.chipTOn]}>{day ? '✓ ' : '+ '}{shortDay(next.date)} in {next.city}</Text>
          </Press>
        ) : null}
        {/* The box, its count and Send sit together, so all three stay above the keyboard on small phones. */}
        <View>
          <TextInput style={f.input} multiline maxLength={NOTE_MAX} value={text} onChangeText={setText}
            placeholder="What caught your eye? Say something only you would say." placeholderTextColor="#9a9db0"
            accessibilityLabel={`Your note to ${name}`} accessibilityHint={`Up to ${NOTE_MAX} characters`} testID="note-input" />
          <Text style={[f.count, left < 20 && { color: C.warn }]} accessibilityLabel={`${left} characters left`}>{left}</Text>
        </View>
        {contact ? <Text style={[f.hint, { color: C.warn }]} accessibilityLiveRegion="polite">Keep numbers and other apps for the chat, once you match.</Text> : null}
        {err ? <Text style={f.err} accessibilityRole="alert">{err}</Text> : null}
        <ActionButton label="Send like with note" disabled={!noteReady(text) || contact} onAction={send} />
        {!kb && <Text style={f.hint}>{name} sees it with your profile. If they like you back, it starts your chat.</Text>}
      </View>
    </Sheet>
  );
}
const f = StyleSheet.create({
  h: { fontFamily: F.display, fontSize: 26, color: C.ink },
  quoteBox: { backgroundColor: C.soft, borderRadius: 16, padding: 14, gap: 6 },
  k: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, color: C.mute },
  quote: { fontFamily: F.displayItalic, fontSize: 18, lineHeight: 24, color: C.ink },
  input: { minHeight: 84, maxHeight: 140, paddingBottom: 26, borderRadius: 14, borderWidth: 1.5, borderColor: '#dcdfe9', backgroundColor: '#fff', padding: 14, fontSize: 17, lineHeight: 23, color: C.ink, textAlignVertical: 'top' },
  row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  hint: { fontSize: 13, lineHeight: 18, color: C.mute, textAlign: 'center' },
  count: { position: 'absolute', right: 12, bottom: 8, fontSize: 13, fontWeight: '700', color: C.mute },
  chip: { alignSelf: 'flex-start', borderRadius: 999, borderWidth: 1.5, borderColor: '#dcdfe9', paddingHorizontal: 14, height: 40, justifyContent: 'center', backgroundColor: '#fff' },
  chipOn: { backgroundColor: C.blue, borderColor: C.blue },
  chipT: { fontSize: 15, fontWeight: '700', color: C.blueInk },
  chipTOn: { color: '#fff' },
  err: { fontSize: 14, color: C.warn, fontWeight: '600' },
  small: { fontSize: 12, color: C.mute, textAlign: 'center' },
});
