// Conversation starters for an empty chat, and Share My Date text when there's no plan yet.
// No imports, so it unit-tests under Node.

export type StarterDay = { date: string; city: string; my_day: string; their_day: string };

const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const weekday = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };

/** Up to three openers, built from the first date you share and their bio. Never mentions tours or companies. */
export function starters(next: StarterDay | undefined, bio: string | null): string[] {
  const out: string[] = [];
  if (next) {
    const day = weekday(next.date);
    const bothOff = next.my_day === 'off' && next.their_day === 'off';
    if (bothOff) out.push(`We're both off in ${next.city} on ${day}. Any plans yet?`);
    else if (next.their_day === 'off') out.push(`I hear you're off in ${next.city} on ${day}. Got a go-to spot there?`);
    else out.push(`Looks like we're both in ${next.city} on ${day}. Have you been before?`);
    out.push(`What's the one thing you always eat in ${next.city}?`);
  }
  const b = (bio ?? '').trim();
  if (b) {
    const first = b.split(/(?<=[.!?])\s+|\n/)[0].replace(/[.!?]+$/, '').trim();
    if (first.length >= 4 && first.length <= 70) out.push(`"${first}" — tell me more.`);
    else {
      // A longer answer (the usual now it's required, 31 Dec): quote its opening phrase, or ask about it.
      const lead = first.split(/,|\s[—–-]\s|;/)[0].trim();
      out.push(lead.length >= 8 && lead.length <= 50 ? `"${lead}" — tell me more.` : 'Your perfect off day sounds good. What’s the first stop?');
    }
  }
  // Don't ask someone what their perfect off day is when they've written it (31 Dec).
  if (out.length < 3) out.push(b ? "What's your favorite city to have a day off in?" : "What does a perfect off day look like for you?");
  if (out.length < 3) out.push("Where's the best place you've ended up for work?");
  return out.slice(0, 3);
}

/** For Share My Date when there's no accepted plan: the member fills in when and where. */
export function freeShareText(name: string, when: string, where: string): string {
  const w = when.trim(); const p = where.trim();
  return [
    `Heads up: I'm meeting ${name} from Off Day`,
    w ? ` ${w}` : '',
    p ? ` at ${p}` : '',
    '. I’ll text you when I’m home safe. If you can’t reach me, check on me.',
  ].join('');
}
