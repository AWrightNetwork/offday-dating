// The letter shown in a round avatar when there is no photo, or the photo didn't load (web and app).
// First character of the first name, upper-cased; a name starting with an emoji or accent keeps it whole.
export function avatarInitial(name: string | null | undefined): string {
  const first = Array.from((name ?? '').trim())[0];
  return first ? first.toLocaleUpperCase() : '?';
}
