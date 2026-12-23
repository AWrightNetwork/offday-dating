// Native twin of components/PlanSheet.tsx: propose an off-day meetup on a date the two of you share.
// Same database call (propose_plan), choices, limits and error wording as the web. One difference: the web's
// optional time box is the browser's time picker; here you type it ("7:30 PM") and it's checked before sending.
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import Sheet from './Sheet';
import Press from './Press';
import ActionButton from './ActionButton';
import { Field, f } from './ShareDateSheet';
import { supabase } from '../lib/supabase';
import { limitMessage } from '../../../lib/errors';
import { fmtDate, DAY_LABEL, type Shared } from '../../../lib/format';
import { SLOTS, KINDS, type Slot, type Kind, type Plan } from '../../../lib/plans';
import { C } from '../lib/motionTokens';

/** "7:30 pm", "19:30", "7pm" → "19:30"; empty → null; anything else → undefined (invalid). */
export function parseTime(t: string): string | null | undefined {
  const x = t.trim().toLowerCase().replace(/\s+/g, '');
  if (!x) return null;
  const m = x.match(/^(\d{1,2})(?::(\d{2}))?(am|pm|a|p)?$/);
  if (!m) return undefined;
  let h = Number(m[1]); const mi = Number(m[2] ?? 0);
  if (mi > 59) return undefined;
  if (m[3]) { if (h < 1 || h > 12) return undefined; if (m[3].startsWith('p') && h < 12) h += 12; if (m[3].startsWith('a') && h === 12) h = 0; }
  else if (h > 23) return undefined;
  return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
}

export default function PlanSheet({ open, onClose, matchId, name, shared, onSent, counter }: {
  open: boolean; onClose: () => void; matchId: string; name: string; shared: Shared[]; onSent: () => void; counter?: Plan | null;
}) {
  const first = shared.find((x) => x.my_day === 'off' && x.their_day === 'off') ?? shared[0];
  const [date, setDate] = useState(first?.date ?? '');
  const [slot, setSlot] = useState<Slot>('afternoon');
  const [time, setTime] = useState('');
  const [kind, setKind] = useState<Kind>('coffee');
  const [place, setPlace] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  // Answering a plan with another time: start from that plan so only what changes needs touching (same as the web).
  useEffect(() => {
    if (!open || !counter) return;
    setDate(counter.plan_date); setSlot(counter.slot); setTime(''); setKind(counter.kind); setPlace(counter.place); setNote('');
  }, [open, counter]);
  const day = date || first?.date || '';
  const t = parseTime(time);

  async function send() {
    setErr('');
    if (t === undefined) { setErr('Type the time like 7:30 PM, or leave it empty.'); return false; }
    const args = { on_date: day, at_slot: slot, at_time: t, what: kind, at_place: place.trim(), plan_note: note.trim() || null };
    const { error } = counter
      ? await supabase.rpc('suggest_plan_time', { target_plan: counter.id, ...args })
      : await supabase.rpc('propose_plan', { target_match: matchId, ...args });
    if (error) {
      setErr(counter && /suggest_plan_time|could not find the function|PGRST202/i.test(error.message + (error.code ?? ''))
        ? `Suggesting another time isn't switched on yet. Tap "Can't make it", then send ${name} a new plan.`
        : error.message.includes('not allowed') ? 'That plan was already answered. Close this and check the chat.'
        : error.message.includes('no shared city') ? `You're no longer in the same city as ${name} that day.`
        : error.message.includes('too many') ? 'You already have 3 open plans in this chat. Wait for an answer first.'
        : (limitMessage(error) ?? 'Could not send the plan. Try again.'));
      return false;
    }
    setPlace(''); setNote(''); setTime(''); onSent(); setTimeout(onClose, 600);
    return true;
  }

  // The chosen day is always scrolled into view: when the sheet opens (the default can be the third day, past the
  // screen edge) and when one is tapped (iPhone QA, 23 Dec).
  const dayRow = useRef<ScrollViewInstance>(null);
  const rowWidth = useRef(0);
  const chipAt = useRef<Record<string, { x: number; width: number }>>({});
  function showDay(d: string, animated: boolean) {
    const c = chipAt.current[d]; const w = rowWidth.current;
    if (!c || !w || !dayRow.current) return;
    dayRow.current.scrollTo({ x: Math.max(0, c.x - (w - c.width) / 2), animated });
  }

  return (
    <Sheet open={open} onClose={onClose} title={counter ? 'Suggest another time' : 'Plan our off day'} titleHidden>
      <View>
        <Text style={f.h} accessibilityRole="header">{counter ? 'Suggest another time' : 'Plan our off day'}</Text>
        <Text style={f.meta}>{counter ? `Change what doesn't work for you. ${name} can accept or suggest another time.` : `Suggest a time and a public place. ${name} can accept or suggest another time.`}</Text>
        <Text style={f.label}>Which day</Text>
        <ScrollView ref={dayRow} horizontal showsHorizontalScrollIndicator={false} style={p.bleed} contentContainerStyle={[p.row, p.bleedIn]} accessibilityRole="radiogroup" accessibilityLabel="Which day"
          onLayout={(e) => { rowWidth.current = e.nativeEvent.layout.width; showDay(day, false); }}>
          {shared.map((x) => (
            <Press key={x.date} onLayout={(e) => { chipAt.current[x.date] = e.nativeEvent.layout; if (x.date === day) showDay(day, false); }}
              onPress={() => { setDate(x.date); showDay(x.date, true); }} accessibilityRole="radio" accessibilityState={{ checked: day === x.date }} style={[p.pick, day === x.date && p.on]}>
              <Text style={[p.pickB, day === x.date && p.onT]}>{fmtDate(x.date)}</Text>
              <Text style={[p.pickS, day === x.date && p.onT]}>{x.city}{x.my_day === 'off' && x.their_day === 'off' ? ' · both off' : ` · you: ${DAY_LABEL[x.my_day]?.toLowerCase()}`}</Text>
            </Press>
          ))}
        </ScrollView>
        <Text style={f.label}>When</Text>
        <View style={p.seg} accessibilityRole="radiogroup" accessibilityLabel="When">
          {SLOTS.map(([k, label]) => (
            <Press key={k} onPress={() => setSlot(k)} accessibilityRole="radio" accessibilityState={{ checked: slot === k }} style={[p.segB, slot === k && p.segOn]}>
              <Text style={[p.segT, slot === k && p.segOnT]}>{label}</Text></Press>))}
        </View>
        <Field label="Exact time (optional)" value={time} onChange={setTime} max={8} placeholder="7:30 PM" keyboardType="numbers-and-punctuation" />
        <Text style={f.label}>What</Text>
        <View style={[p.row, { flexWrap: 'wrap' }]} accessibilityRole="radiogroup" accessibilityLabel="What">
          {KINDS.map(([k, label]) => (
            <Press key={k} onPress={() => setKind(k)} accessibilityRole="radio" accessibilityState={{ checked: kind === k }} style={[p.pill, kind === k && p.on]}>
              <Text style={[p.pillT, kind === k && p.onT]}>{label}</Text></Press>))}
        </View>
        <Field label="Where" value={place} onChange={setPlace} max={120} placeholder="Union Station café" hint="Pick a busy public place for a first meetup." />
        <Field label="Note (optional)" value={note} onChange={setNote} max={300} placeholder="I'm free after 2" />
        {err ? <Text style={p.warn} accessibilityRole="alert">{err}</Text> : null}
        <ActionButton label={counter ? `Send new time to ${name}` : `Send plan to ${name}`} done="Sent" disabled={!day || place.trim().length < 2} onAction={send} />
      </View>
    </Sheet>
  );
}
const p = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, paddingVertical: 8, marginBottom: 8 },
  bleed: { marginHorizontal: -18 }, bleedIn: { paddingHorizontal: 18 },   // day cards run to the sheet's edge instead of being cut at its padding
  pick: { borderRadius: 16, borderWidth: 1.5, borderColor: C.line, backgroundColor: '#fff', paddingVertical: 10, paddingHorizontal: 14 },
  pickB: { fontWeight: '800', color: C.ink, fontSize: 15 }, pickS: { color: C.mute, fontSize: 12, marginTop: 2 },
  on: { backgroundColor: C.blue, borderColor: C.blue }, onT: { color: '#fff' },
  seg: { flexDirection: 'row', backgroundColor: '#eceef4', borderRadius: 14, padding: 4, marginVertical: 8 },
  segB: { flex: 1, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: '#fff' }, segT: { fontWeight: '700', color: C.mute, fontSize: 13 }, segOnT: { color: C.ink },
  pill: { borderRadius: 999, borderWidth: 1.5, borderColor: C.line, backgroundColor: '#fff', paddingVertical: 9, paddingHorizontal: 14 },
  pillT: { fontWeight: '700', color: C.ink, fontSize: 14 },
  warn: { color: C.warn, backgroundColor: C.warnBg, padding: 12, borderRadius: 12, marginBottom: 10 },
});
