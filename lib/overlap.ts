// One place for how a shared city and date is described, so cards, profiles, Crossroads and chat agree.
// Internal day types stay 'show' | 'off' | 'travel'; members see "work" for 'show'.
// Kept free of imports so the unit tests run directly under Node (same as parseSchedule and safetyText).
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function fmtDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${MONTHS[m - 1]} ${d}`;
}
function localToday(): string {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
}

export type Day = 'show' | 'off' | 'travel' | string;
export type SharedDay = { date: string; city: string; my_day: Day; their_day: Day };

const WORD: Record<string, string> = { show: 'working', travel: 'traveling', off: 'off' };

/** "Both off", or what each of you is doing that day. `on` marks the strongest overlap. */
export function overlapTag(myDay: Day, theirDay: Day): { text: string; on: boolean } {
  if (myDay === 'off' && theirDay === 'off') return { text: 'Both off', on: true };
  if (theirDay === 'off') return { text: `They’re off · you’re ${WORD[myDay] ?? 'busy'}`, on: false };
  if (myDay === 'off') return { text: `You’re off · they’re ${WORD[theirDay] ?? 'busy'}`, on: false };
  if (myDay === theirDay) return { text: myDay === 'travel' ? 'Both traveling' : 'Both working', on: false };
  return { text: `You’re ${WORD[myDay] ?? 'busy'} · they’re ${WORD[theirDay] ?? 'busy'}`, on: false };
}

/** Whole days from today to an ISO date (0 = today). */
export function daysUntil(iso: string, today = localToday()): number {
  const t = (s: string) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((t(iso) - t(today)) / 864e5);
}
export function inDays(n: number): string {
  return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`;
}

/** Card line: "Both off · Denver · Thu, Dec 10 · in 9 days" plus "+2 more" when there are more. */
export function cardOverlap(shared: SharedDay[], today = localToday()): { lead: string; more: number } | null {
  const s = shared[0];
  if (!s) return null;
  const both = s.my_day === 'off' && s.their_day === 'off';
  return { lead: `${both ? 'Both off · ' : ''}${s.city} · ${fmtDate(s.date)} · ${inDays(daysUntil(s.date, today))}`, more: shared.length - 1 };
}

/** The chat header's one line: the next shared day without the countdown, so it fits a phone ("Both off · Denver · Sat, Dec 19"). */
export function chatLead(shared: SharedDay[]): string | null {
  const s = shared[0];
  if (!s) return null;
  return `${s.my_day === 'off' && s.their_day === 'off' ? 'Both off · ' : ''}${s.city} · ${fmtDate(s.date)}`;
}

/** Role line without repeats: "Camera Operator · Camera" becomes "Camera Operator". */
export function roleLine(title: string | null | undefined, category: string | null | undefined): string {
  const t = (title ?? '').trim(); const c = (category ?? '').trim();
  if (!t) return c; if (!c) return t;
  const first = c.toLowerCase().split(/[\s(,]+/)[0];
  return first && t.toLowerCase().includes(first.replace(/s$/, '')) ? t : `${t} · ${c}`;
}

const FULL_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const weekday = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split('-').map(Number); return FULL_DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };

/** The match moment's line (design standard 5): "both off" only when it is true for both of you; otherwise the
 *  actual overlap. Without a known shared day, nothing is claimed. */
export function matchLine(myDay: Day | undefined, theirDay: Day | undefined, city?: string | null, date?: string | null): string {
  if (!city || !date) return 'You can message each other now.';
  const wd = weekday(date);
  if (myDay === 'off' && theirDay === 'off') return `Looks like you’re both off ${wd} in ${city}.`;
  if (myDay && theirDay) {
    const t = overlapTag(myDay, theirDay).text;
    return `You cross paths in ${city} on ${wd}. ${t.charAt(0).toUpperCase()}${t.slice(1)}.`;
  }
  return `You cross paths in ${city} on ${wd}.`;
}

/** Editorial dateline: "SAT, DEC 19 · IN 2 DAYS" (one date convention everywhere: SAT, DEC 19; Aubrey, 19 Dec). */
export function dateline(iso: string, today = localToday()): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${MONTHS[m - 1]} ${d} · ${inDays(daysUntil(iso, today))}`.toUpperCase();
}

/** "Your day in [City]" prompts: the existing plan types, nothing new (design standard 7). */
export const DAY_IDEAS = ['Coffee', 'A walk', 'Food', 'Live music'] as const;
