// Like with a note (PRIVATE PROTOTYPE, 1 Jan 2027). Shared by web and app. No imports, so it unit-tests under Node.
export const NOTE_MAX = 140;
export type IncomingNote = { liker_id: string; note: string; note_day: string | null; note_city: string | null; sent_at: string };

/** A quick local check before sending; the database applies the real rules (filters, contact details, limits). */
export function noteReady(text: string): boolean { const n = text.trim().length; return n >= 2 && n <= NOTE_MAX; }

/** Catches the obvious contact swap before it's sent, so the member isn't surprised by a refusal. */
export function looksLikeContact(text: string): boolean {
  const t = text.replace(/[\s().-]/g, '');
  return /\d{10,13}/.test(t) || /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(text) || /(cash ?app|venmo|zelle|telegram|whats ?app|snap ?chat|insta(gram)?\b|ig:)/i.test(text);
}

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function shortDay(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number); const dt = new Date(Date.UTC(y, m - 1, d));
  return `${WD[dt.getUTCDay()]}, ${MO[m - 1]} ${d}`;
}
/** "About Sat, Jan 9 in Denver" under a note, when it names a day you share. */
export function noteDayLine(n: Pick<IncomingNote, 'note_day' | 'note_city'>): string | null {
  return n.note_day && n.note_city ? `About ${shortDay(n.note_day)} in ${n.note_city}` : null;
}

/** People who sent you a note come first in Discover, in the order the notes arrived; everyone else keeps their place. */
export function notesFirst<T extends { id: string }>(cards: T[], notes: IncomingNote[]): T[] {
  const order = new Map(notes.map((n, i) => [n.liker_id, i]));
  return [...cards].sort((a, b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity));
}
