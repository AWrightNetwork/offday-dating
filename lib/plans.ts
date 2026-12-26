import { fmtDate } from './format';
import { localToday } from './checkin';
import { placeLine } from './cityLabel';

export type Plan = {
  id: string; match_id: string; proposer_id: string; plan_date: string; slot: Slot; start_time: string | null;
  kind: Kind; place: string; note: string | null; status: 'proposed' | 'accepted' | 'declined' | 'cancelled' | 'countered'; replaces?: string | null;
  created_at: string; city?: { name: string; region: string | null; country: string; timezone?: string } | null;
};
export type Slot = 'morning' | 'afternoon' | 'evening' | 'late';
export type Kind = 'coffee' | 'food' | 'drinks' | 'walk' | 'show' | 'other';

export const SLOTS: [Slot, string][] = [['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening'], ['late', 'Late night']];
export const KINDS: [Kind, string][] = [['coffee', 'Coffee'], ['food', 'Food'], ['drinks', 'Drinks'], ['walk', 'A walk'], ['show', 'Catch a show'], ['other', 'Something else']];

export function fmtTime(t: string | null) {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
export const when = (p: Plan) =>
  `${fmtDate(p.plan_date)} · ${p.start_time ? fmtTime(p.start_time) : SLOTS.find(([k]) => k === p.slot)?.[1]}`;
/** "Accept 7:30 PM" when the plan has a time, else "Accept" (30 Nov design: Accept 11am). */
export const acceptLabel = (p: Pick<Plan, 'start_time'>) => (p.start_time ? `Accept ${fmtTime(p.start_time)}` : 'Accept');
export const what = (p: Plan) => `${KINDS.find(([k]) => k === p.kind)?.[1] ?? 'Meet'} · ${p.place}`;
/** "Tacos & Co, Denver, CO": the city always with its state or country (S28). */
export const where = (p: Plan) => placeLine(p.place, p.city);

/** The text a member sends a friend before a date. First name only for the other person. */
export function shareText(p: Plan, otherName: string) {
  const kind = KINDS.find(([k]) => k === p.kind)?.[1].toLowerCase() ?? 'a meetup';
  return `Safety check-in: I'm meeting ${otherName} for ${kind} at ${where(p)} on ${when(p)}. ` +
    `I'll text you when I'm heading home. If you don't hear from me, please check in. (Sent from Off Day Dating)`;
}
export const uberLink = (p: Plan) =>
  `https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[formatted_address]=${encodeURIComponent(where(p))}`;
export const mapsLink = (p: Plan) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(where(p))}`;


/** The accepted plan Share My Date shares: the soonest one that hasn't passed in its own city.
 *  "Today" is the plan city's date, as on the plan card, never UTC (a US evening plan is still today after 00:00 UTC). */
export function nextSharePlan(plans: Plan[], now = new Date()): Plan | undefined {
  return plans
    .filter((p) => p.status === 'accepted' && p.plan_date >= localToday(p.city?.timezone, now))
    .sort((a, b) => a.plan_date.localeCompare(b.plan_date))[0];
}
