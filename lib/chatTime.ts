// No runtime imports: shared by the web, the app and the unit tests.
// Times in a conversation, in the reader's own time zone: a day divider when the day changes ("Today",
// "Yesterday", "Sat, Dec 19") and a small time under the last message before a pause of 10 minutes or more.
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const RUN_MS = 10 * 60 * 1000;

function parts(iso: string, timeZone?: string) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit' });
  const p = Object.fromEntries(f.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`, wd: p.weekday, m: Number(p.month), d: Number(p.day),
    time: `${p.hour}:${p.minute} ${p.dayPeriod ?? ''}`.trim() };
}
const dayDiff = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);

/** "Today", "Yesterday", or "Sat, Dec 19" (the app's one date convention). */
export function chatDay(iso: string, now = new Date(), timeZone?: string): string {
  const x = parts(iso, timeZone), today = parts(now.toISOString(), timeZone).day;
  const diff = dayDiff(today, x.day);
  return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : `${DAYS.indexOf(x.wd) >= 0 ? x.wd : DAYS[new Date(x.day).getUTCDay()]}, ${MONTHS[x.m - 1]} ${x.d}`;
}
export const chatTime = (iso: string, timeZone?: string) => parts(iso, timeZone).time;

type Item = { at: string; from?: string | null };
/** For each item in time order: the day divider to show before it, and whether to show its time under it. */
export function chatStamps(items: Item[], now = new Date(), timeZone?: string): { day: string | null; time: string | null }[] {
  return items.map((it, i) => {
    const prev = items[i - 1];
    const next = items.slice(i + 1).find((x) => x.from);   // the next message; plan cards don't break a run
    const day = !prev || parts(prev.at, timeZone).day !== parts(it.at, timeZone).day ? chatDay(it.at, now, timeZone) : null;
    const endsRun = !next || Date.parse(next.at) - Date.parse(it.at) > RUN_MS || parts(next.at, timeZone).day !== parts(it.at, timeZone).day;
    return { day, time: it.from && endsRun ? chatTime(it.at, timeZone) : null };
  });
}
