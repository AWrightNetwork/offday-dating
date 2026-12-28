// Cookie-signed POSTs (account deletion, Admin's city import) must come from our own pages. SameSite cookies already
// stop most cross-site requests; this is the second lock. No imports, so it unit-tests under Node.
//
// Refused: an Origin from another host, an Origin of "null" (sandboxed frames, some redirects) or one that isn't a URL
// (before 28 Dec these threw and answered 500 instead of 403), and, when a browser sends no Origin, Sec-Fetch-Site
// "cross-site". A request with neither header (a script, curl) is allowed through: it carries no member's cookie unless
// the member sends it themselves, and the route still checks who is signed in.
export function crossSite(headers: { get(name: string): string | null }, requestUrl: string): boolean {
  const origin = headers.get('origin');
  if (origin !== null) {
    let host: string;
    try { host = new URL(origin).host; } catch { return true; }
    if (!host) return true;
    try { return host !== new URL(requestUrl).host; } catch { return true; }
  }
  return headers.get('sec-fetch-site') === 'cross-site';
}
