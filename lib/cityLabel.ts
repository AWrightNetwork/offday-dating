// "Austin, TX", "Toronto, ON", "Paris, France". Shared by the website and the app. No imports.
let regionNames: Intl.DisplayNames | null = null;
function countryName(code: string) {
  try { regionNames ??= new Intl.DisplayNames(['en'], { type: 'region' }); return regionNames.of(code) ?? code; }
  catch { return code; }
}
type City = { name: string; region: string | null; country: string };
/** The state or province for the US and Canada, otherwise the country's name ("TX", "ON", "United Kingdom"): Crossroads'
 *  line under each city, the same on web and app (31 Dec: the app showed a bare "GB"). */
export const regionLine = (r: { region: string | null; country: string }) =>
  r.country === 'US' || r.country === 'CA' ? r.region ?? r.country : countryName(r.country);
export const cityLabel = (c: City) =>
  `${c.name}, ${c.region && ['US', 'CA', 'AU'].includes(c.country) ? c.region : countryName(c.country)}`;

/** Where a plan is, for Directions, Get a ride, Share My Date and calendars: "Crema, Portland, ME".
 *  The city always carries its state or country, because many names repeat (Portland ME and OR, Paris and Paris TX,
 *  London and London ON): a bare "Crema, Portland" sent Directions and rides to whichever one the map guessed.
 *  A place that already ends with the city's name gets only the state or country added ("Ball Arena, Denver, CO"). */
export function placeLine(place: string, city?: City | null) {
  const p = place.trim();
  if (!city) return p;
  const label = city.country ? cityLabel(city) : city.name;   // a city row always has a country; never print "undefined"
  if (!p) return label;
  return p.toLowerCase().endsWith(city.name.toLowerCase()) && (p.length === city.name.length || /[\s,]/.test(p[p.length - city.name.length - 1]))
    ? p + label.slice(city.name.length)
    : `${p}, ${label}`;
}
