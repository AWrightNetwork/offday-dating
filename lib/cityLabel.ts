// "Austin, TX", "Toronto, ON", "Paris, France". Shared by the website and the app. No imports.
let regionNames: Intl.DisplayNames | null = null;
function countryName(code: string) {
  try { regionNames ??= new Intl.DisplayNames(['en'], { type: 'region' }); return regionNames.of(code) ?? code; }
  catch { return code; }
}
export const cityLabel = (c: { name: string; region: string | null; country: string }) =>
  `${c.name}, ${c.region && ['US', 'CA', 'AU'].includes(c.country) ? c.region : countryName(c.country)}`;
