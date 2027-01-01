// Native twin of components/PlanCard.tsx: a plan inside the chat. Accept / can't make it, then Share My Date,
// add to calendar, a ride and directions; on the day (and up to 14 days after) "Did you meet?". Same database
// calls (respond_plan, answer_meet_checkin) and wording as the web. Add to calendar: on iPhone the phone's own
// "New Event" screen, filled in (no calendar permission needed; nothing is read); on Android, Google Calendar.
import { useEffect, useState } from 'react';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { createEventInCalendarAsync } from 'expo-calendar/legacy';
import ActionButton from './ActionButton';
import Press from './Press';
import { supabase } from '../lib/supabase';
import { sendToFriend } from '../lib/share';
import { DONE_FOR_MS } from '../../../lib/actionState';
import { respondError } from '../../../lib/planErrors';
import { type Plan, when, what, shareText, uberLink, mapsLink, acceptLabel } from '../../../lib/plans';
import { googleCalLink, planEvent } from '../../../lib/calendar';
import { checkinDue, localToday } from '../../../lib/checkin';
import { C } from '../lib/motionTokens';

function addToCalendar(plan: Plan, name: string) {
  if (Platform.OS === 'ios') {
    // The phone's own form; the member checks it and taps Add. If it can't open, fall back to the web calendar.
    createEventInCalendarAsync(planEvent(plan, name)).catch(() => Linking.openURL(googleCalLink(plan, name)));
    return;
  }
  Linking.openURL(googleCalLink(plan, name));
}

export default function PlanCard({ plan, me, name, answer, onChange, onSuggest }: { plan: Plan; me: string | null | undefined; name: string; answer?: boolean; onChange: () => void; onSuggest?: (p: Plan) => void }) {
  const [msg, setMsg] = useState('');
  const [met, setMet] = useState<boolean | undefined>(answer);
  useEffect(() => setMet(answer), [answer]);
  const due = plan.status === 'accepted' && checkinDue(plan.plan_date, plan.city?.timezone, new Date(), plan.slot, plan.start_time);
  const past = plan.plan_date < localToday(plan.city?.timezone);
  const mine = plan.proposer_id === me;
  async function checkin(didMeet: boolean) {
    const { error } = await supabase.rpc('answer_meet_checkin', { target_plan: plan.id, did_meet: didMeet });
    if (error) { setMsg(respondError(error.message)); return false; }
    setTimeout(() => setMet(didMeet), DONE_FOR_MS); return true;
  }
  async function respond(status: 'accepted' | 'declined' | 'cancelled') {
    setMsg('');
    const { error } = await supabase.rpc('respond_plan', { target_plan: plan.id, new_status: status });
    if (error) { setMsg(respondError(error.message)); return false; }   // the database's reason when people can act on it
    setTimeout(onChange, DONE_FOR_MS); return true;
  }
  const label = plan.status === 'accepted' ? (mine ? `${name} accepted` : 'You accepted')
    : plan.status === 'declined' ? (mine ? `${name} can't make it` : 'You declined')
    : plan.status === 'cancelled' ? 'Cancelled'
    : plan.status === 'countered' ? (mine ? `${name} suggested another time` : 'You suggested another time')
    : mine ? `Waiting for ${name}` : plan.replaces ? `${name} suggested another time` : `${name} suggested a plan`;
  const off = plan.status === 'declined' || plan.status === 'cancelled' || plan.status === 'countered';
  const Link = ({ t, onPress, solid }: { t: string; onPress: () => void; solid?: boolean }) => (
    <Press onPress={onPress} accessibilityRole="button" style={[c.small, solid ? c.solid : c.ghost]}><Text style={[c.smallT, solid && { color: '#fff' }]}>{t}</Text></Press>);
  return (
    <View style={[c.plan, off && c.off]} accessibilityLabel={`Off-day plan: ${what(plan)}, ${when(plan)}. ${label}`}>
      <Text style={c.k}>OFF-DAY PLAN · {plan.city?.name?.toUpperCase()}</Text>
      <Text style={c.what}>{what(plan)}</Text>
      <Text style={c.when}>{when(plan)}</Text>
      {plan.note ? <Text style={c.note}>“{plan.note}”</Text> : null}
      <Text style={[c.status, plan.status === 'accepted' && { color: C.good }]}>{label}</Text>
      {plan.status === 'proposed' && !mine && (
        <View style={c.actions}>
          {/* Accept on its own row, then the two other answers side by side at the same size (as on the website, 31 Dec). */}
          <ActionButton label={acceptLabel(plan)} done="Accepted" onAction={() => respond('accepted')} style={[c.btn, c.full]} />
          {onSuggest && <Press onPress={() => onSuggest(plan)} accessibilityRole="button" style={c.half}><Text style={c.halfT}>Suggest another time</Text></Press>}
          <ActionButton label="Can't make it" done="Sent" variant="ghost" onAction={() => respond('declined')} style={c.half} />
        </View>)}
      {plan.status === 'accepted' && !past && (
        <View style={c.actions}>
          <Link t="Share My Date" solid onPress={() => sendToFriend(shareText(plan, name))} />
          <Link t="Add to calendar" onPress={() => addToCalendar(plan, name)} />
          <Link t="Get a ride" onPress={() => Linking.openURL(uberLink(plan))} />
          <Link t="Directions" onPress={() => Linking.openURL(mapsLink(plan))} />
        </View>)}
      {due && met === undefined && (
        <View style={c.checkin}>
          <Text style={c.checkB}>Did you meet {name}?</Text>
          <Text style={c.small2}>Only you see your answer. It helps us see if Off Day works.</Text>
          <View style={c.actions}>
            <ActionButton label="Yes, we met" done="Thanks" onAction={() => checkin(true)} style={c.btn} />
            <ActionButton label="Not this time" done="Thanks" variant="ghost" onAction={() => checkin(false)} style={c.btn} />
          </View>
        </View>)}
      {due && met !== undefined && (
        <View style={c.doneRow}><Text style={c.small2}>{met ? 'Glad you met.' : 'Thanks for telling us.'}</Text>
          <Press onPress={() => setMet(undefined)} accessibilityRole="button" style={c.linkish}><Text style={c.linkishT}>Change</Text></Press></View>)}
      {(plan.status === 'accepted' || (plan.status === 'proposed' && mine)) && !due && (
        <Press onPress={() => respond('cancelled')} accessibilityRole="button" style={c.cancel}><Text style={c.cancelT}>Cancel plan</Text></Press>)}
      {msg ? <Text style={c.small2} accessibilityLiveRegion="polite">{msg}</Text> : null}
    </View>
  );
}
const c = StyleSheet.create({
  plan: { alignSelf: 'stretch', borderRadius: 22, borderWidth: 1.5, borderColor: '#c9d3ff', backgroundColor: C.tint, padding: 16, marginVertical: 4 },
  off: { backgroundColor: '#eceef4', borderColor: C.line, opacity: 0.8 },
  k: { fontSize: 12, fontWeight: '800', color: C.blueInk, letterSpacing: 0.6 },
  what: { fontSize: 18, fontWeight: '800', marginTop: 4, color: C.ink },
  when: { fontSize: 14, fontWeight: '600', color: '#3f4150' },
  note: { fontSize: 14, marginTop: 6, color: '#3f4150' },
  status: { alignSelf: 'flex-start', marginTop: 10, backgroundColor: '#fff', borderRadius: 999, paddingVertical: 5, paddingHorizontal: 12, fontSize: 13, fontWeight: '800', color: C.blueInk, overflow: 'hidden' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  btn: { flexGrow: 1 },
  full: { flexBasis: '100%' },
  halfT: { fontSize: 17, fontWeight: '600', color: C.blueInk },   // same as the action button's label beside it
  half: { flexGrow: 1, flexBasis: 0, minWidth: 140, height: 48, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  small: { height: 40, borderRadius: 12, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  solid: { backgroundColor: C.blue }, ghost: { backgroundColor: '#fff' },
  smallT: { fontWeight: '700', fontSize: 14, color: C.blueInk },
  checkin: { marginTop: 12, padding: 12, borderRadius: 14, backgroundColor: '#eef3ff', gap: 4 },
  checkB: { fontWeight: '800', color: C.ink, fontSize: 15 },
  small2: { fontSize: 13, color: C.mute },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  linkish: { minHeight: 32, justifyContent: 'center', paddingHorizontal: 4 }, linkishT: { fontWeight: '700', color: C.blueInk, textDecorationLine: 'underline' },
  cancel: { marginTop: 4, alignSelf: 'flex-start', justifyContent: 'center' }, cancelT: { color: C.mute, fontSize: 13, fontWeight: '700', textDecorationLine: 'underline' },
});
