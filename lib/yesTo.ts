// "Say yes to" (approved for development 1 Jan 2027; the list is a DRAFT until Aubrey locks it). Shared by web and app.
// Up to five quick picks of things a member would happily do on an off day. Optional, editable, no typing. Where two
// people share a pick it becomes something to suggest, at three honest levels (Aubrey, 1 Jan): same city and day,
// same city on different dates (dates shown), or the pick alone with no travel implied. Never manufactured.
// Keys are stored; labels live here. The database keeps the same keys in public.yes_to_options.
export const YES_MAX = 5;
export type YesGroup = 'Food and coffee' | 'Evenings out' | 'Outdoors and moving' | 'Curious and cultural' | 'Road life';
export const YES_TO: { key: string; label: string; group: YesGroup }[] = [
  { key: 'tacos', label: 'Tacos wherever we are', group: 'Food and coffee' },
  { key: 'local_diner', label: 'The diner the locals swear by', group: 'Food and coffee' },
  { key: 'late_food', label: 'Late-night food after the show', group: 'Food and coffee' },
  { key: 'coffee_crawl', label: 'A coffee crawl', group: 'Food and coffee' },
  { key: 'farmers_market', label: 'A farmers market', group: 'Food and coffee' },
  { key: 'street_food', label: 'Street food', group: 'Food and coffee' },
  { key: 'long_brunch', label: 'Brunch that runs long', group: 'Food and coffee' },
  { key: 'cant_get_home', label: 'Something I can’t get at home', group: 'Food and coffee' },
  { key: 'tea_house', label: 'A tea house', group: 'Food and coffee' },
  { key: 'show_as_fan', label: 'A show, as a fan', group: 'Evenings out' },
  { key: 'jazz_club', label: 'A jazz club', group: 'Evenings out' },
  { key: 'comedy', label: 'Comedy night', group: 'Evenings out' },
  { key: 'karaoke', label: 'Karaoke', group: 'Evenings out' },
  { key: 'open_mic', label: 'An open mic', group: 'Evenings out' },
  { key: 'mocktails', label: 'Mocktails somewhere good', group: 'Evenings out' },
  { key: 'alcohol_free_night', label: 'An alcohol-free night out', group: 'Evenings out' },
  { key: 'sunrise_hike', label: 'A sunrise hike', group: 'Outdoors and moving' },
  { key: 'sunset_high', label: 'Sunset somewhere high', group: 'Outdoors and moving' },
  { key: 'long_walk', label: 'A long walk, no plan', group: 'Outdoors and moving' },
  { key: 'bikes', label: 'Renting bikes', group: 'Outdoors and moving' },
  { key: 'climbing', label: 'A climbing gym', group: 'Outdoors and moving' },
  { key: 'new_city_gym', label: 'Finding a gym in a new city', group: 'Outdoors and moving' },
  { key: 'yoga', label: 'A yoga class', group: 'Outdoors and moving' },
  { key: 'pickup_game', label: 'A pickup game', group: 'Outdoors and moving' },
  { key: 'beach_lake', label: 'A beach or lake day', group: 'Outdoors and moving' },
  { key: 'museums', label: 'Museums', group: 'Curious and cultural' },
  { key: 'record_shops', label: 'Record shops', group: 'Curious and cultural' },
  { key: 'bookshops', label: 'Bookshops', group: 'Curious and cultural' },
  { key: 'vintage', label: 'Vintage and thrift', group: 'Curious and cultural' },
  { key: 'architecture', label: 'An architecture walk', group: 'Curious and cultural' },
  { key: 'matinee', label: 'A matinee', group: 'Curious and cultural' },
  { key: 'live_sports', label: 'Live sports', group: 'Curious and cultural' },
  { key: 'laundromat_coffee', label: 'Laundromat and a coffee', group: 'Road life' },
  { key: 'city_not_venue', label: 'Seeing the city, not just the venue', group: 'Road life' },
  { key: 'lost_on_purpose', label: 'Getting lost on purpose', group: 'Road life' },
  { key: 'day_trip', label: 'A day trip out of town', group: 'Road life' },
  { key: 'tourist_day', label: 'Tourist for a day', group: 'Road life' },
  { key: 'nap_late_plan', label: 'A long nap, then a late plan', group: 'Road life' },
  { key: 'spa_sauna', label: 'A spa or sauna', group: 'Road life' },
  { key: 'picnic', label: 'A park and a picnic', group: 'Road life' },
];
const BY_KEY = new Map(YES_TO.map((x) => [x.key, x]));
export const yesLabel = (k: string) => BY_KEY.get(k)?.label ?? null;

/** Picks both people made, in the list's order. Unknown or retired keys are ignored. */
export function sharedYes(a: string[] | null | undefined, b: string[] | null | undefined): string[] {
  const other = new Set(b ?? []);
  return YES_TO.filter((x) => (a ?? []).includes(x.key) && other.has(x.key)).map((x) => x.key);
}

/** The Crossroads idea line: one line, only when it's true. Level 1 names the day; level 2 names both dates;
 *  level 3 names no travel at all. null when there's nothing shared, so nothing is padded. */
export type Overlap = { level: 'same_day'; city: string; day: string } | { level: 'same_city'; city: string; mine: string; theirs: string } | { level: 'none' };
export function ideaLine(shared: string[], o: Overlap): string | null {
  const first = shared.map(yesLabel).filter(Boolean)[0];
  if (!first) return null;
  const what = first.charAt(0).toLowerCase() + first.slice(1);
  const more = shared.length > 1 ? ` and ${shared.length - 1} more` : '';
  if (o.level === 'same_day') return `You’d both say yes to ${what}${more}, ${o.day} in ${o.city}.`;
  if (o.level === 'same_city') return `You’d both say yes to ${what}${more}. You’re in ${o.city} ${o.mine}; they’re there ${o.theirs}.`;
  return `You’d both say yes to ${what}${more}.`;
}

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Sat, Jan 9" from an ISO date, without time zone drift. */
export function dayShort(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${MO[m - 1]} ${d}`;
}
/** Crossroads rows are same city and same day by definition (level 1). */
export function crossroadsIdea(shared: string[] | undefined, city: string, date: string): string | null {
  return shared?.length ? ideaLine(shared, { level: 'same_day', city, day: dayShort(date) }) : null;
}

/** Pre-filled plan (approved for development 1 Jan): the plan type closest to a shared pick. Anything without a close
 *  match is "Something else", with the pick as the sender's editable note. Never picks a time or a place. */
const KIND_FOR: Record<string, 'coffee' | 'food' | 'walk' | 'show' | 'other'> = {
  coffee_crawl: 'coffee', tea_house: 'coffee',
  tacos: 'food', local_diner: 'food', late_food: 'food', street_food: 'food', long_brunch: 'food', cant_get_home: 'food', farmers_market: 'food',
  show_as_fan: 'show', jazz_club: 'show', comedy: 'show', open_mic: 'show', matinee: 'show',
  long_walk: 'walk', architecture: 'walk', lost_on_purpose: 'walk', city_not_venue: 'walk', tourist_day: 'walk',
};
export function planIdea(key: string): { kind: 'coffee' | 'food' | 'walk' | 'show' | 'other'; note: string } | null {
  const label = yesLabel(key);
  return label ? { kind: KIND_FOR[key] ?? 'other', note: label } : null;
}
