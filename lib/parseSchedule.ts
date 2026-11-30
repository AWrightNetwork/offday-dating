// Turns a pasted day sheet, itinerary or routing list into dated stops.
// Pure function (no network, no React) so it can be unit-tested.

export type ParseCity = { id: number; name: string; region: string | null };
export type DayType = 'show' | 'off' | 'travel';
export type ParsedLine = {
  raw: string;
  date: string | null;      // YYYY-MM-DD
  cityId: number | null;
  dayType: DayType;
  place: string;            // the location text we read (shown when no city matched)
};

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6,
  jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10,
  nov: 11, november: 11, dec: 12, december: 12,
};

// Common shorthand -> canonical city name. Only used when no full city name is on the line.
const ALIASES: Record<string, string> = {
  nyc: 'New York', brooklyn: 'New York', manhattan: 'New York', queens: 'New York', 'east rutherford': 'New York',
  la: 'Los Angeles', hollywood: 'Los Angeles', inglewood: 'Los Angeles', 'west hollywood': 'Los Angeles',
  sf: 'San Francisco', oakland: 'San Francisco', 'san jose': 'San Francisco',
  vegas: 'Las Vegas', philly: 'Philadelphia', nola: 'New Orleans', atl: 'Atlanta', slc: 'Salt Lake City',
  okc: 'Oklahoma City', kc: 'Kansas City', dc: 'Washington', 'washington dc': 'Washington', 'washington, dc': 'Washington',
  'st paul': 'Minneapolis', 'saint paul': 'Minneapolis', 'fort worth': 'Dallas', arlington: 'Dallas',
  'miami beach': 'Miami', 'daly city': 'San Francisco', 'morrison': 'Denver', 'red rocks': 'Denver',
  bridgeview: 'Chicago', 'saint paul mn': 'Minneapolis', kapolei: 'Honolulu', worcester: 'Boston',
  'huai khwang': 'Bangkok', 'koto city': 'Tokyo', boom: 'Antwerp', 'east rutherford nj': 'New York',
  uncasville: 'Hartford', 'mashantucket': 'Hartford', 'george wa': 'Seattle', 'indio': 'Palm Springs',
  bahamas: 'Nassau', 'st barth': 'Gustavia', 'st barths': 'Gustavia', 'saint barthelemy': 'Gustavia',
  hamptons: 'The Hamptons', southampton: 'The Hamptons', 'east hampton': 'The Hamptons', montauk: 'The Hamptons',
  stateline: 'Lake Tahoe', 'south lake tahoe': 'Lake Tahoe', 'brighton and hove': 'Brighton',
  'ft lauderdale': 'Miami', 'fort lauderdale': 'Miami', tempe: 'Phoenix', glendale: 'Phoenix', scottsdale: 'Phoenix',
};

const pad = (n: number) => String(n).padStart(2, '0');
const valid = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};

/** When no year is given, pick the year that puts the date on or after (today - 7 days). */
function withYear(m: number, d: number, today: string): string | null {
  const [ty] = today.split('-').map(Number);
  const floor = new Date(Date.parse(today + 'T00:00:00Z') - 7 * 864e5).toISOString().slice(0, 10);
  for (const y of [ty, ty + 1]) {
    if (!valid(y, m, d)) continue;
    const iso = `${y}-${pad(m)}-${pad(d)}`;
    if (iso >= floor) return iso;
  }
  return null;
}

function fullYear(y: number) { return y < 100 ? 2000 + y : y; }

type YearCtx = { year: number; lastMonth: number } | null;

/** Year for a month/day with no year on the line. With a document year (from a header like
 *  "2026" or "Jan 1, 2026 – Jan 4, 2027"), rows are read in order and roll over at New Year's. */
function yearFor(m: number, d: number, today: string, ctx: YearCtx): string | null {
  if (!ctx) return withYear(m, d, today);
  if (ctx.lastMonth && m < ctx.lastMonth - 5) ctx.year += 1;
  ctx.lastMonth = m;
  return valid(ctx.year, m, d) ? `${ctx.year}-${pad(m)}-${pad(d)}` : null;
}

export function parseDate(line: string, today: string, ctx: YearCtx = null): { iso: string; rest: string } | null {
  let m: RegExpMatchArray | null;
  // 2026-12-04
  if ((m = line.match(/\b(20\d\d)-(\d{1,2})-(\d{1,2})\b/))) {
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    return valid(y, mo, d) ? { iso: `${y}-${pad(mo)}-${pad(d)}`, rest: line.replace(m[0], ' ') } : null;
  }
  // 12/4, 12/4/26, 12/04/2026 (US month first)
  if ((m = line.match(/\b(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?\b/))) {
    const mo = Number(m[1]), d = Number(m[2]);
    if (mo >= 1 && mo <= 12) {
      const iso = m[3] ? (valid(fullYear(Number(m[3])), mo, d) ? `${fullYear(Number(m[3]))}-${pad(mo)}-${pad(d)}` : null) : yearFor(mo, d, today, ctx);
      if (iso) return { iso, rest: line.replace(m[0], ' ') };
    }
  }
  // Dec 4, December 4th, Dec. 4 2026
  if ((m = line.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s+(20\d\d))?/))) {
    const mo = MONTHS[m[1].toLowerCase()];
    if (mo) {
      const d = Number(m[2]);
      const iso = m[3] ? (valid(Number(m[3]), mo, d) ? `${m[3]}-${pad(mo)}-${pad(d)}` : null) : yearFor(mo, d, today, ctx);
      if (iso) return { iso, rest: line.replace(m[0], ' ') };
    }
  }
  // 4 Dec, 4th December 2026
  if ((m = line.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?\b(?:,?\s+(20\d\d))?/))) {
    const mo = MONTHS[m[2].toLowerCase()];
    if (mo) {
      const d = Number(m[1]);
      const iso = m[3] ? (valid(Number(m[3]), mo, d) ? `${m[3]}-${pad(mo)}-${pad(d)}` : null) : yearFor(mo, d, today, ctx);
      if (iso) return { iso, rest: line.replace(m[0], ' ') };
    }
  }
  return null;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Venues whose names contain another city's name ("Madison Square Garden", "Nassau Coliseum").
const VENUES: Record<string, string> = {
  'madison square garden': 'New York', msg: 'New York', 'nassau coliseum': 'New York', 'ubs arena': 'New York',
  'red rocks': 'Denver', 'the gorge': 'Seattle', 'hollywood bowl': 'Los Angeles', 'santa barbara bowl': 'Los Angeles',
};

export function matchCity(text: string, cities: ParseCity[]): number | null {
  const lower = ' ' + text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9,. ]+/g, ' ').replace(/\s+/g, ' ') + ' ';
  for (const [v, cityName] of Object.entries(VENUES)) {
    if (new RegExp(`(^|[^a-z])${esc(v)}([^a-z]|$)`).test(lower)) {
      const t = cities.find((c) => c.name === cityName); if (t) return t.id;
    }
  }
  // Longest names first so "Kansas City" wins over a shorter overlap.
  const byLen = [...cities].sort((a, b) => b.name.length - a.name.length);
  for (const c of byLen) {
    if (new RegExp(`(^|[^a-z])${esc(c.name.toLowerCase())}([^a-z]|$)`).test(lower)) return c.id;
  }
  const aliasKeys = Object.keys(ALIASES).sort((a, b) => b.length - a.length);
  for (const k of aliasKeys) {
    // Two-letter aliases must be standalone capitals on the original line (so "la" in "Plaza" is ignored).
    const hit = k.length <= 3
      ? new RegExp(`(^|[^A-Za-z])${k.toUpperCase()}([^A-Za-z]|$)`).test(text)
      : new RegExp(`(^|[^a-z])${esc(k)}([^a-z]|$)`).test(lower);
    if (hit) {
      const target = cities.find((c) => c.name === ALIASES[k]);
      if (target) return target.id;
    }
  }
  return null;
}

export function dayTypeOf(text: string): DayType {
  const t = text.toLowerCase();
  if (/\b(day off|off day|dark|off)\b/.test(t)) return 'off';
  if (/\b(travel|drive|driving|fly|flight|bus day|load out only)\b/.test(t)) return 'travel';
  return 'show';
}

const NOISE = /\b(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun|monday|tuesday|wednesday|thursday|friday|saturday|sunday|show|day|days|off|travel|crew|band|dark|headline|hybrid|full|tbc|tba|private|festival)\b/gi;

export function parseSchedule(text: string, cities: ParseCity[], today: string): ParsedLine[] {
  const lines = text.split(/\r?\n/);
  // A year in the first few lines (a header) anchors every date that doesn't carry its own year.
  // (A year inside a full date like 2026-12-07 or 12/7/2026 doesn't count: those lines carry their own.)
  const head = lines.slice(0, 12).join(' ').match(/(?:^|[^\d\-\/.])(20\d\d)(?![\-\/.]\d)/);
  const ctx: YearCtx = head ? { year: Number(head[1]), lastMonth: 0 } : null;
  const out: ParsedLine[] = [];
  for (const rawLine of lines) {
    const raw = rawLine.trim();
    if (!raw) continue;
    const dt = parseDate(raw, today, ctx);
    if (!dt) continue; // headers, notes and blank lines are skipped
    if (parseDate(dt.rest, today)) continue; // a date range ("Jan 1, 2026 – Jan 4, 2027") is a header, not a stop
    const place = dt.rest.replace(NOISE, ' ').replace(/[()\-–—|,:/]+/g, ' ').replace(/\s+/g, ' ').trim();
    const cityId = matchCity(dt.rest, cities);
    if (!cityId && !/[A-Za-z]{2,}/.test(place)) continue; // an empty day or a travel day with no place
    out.push({ raw, date: dt.iso, cityId, dayType: dayTypeOf(dt.rest), place });
  }
  // One stop per date: a line with a city beats one without; otherwise the last line wins.
  const byDate = new Map<string, ParsedLine>();
  for (const l of out) {
    const prev = byDate.get(l.date!);
    if (!prev || l.cityId || !prev.cityId) byDate.set(l.date!, l);
  }
  return [...byDate.values()].sort((a, b) => a.date!.localeCompare(b.date!));
}
