// The emergency number for a city's country (cities.country is an ISO 3166-1 alpha-2 code). 112 works across the EU
// and on most GSM phones worldwide, so it is the fallback. Shared by the web and the app.
const NUMBERS: Record<string, string> = {
  US: '911', CA: '911', MX: '911', PR: '911', GU: '911', VI: '911', AS: '911', MP: '911',
  GB: '999', IE: '112', AU: '000', NZ: '111', JP: '110', KR: '112', CN: '110', HK: '999', SG: '999', MY: '999',
  IN: '112', ZA: '10111', BR: '190', AR: '911', CL: '133', CO: '123', PH: '911', TH: '191', AE: '999', IL: '100',
};
export function emergencyNumber(country?: string | null): string {
  return NUMBERS[(country ?? '').toUpperCase()] ?? '112';
}

// Countries where 112 is the official emergency number (EU and EEA, plus Switzerland), so the fallback is right there too.
const OFFICIAL_112 = new Set(['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL',
  'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO', 'CH']);

/** The safety menu's danger line, the same on web and app. With the member's stop for today it names that city's number;
 *  without one (or in a country we have no number for) it falls back to the general line rather than guess. */
export function dangerLine(today?: { name: string; country: string | null } | null): string {
  const c = (today?.country ?? '').toUpperCase();
  if (!today?.name || !(c in NUMBERS || OFFICIAL_112.has(c))) return 'If you’re in danger right now, call your local emergency number (911 in the US).';
  return `If you’re in danger right now, call ${emergencyNumber(c)}, the emergency number in ${today.name}.`;
}
