// The cache name for a member photo (performance audit, 20 Dec). Photo links are signed and change every session,
// so caching by link downloaded every photo again after each restart. The file path inside the link is stable, and
// each upload gets a new random file name (never written over), so a changed photo always gets a new name: the cache
// can never show a stale photo.
export function photoCacheKey(uri: string | null | undefined): string | undefined {
  if (!uri) return undefined;
  const m = /\/storage\/v1\/object\/(?:sign|public|authenticated)\/([^?#]+)/.exec(uri);
  return m ? decodeURIComponent(m[1]) : uri.split(/[?#]/)[0];
}
