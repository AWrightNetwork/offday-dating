// Native twin of components/ActionMenu.tsx: the one menu for every safety action (mute, unmatch, block, report),
// with the web's exact wording, reasons and database functions. Reporting also blocks; the reported person is never
// told who reported them.
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import Sheet from './Sheet';
import ActionButton from './ActionButton';
import Press from './Press';
import { supabase } from '../lib/supabase';
import { C } from '../lib/motionTokens';
import { dangerLine } from '../../../lib/emergency';
import { localToday } from '../../../lib/format';

export const REASONS = ['Assault, violence or threats', 'Harassment or abuse', 'Fake profile or not in the industry', 'Under 18', 'Inappropriate photos', 'Spam or scam', 'Made me feel unsafe', 'Other'];
type Mode = 'menu' | 'report' | 'confirm-unmatch' | 'confirm-block' | 'reported';

export default function ActionMenu({ open, onClose, name, otherId, matchId, onShareDate, startWith = 'menu' }: {
  open: boolean; onClose: () => void; name: string; otherId: string; matchId?: string; onShareDate?: () => void; startWith?: 'menu' | 'report' | 'confirm-unmatch';
}) {
  const [mode, setMode] = useState<Mode>(startWith);
  const [muted, setMuted] = useState(false);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [err, setErr] = useState('');
  const [today, setToday] = useState<{ name: string; country: string } | null>(null);
  useEffect(() => { if (open) { setMode(startWith); setErr(''); } }, [open, startWith]);
  // Where the member is today, for the danger line's number (their own stop; nobody else's).
  useEffect(() => {
    if (!open) return;
    supabase.from('stops').select('city:cities(name, country)').eq('stop_date', localToday()).maybeSingle()
      .then(({ data }) => setToday((data?.city as unknown as { name: string; country: string } | null) ?? null));
  }, [open]);
  useEffect(() => {
    if (!open || !matchId) return;
    supabase.from('match_mutes').select('match_id').eq('match_id', matchId).then(({ data }) => setMuted(!!data?.length));
  }, [open, matchId]);

  const done = () => { onClose(); router.replace('/matches'); };
  async function run(fn: () => PromiseLike<{ error: unknown }>, after: () => void) {
    setErr('');
    const { error } = await fn();
    if (error) { setErr('That did not go through. Try again.'); return false; }
    after(); return true;
  }
  const toggleMute = () => run(
    () => (muted ? supabase.from('match_mutes').delete().eq('match_id', matchId!) : supabase.from('match_mutes').insert({ match_id: matchId })),
    () => { setMuted(!muted); onClose(); });
  const unmatch = () => run(() => supabase.rpc('unmatch', { target_match: matchId }), done);
  const block = (withReport: boolean) => run(() => supabase.rpc('block_member', {
    target: otherId, report_reason: withReport ? reason : null, report_details: withReport ? details.trim() || null : null,
  }), withReport ? () => setMode('reported') : done);

  const Item = ({ label, onPress }: { label: string; onPress: () => void }) => (
    <Press onPress={onPress} accessibilityRole="button" style={s.item}><Text style={s.itemT}>{label}</Text></Press>);
  const Ghost = ({ label, onPress }: { label: string; onPress: () => void }) => (
    <Press onPress={onPress} accessibilityRole="button" style={s.ghost}><Text style={s.ghostT}>{label}</Text></Press>);

  return (
    <Sheet open={open} onClose={mode === 'reported' ? done : onClose} title={mode === 'reported' ? 'Report sent' : `Options for ${name}`}>
      {err ? <Text style={s.warn} accessibilityRole="alert">{err}</Text> : null}
      {mode === 'menu' && <>
        {onShareDate && <Item label="Share My Date with a friend" onPress={() => { onClose(); onShareDate(); }} />}
        {matchId && <Item label={`${muted ? 'Unmute' : 'Mute'} notifications`} onPress={toggleMute} />}
        {matchId && <Item label="Unmatch" onPress={() => setMode('confirm-unmatch')} />}
        <Item label={`Block ${name}`} onPress={() => setMode('confirm-block')} />
        <Item label={`Report ${name}`} onPress={() => setMode('report')} />
        <Text style={s.meta}>{name} won’t be told you blocked or reported them.</Text>
        <Ghost label="Cancel" onPress={onClose} />
      </>}
      {mode === 'confirm-unmatch' && <>
        <Text style={s.h2}>Unmatch {name}?</Text>
        <Text style={s.meta}>The chat closes for both of you and you won’t see each other in Discover again. Nobody is reported.</Text>
        <ActionButton label="Unmatch" onAction={unmatch} variant="danger" />
        <Ghost label="Back" onPress={() => setMode('menu')} />
      </>}
      {mode === 'confirm-block' && <>
        <Text style={s.h2}>Block {name}?</Text>
        <Text style={s.meta}>You won’t see each other anywhere in Off Day, and any chat or plan ends.</Text>
        <ActionButton label="Block" onAction={() => block(false)} variant="danger" />
        <Ghost label="Block and report instead" onPress={() => setMode('report')} />
        <Ghost label="Back" onPress={() => setMode('menu')} />
      </>}
      {mode === 'reported' && <View accessibilityLiveRegion="polite" style={{ gap: 10 }}>
        <Text style={s.h2}>Thanks for telling us</Text>
        <Text style={s.p}>We’ve blocked {name}, so you won’t see each other anywhere in Off Day. {name} isn’t told who reported them.</Text>
        <Text style={s.p}>The Off Day team reviews every report. Reports about safety are looked at first.</Text>
        <Text style={s.meta}>{dangerLine(today)}</Text>
        <ActionButton label="Done" onAction={async () => { done(); return true; }} />
      </View>}
      {mode === 'report' && <>
        <Text style={s.h2}>Report {name}</Text>
        <Text style={s.meta}>Reports go only to the Off Day team. Reporting also blocks {name}.</Text>
        <Text style={s.label}>What happened?</Text>
        <View style={s.reasons} accessibilityRole="radiogroup" accessibilityLabel="What happened?">
          {REASONS.map((r) => (
            <Press key={r} onPress={() => setReason(r)} accessibilityRole="radio" accessibilityState={{ checked: reason === r }} style={[s.reason, reason === r && s.reasonOn]}>
              <Text style={[s.reasonT, reason === r && { color: '#fff' }]}>{r}</Text></Press>))}
        </View>
        <Text style={s.label}>Details (optional)</Text>
        <TextInput style={s.input} value={details} onChangeText={setDetails} maxLength={2000} multiline accessibilityLabel="Details (optional)" />
        <Text style={s.meta}>{dangerLine(today)}</Text>
        <ActionButton label="Report and block" disabled={!reason} onAction={() => block(true)} variant="danger" />
        <Ghost label="Back" onPress={() => setMode('menu')} />
      </>}
    </Sheet>
  );
}
const s = StyleSheet.create({
  item: { paddingVertical: 14, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: '#eceef4', justifyContent: 'center' },
  itemT: { fontSize: 17, fontWeight: '600', color: C.ink },
  ghost: { height: 50, borderRadius: 14, backgroundColor: '#eceef4', alignItems: 'center', justifyContent: 'center' },
  ghostT: { fontSize: 16, fontWeight: '700', color: C.ink },
  h2: { fontSize: 22, fontWeight: '800', color: C.ink },
  p: { fontSize: 15, color: C.ink, lineHeight: 21 },
  meta: { fontSize: 14, color: C.mute, lineHeight: 20 },
  label: { fontSize: 13, fontWeight: '700', color: C.ink, marginTop: 4 },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  reason: { paddingHorizontal: 12, borderRadius: 999, backgroundColor: '#eceef4', justifyContent: 'center' },
  reasonOn: { backgroundColor: C.blue },
  reasonT: { fontSize: 14, fontWeight: '600', color: C.ink },
  input: { minHeight: 84, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, padding: 12, fontSize: 16, textAlignVertical: 'top' },
  warn: { color: C.warn, backgroundColor: C.warnBg, padding: 12, borderRadius: 12 },
});
