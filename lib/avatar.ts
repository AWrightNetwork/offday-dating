// The letter shown in a round avatar when there is no photo, or the photo didn't load (web and app).
// First character of the first name, upper-cased; a name starting with an emoji or accent keeps it whole.
export function avatarInitial(name: string | null | undefined): string {
  const first = Array.from((name ?? '').trim())[0];
  return first ? first.toLocaleUpperCase() : '?';
}

// Larger photos (Discover card, profile, Me, Matches; 31 Dec): a photo that failed to load is left out, so the frame
// shows the letter (or the next photo) it already shows when there is no photo, instead of a broken-image icon or an
// empty frame. Failures are kept by link, so a new signed link for the same file is tried again.
export function photoShown(url: string | null | undefined, failed: ReadonlySet<string>): url is string {
  return !!url && !failed.has(url);
}
export function withFailed(failed: ReadonlySet<string>, url: string): ReadonlySet<string> {
  return failed.has(url) ? failed : new Set([...failed, url]);
}
