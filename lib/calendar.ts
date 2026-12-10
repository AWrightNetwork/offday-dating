// Add-to-calendar helpers for accepted plans. No runtime imports, so it unit-tests under Node.
import type { Plan, Slot, Kind } from './plans';

const where = (p: Plan) => [p.place, p.city?.name].filter(Boolean).join(', ');
// Add to calendar. A plan without a set time starts at a typical hour for its slot and lasts two hours.
const SLOT_START: Record<Slot, string> = { morning: '10:00', afternoon: '14:00', evening: '19:00', late: '22:00' };
const KIND_TITLE: Record<Kind, string> = { coffee: 'Coffee', food: 'Food', drinks: 'Drinks', walk: 'A walk', show: 'A show', other: 'Off day plan' };
const pad = (n: number) => String(n).padStart(2, '0');

/** Start and end as local wall-clock stamps (YYYYMMDDTHHMMSS) in the plan's city. */
export function planTimes(p: Plan) {
  const [y, mo, d] = p.plan_date.split('-').map(Number);
  const [h, mi] = (p.start_time ?? SLOT_START[p.slot]).split(':').map(Number);
  const start = new Date(Date.UTC(y, mo - 1, d, h, mi));
  const end = new Date(start.getTime() + 2 * 3600_000);
  const stamp = (t: Date) => `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}T${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}00`;
  return { start: stamp(start), end: stamp(end) };
}
const calTitle = (p: Plan, otherName: string) => `${KIND_TITLE[p.kind]} with ${otherName}`;
const calDetails = 'Planned on Off Day. Share My Date is in your chat.';

/** Google Calendar link; times are read in the plan city's time zone. */
export function googleCalLink(p: Plan, otherName: string) {
  const { start, end } = planTimes(p);
  const q = new URLSearchParams({ action: 'TEMPLATE', text: calTitle(p, otherName), dates: `${start}/${end}`, details: calDetails, location: where(p) });
  if (p.city?.timezone) q.set('ctz', p.city.timezone);
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/[,;]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
/** A calendar file (Apple Calendar, Outlook). Local "floating" time: it stays at the plan's clock time. */
export function planIcs(p: Plan, otherName: string, now = new Date()) {
  const { start, end } = planTimes(p);
  const stampNow = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Off Day Dating//Plans//EN', 'BEGIN:VEVENT',
    `UID:plan-${p.id}@offdaydating.com`, `DTSTAMP:${stampNow}`, `DTSTART:${start}`, `DTEND:${end}`,
    `SUMMARY:${icsText(calTitle(p, otherName))}`, `LOCATION:${icsText(where(p))}`, `DESCRIPTION:${icsText(calDetails)}`,
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}
