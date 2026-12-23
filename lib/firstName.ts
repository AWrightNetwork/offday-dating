// First name only (Aubrey, 23 Dec): the field asks for a first name, says only the first name is shown, and gently
// prompts when someone types more than one word. It never blocks or rewrites a name: two-part first names
// (Mary Kate, Jean Luc) are fine, and existing members only see the prompt when they next edit.
export const FIRST_NAME_HINT = 'Only your first name is shown';
export const FIRST_NAME_PROMPT = 'That looks like more than one name. Members see this exactly as typed, so we suggest your first name only. A two-part first name is fine.';

/** True when the name has more than one word, after trimming. Hyphenated names count as one word. */
export function looksLikeSeveralNames(name: string): boolean {
  return name.trim().split(/\s+/).filter(Boolean).length > 1;
}
