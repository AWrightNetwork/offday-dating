// Group Crossroads dates into city runs: consecutive days in the same city become one stop,
// and each person appears once per run with their best day. No imports, so it unit-tests under Node.

export type RunPerson = {
  id: string; first_name: string; role_title: string | null; their_day: string; photo: string | null;
  match_id: string | null; is_local: boolean; crossings: number; tier: 0 | 1 | 2;
};
export type RunStop = {
  stop_date: string; city_name: string; region: string | null; country: string; my_day: string;
  is_home: boolean; people: RunPerson[];
};
export type PersonInRun = RunPerson & { date: string; my_day: string };
export type CityRun = {
  key: string; city_name: string; region: string | null; country: string; is_home: boolean;
  start: string; end: string; days: { date: string; my_day: string }[]; people: PersonInRun[];
};

const nextDay = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
};

export function cityRuns(stops: RunStop[]): CityRun[] {
  const sorted = [...stops].sort((a, b) => a.stop_date.localeCompare(b.stop_date));
  const runs: CityRun[] = [];
  for (const s of sorted) {
    const last = runs[runs.length - 1];
    const same = last && last.city_name === s.city_name && last.region === s.region && last.country === s.country && nextDay(last.end) === s.stop_date;
    const run: CityRun = same ? last : {
      key: s.stop_date, city_name: s.city_name, region: s.region, country: s.country, is_home: s.is_home,
      start: s.stop_date, end: s.stop_date, days: [], people: [],
    };
    if (!same) runs.push(run);
    run.end = s.stop_date;
    run.days.push({ date: s.stop_date, my_day: s.my_day });
    for (const p of s.people) {
      const i = run.people.findIndex((x) => x.id === p.id);
      const candidate: PersonInRun = { ...p, date: s.stop_date, my_day: s.my_day };
      if (i < 0) run.people.push(candidate);
      else if (p.tier < run.people[i].tier) run.people[i] = candidate; // keep each person's best day
    }
  }
  for (const r of runs) r.people.sort((a, b) => a.tier - b.tier || Number(!!b.match_id) - Number(!!a.match_id) || a.first_name.localeCompare(b.first_name));
  return runs;
}

/** "Fri 25" or "Fri 25 – Sat 26" (month shown when the run crosses one). */
export function runDates(r: Pick<CityRun, 'start' | 'end'>): string {
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const p = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return { m, d, wd: WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] }; };
  const a = p(r.start); const b = p(r.end);
  const f = (x: typeof a) => `${x.wd}, ${MO[x.m - 1]} ${x.d}`;   // one convention everywhere: Sat, Dec 19
  return r.start === r.end ? f(a) : `${f(a)} – ${f(b)}`;
}

/** The route strip's short dates (approved 19 Dec): "Dec 19", "Dec 29–30", "Dec 31–Jan 1". */
export function stripDates(r: Pick<CityRun, 'start' | 'end'>): string {
  const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const p = (iso: string) => { const [, m, d] = iso.split('-').map(Number); return { m, d }; };
  const a = p(r.start), b = p(r.end);
  if (r.start === r.end) return `${MO[a.m - 1]} ${a.d}`;
  return a.m === b.m ? `${MO[a.m - 1]} ${a.d}–${b.d}` : `${MO[a.m - 1]} ${a.d}–${MO[b.m - 1]} ${b.d}`;
}

/** Date ideas show only when you're off that day (approved 19 Dec). */
export function offOn(r: Pick<CityRun, 'days'>, date: string): boolean { return r.days.some((d) => d.date === date && d.my_day === 'off'); }

/** True when someone in the run is off on a day you're off too (the hero's "See who's off with you"). */
export function anyBothOff(r: CityRun): boolean { return r.people.some((p) => p.their_day === 'off' && p.my_day === 'off'); }

/** "Maya and Jordan are off too. Sam lives there." for the hero. */
export function heroLine(r: CityRun): string {
  const both = (p: PersonInRun) => p.their_day === 'off' && p.my_day === 'off';
  const offP = r.people.filter((p) => p.their_day === 'off');
  const off = offP.map((p) => p.first_name);
  const too = offP.every(both);   // "too" only when you're off that day as well (iPhone QA, 19 Dec)
  const locals = r.people.filter((p) => p.is_local && p.their_day !== 'off').map((p) => p.first_name);
  const others = r.people.length - off.length - locals.length;
  const list = (n: string[]) => (n.length <= 2 ? n.join(' and ') : `${n.slice(0, 2).join(', ')} and ${n.length - 2} more`);
  const parts: string[] = [];
  if (off.length) parts.push(`${list(off)} ${off.length === 1 ? 'is' : 'are'} off${too ? ' too' : ''}.`);
  if (locals.length) parts.push(`${list(locals)} ${locals.length === 1 ? 'lives' : 'live'} there.`);
  if (others > 0) parts.push(`${others} more ${others === 1 ? 'is' : 'are'} in town.`);
  return parts.join(' ');
}

/** Crossroads filters. Off days = a day you share a city when you, they or both are off (both off comes first). */
export type RunFilter = 'all' | 'off' | 'matches';
export const FILTER_HINT: Record<RunFilter, string> = {
  all: 'Everyone on your route, on the days you share a city.',
  off: 'Days when you, they or both of you are off. Both off comes first.',
  matches: 'Only people you’ve matched with.',
};
export function filterRuns(runs: CityRun[], f: RunFilter): CityRun[] {
  return runs.map((r) => ({ ...r, people: r.people.filter((p) => f === 'all' || (f === 'off' ? p.tier < 2 : !!p.match_id)) }))
    .filter((r) => r.people.length > 0);
}
