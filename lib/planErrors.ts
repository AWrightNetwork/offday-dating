// No imports: shared by the web, the app and the unit tests.
/** What to show when answering a plan fails: the database's own reason when it is one people can act on. */
export function respondError(message: string | undefined): string {
  const m = message ?? '';
  if (/day has passed/i.test(m)) return 'That day has passed.';
  if (/no longer in the same city/i.test(m)) return 'You’re no longer in the same city that day. Suggest another time.';
  if (/not available/i.test(m)) return 'This chat has ended.';
  return 'That did not save. Try again.';
}
