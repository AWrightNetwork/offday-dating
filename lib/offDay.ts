/** "My perfect off day": the one written prompt every profile has (approved 31 Dec). Shared by web and app.
 *  Required in setup, at least OFF_DAY_MIN characters, editable any time. Members who joined before it was required
 *  keep full access and see a gentle nudge in Me until theirs is written. */
export const OFF_DAY_MIN = 20;

/** Examples shown under the box, to read, not to copy: a member's own words make better openers. Fictional. */
export const OFF_DAY_EXAMPLES = [
  'Sleep till ten, find the diner the locals swear by, then a long walk somewhere I’ve never been.',
  'Record shops, a late lunch and whatever show is on that night, as long as I’m not working it.',
  'Hotel gym, a farmers market, then a nap I’ll pretend was an accident.',
] as const;

export function offDayLength(text: string | null | undefined): number { return (text ?? '').trim().length; }
export function offDayOk(text: string | null | undefined): boolean { return offDayLength(text) >= OFF_DAY_MIN; }

/** The line under the box while someone types. */
export function offDayHint(text: string | null | undefined): string {
  const n = offDayLength(text);
  if (n === 0) return `A sentence or two, at least ${OFF_DAY_MIN} characters. It’s what people read first, and what they’ll message you about.`;
  if (n < OFF_DAY_MIN) { const left = OFF_DAY_MIN - n; return `${left} more character${left === 1 ? '' : 's'} to go.`; }
  return 'Looks good. You can change it any time.';
}

/** Saving the profile editor: a short answer can't be saved, and a written one can be changed but not emptied.
 *  A member who never wrote one (joined before it was required) can still save other changes. */
export function offDaySaveOk(before: string | null | undefined, now: string | null | undefined): boolean {
  const n = offDayLength(now);
  if (n >= OFF_DAY_MIN) return true;
  return n === 0 && !offDayOk(before);
}
