// Add-to-calendar helpers for accepted plans. Its only import (cityLabel) has none, so it unit-tests under Node.
import type { Plan, Slot, Kind } from './plans';
import { placeLine } from './cityLabel';

const where = (p: Plan) => placeLine(p.place, p.city);   // same words as Directions and Share My Date (S28)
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
/** Calendar files keep each line to 75 bytes, continuing on the next line after a space (RFC 5545 3.1). A long place
 *  name with its city and country passes that; some calendar apps then cut or refuse the file. Never splits a letter. */
export function foldIcsLine(line: string) {
  const out: string[] = [];
  let cur = '', bytes = 0;
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length;
    if (bytes + b > 75) { out.push(cur); cur = ' '; bytes = 1; }
    cur += ch; bytes += b;
  }
  out.push(cur);
  return out.join('\r\n');
}
/** The plan's start and end as real moments, from its clock time in its city's time zone (no zone on file: the
 *  device's own clock time). Shared by the calendar file and the phone's own event screen. */
export function planInstants(p: Plan): { start: Date; end: Date } {
  const [y, mo, d] = p.plan_date.split('-').map(Number);
  const [h, mi] = (p.start_time ?? SLOT_START[p.slot]).split(':').map(Number);
  const start = zonedInstant(y, mo, d, h, mi, p.city?.timezone);
  return { start, end: new Date(start.getTime() + 2 * 3600_000) };
}
const utcStamp = (t: Date) => t.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/** A calendar file (Apple Calendar, Outlook, Google import). The plan happens at its clock time in its city, so the
 *  file carries that moment in UTC (…Z), which every calendar shows in its own zone: 7 pm in Denver reads 9 pm on a
 *  calendar set to New York. A "floating" time (no zone) was read in the calendar's zone instead, so a touring member
 *  whose calendar stays on home time got the wrong hour (27 Dec, S31). Floating only when the city has no zone. */
export function planIcs(p: Plan, otherName: string, now = new Date()) {
  const floating = planTimes(p);
  let real: { start: Date; end: Date } | null = null;
  try { real = p.city?.timezone ? planInstants(p) : null; } catch { real = null; }   // a zone name the device can't read
  const start = real ? utcStamp(real.start) : floating.start, end = real ? utcStamp(real.end) : floating.end;
  const stampNow = utcStamp(now);
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Off Day Dating//Plans//EN', 'BEGIN:VEVENT',
    `UID:plan-${p.id}@offdaydating.com`, `DTSTAMP:${stampNow}`, `DTSTART:${start}`, `DTEND:${end}`,
    `SUMMARY:${icsText(calTitle(p, otherName))}`, `LOCATION:${icsText(where(p))}`, `DESCRIPTION:${icsText(calDetails)}`,
    'END:VEVENT', 'END:VCALENDAR', '',
  ].map(foldIcsLine).join('\r\n');
}

/** The moment a wall-clock time in a time zone happens (e.g. 19:00 in America/Denver), as a real Date. */
export function zonedInstant(y: number, mo: number, d: number, h: number, mi: number, tz?: string | null): Date {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  if (!tz) return new Date(y, mo - 1, d, h, mi);   // no zone known: the phone's own clock time
  const offset = (t: number) => {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
    const p = Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - t;
  };
  let t = guess - offset(guess);
  t = guess - offset(t);   // second pass settles days when the clocks change
  return new Date(t);
}

/** What the phone's own "new event" screen is filled with (iPhone): title, real start and end, place, note. */
export function planEvent(p: Plan, otherName: string) {
  const { start, end } = planInstants(p);
  return { title: calTitle(p, otherName), startDate: start, endDate: end, location: where(p), notes: calDetails, timeZone: p.city?.timezone ?? undefined };
}
