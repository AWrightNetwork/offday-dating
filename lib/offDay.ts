/** "My perfect off day": the one written prompt every profile has (approved 31 Dec). Shared by web and app.
 *  Required in setup, at least OFF_DAY_MIN characters, editable any time. Members who joined before it was required
 *  keep full access and see a gentle nudge in Me until theirs is written. */
export const OFF_DAY_MIN = 20;

/** Examples shown under the box, to read, not to copy: a member's own words make better openers. Fictional. */
export const OFF_DAY_EXAMPLES = [
  'Sleep till ten, find the diner the locals swear by, then a long walk somewhere I’ve never been.',
  'Up early for a trail run, the biggest breakfast in town, then an afternoon of doing absolutely nothing.',
  'A museum nobody’s heard of, a secondhand bookshop and dinner somewhere I had to book weeks ahead.',
  'Room service, a long bath and a video call with my kids before the next flight.',
  'Find a pickup game or a climbing gym, then wings and whatever game is on.',
  'Record shops, a late lunch and somebody else’s show, as long as I’m not working it.',
] as const;
/** Three at a time, so the screen stays short; "More ideas" shows the next three. */
export function offDayExamples(page: number): string[] {
  const n = OFF_DAY_EXAMPLES.length, start = ((page % 2) + 2) % 2 * 3;
  return [0, 1, 2].map((i) => OFF_DAY_EXAMPLES[(start + i) % n]);
}

/** The box's limit for new answers. Longer answers written before stay, shown smaller. */
export const OFF_DAY_MAX = 300;

/** Type size for the answer on a full profile, so a long one doesn't swamp the page (31 Dec). [size, lineHeight] */
export function offDayQuoteSize(text: string | null | undefined): [number, number] {
  const n = offDayLength(text);
  return n <= 110 ? [27, 35] : n <= 200 ? [23, 31] : [20, 28];
}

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
