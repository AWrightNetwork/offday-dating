// Stops are calendar dates in the city's own time zone. Format them as dates, never as instants,
// so "2026-03-14" reads as Mar 14 everywhere.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function fmtDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${DAYS[wd]}, ${MONTHS[m - 1]} ${d}`;
}

export function localToday(): string {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
}

/** The date of a moment (a timestamp like ended_at) on this device's calendar, as YYYY-MM-DD.
 *  Never slice the timestamp: that is the UTC date, a day late on a US evening. */
export function localDateOf(ts: string): string {
  const n = new Date(ts);
  if (Number.isNaN(n.getTime())) return ts.slice(0, 10);
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
}

export const DAY_LABEL: Record<string, string> = { off: 'Off day', show: 'Work day', travel: 'Travel day' };
/** The day page's dateline status, the same on web and app: "YOU’RE OFF", "YOU’RE WORKING", "YOU’RE TRAVELING"
 *  (the day-type labels read wrongly here: "YOU’RE WORK DAY", defect W-COPY1). */
export function youreLine(dayType: string): string {
  const w: Record<string, string> = { off: 'OFF', show: 'WORKING', travel: 'TRAVELING' };
  return w[dayType] ? `YOU’RE ${w[dayType]}` : '';
}

export type Shared = { date: string; city: string; my_day: string; their_day: string };

export type Card = {
  id: string; first_name: string; age: number; role_title: string | null; role_category: string | null;
  home_city: string | null; bio: string | null; mode: 'date' | 'crew' | 'both'; verified: boolean;
  photo_paths: string[]; shared: Shared[]; match_id?: string | null;
};

/** A date split for a calendar-style block: { dow: 'SAT', day: '19' }. */
export function dayParts(iso: string): { dow: string; day: string } {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return { dow: DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()].toUpperCase(), day: String(d) };
}
