// Turns a pasted day sheet, itinerary or routing list into dated stops.
// Pure function (no network, no React) so it can be unit-tested.

export type ParseCity = { id: number; name: string; region: string | null };
export type DayType = 'show' | 'off' | 'travel';
export type ParsedLine = {
  raw: string;
  date: string | null;      // YYYY-MM-DD
  cityId: number | null;
  dayType: DayType;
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

export function parseDate(line: string, today: string): { iso: string; rest: string } | null {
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
      const iso = m[3] ? (valid(fullYear(Number(m[3])), mo, d) ? `${fullYear(Number(m[3]))}-${pad(mo)}-${pad(d)}` : null) : withYear(mo, d, today);
      if (iso) return { iso, rest: line.replace(m[0], ' ') };
    }
  }
  // Dec 4, December 4th, Dec. 4 2026
  if ((m = line.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s+(20\d\d))?/))) {
    const mo = MONTHS[m[1].toLowerCase()];
    if (mo) {
      const d = Number(m[2]);
      const iso = m[3] ? (valid(Number(m[3]), mo, d) ? `${m[3]}-${pad(mo)}-${pad(d)}` : null) : withYear(mo, d, today);
      if (iso) return { iso, rest: line.replace(m[0], ' ') };
    }
  }
  // 4 Dec, 4th December 2026
  if ((m = line.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?\b(?:,?\s+(20\d\d))?/))) {
    const mo = MONTHS[m[2].toLowerCase()];
    if (mo) {
      const d = Number(m[1]);
      const iso = m[3] ? (valid(Number(m[3]), mo, d) ? `${m[3]}-${pad(mo)}-${pad(d)}` : null) : withYear(mo, d, today);
      if (iso) return { iso, rest: line.replace(m[0], ' ') };
    }
  }
  return null;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function matchCity(text: string, cities: ParseCity[]): number | null {
  const lower = ' ' + text.toLowerCase().replace(/[^a-z0-9,. ]+/g, ' ').replace(/\s+/g, ' ') + ' ';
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

export function parseSchedule(text: string, cities: ParseCity[], today: string): ParsedLine[] {
  const out: ParsedLine[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const raw = rawLine.trim();
    if (!raw) continue;
    const dt = parseDate(raw, today);
    if (!dt) continue; // headers, notes and blank lines are skipped
    out.push({ raw, date: dt.iso, cityId: matchCity(dt.rest, cities), dayType: dayTypeOf(dt.rest) });
  }
  // One stop per date: the last line for a date wins (day sheets often repeat a date).
  const byDate = new Map<string, ParsedLine>();
  for (const l of out) byDate.set(l.date!, l);
  return [...byDate.values()].sort((a, b) => a.date!.localeCompare(b.date!));
}
