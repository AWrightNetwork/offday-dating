// What makes a chat "unread" (Messages dots, the tab badge, the app icon number). No runtime imports, so it
// unit-tests under Node and the app and the website share it.
//
// A "Did you meet?" check-in stays unread in the database until it is answered (mark_match_read leaves it, on
// purpose, so the question isn't lost). It is a question on the plan card, not something new to read: counting it
// left a dot on a chat for up to 14 days after an accepted plan, even when your own message was the last one, and
// after 14 days the question can no longer be answered, so the dot never went away (iPhone QA #21, 20 Dec).

/** Notification kinds that never make a chat unread. */
export const NOT_UNREAD_KINDS = ['checkin'] as const;

export type UnreadRow = { match_id: string | null; kind: string };

/** The chats with something new to read, from the member's unread notifications (read_at is null). */
export function unreadChats(rows: readonly UnreadRow[] | null | undefined): Set<string> {
  const out = new Set<string>();
  for (const r of rows ?? []) {
    if (r.match_id && !(NOT_UNREAD_KINDS as readonly string[]).includes(r.kind)) out.add(r.match_id);
  }
  return out;
}
