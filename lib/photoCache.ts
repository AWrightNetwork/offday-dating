// No runtime imports: shared by the web, the app and the unit tests.
// Signed photo links are issued for an hour. Keeping them for the session means a photo that was on one screen shows
// at once on the next (same address, so the image cache works) instead of being signed and downloaded again.
// The cache belongs to the signed-in member: clear it on sign-out, so nobody else on the device can reuse a link.
const TTL_MS = 60 * 60 * 1000;          // what the links are issued for
const MARGIN_MS = 10 * 60 * 1000;        // re-sign when less than this is left
const cache = new Map<string, { url: string; until: number }>();

/** Links still good for at least 10 minutes, by storage path. */
export function cachedPhotoUrls(paths: (string | null | undefined)[], now = Date.now()): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of paths) {
    if (!p) continue;
    const hit = cache.get(p);
    if (hit && hit.until - now > MARGIN_MS) out[p] = hit.url;
  }
  return out;
}
/** Paths that need signing (not cached, or about to expire), without duplicates. */
export function photosToSign(paths: (string | null | undefined)[], now = Date.now()): string[] {
  const known = cachedPhotoUrls(paths, now);
  return [...new Set(paths.filter((p): p is string => !!p && !known[p]))];
}
/** Remember links just issued for `ttlMs` (an hour by default). */
export function rememberPhotoUrls(signed: { path: string | null; signedUrl: string | null }[], now = Date.now(), ttlMs = TTL_MS) {
  for (const s of signed) if (s.path && s.signedUrl) cache.set(s.path, { url: s.signedUrl, until: now + ttlMs });
}
export function clearPhotoCache() { cache.clear(); }
