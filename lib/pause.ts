// Emergency pause (29 Dec 2026): the words members see, and how web and app read the pause. One file for both, so the
// banner, the disabled buttons and the error after a refused action always say the same thing.

export const PAUSE_DEFAULT_MIDDLE = 'Your matches, messages and plans are safe.';

/** The banner on every screen. Admins can replace the middle sentence with their own short message. */
export function pauseBanner(memberMessage?: string | null): string {
  const middle = memberMessage?.trim() || PAUSE_DEFAULT_MIDDLE;
  return `Off Day is paused for a moment. ${middle} You can still report, block and manage your account.`;
}

/** Beside a button for an action that stops while paused, and after the database refuses one. */
export const PAUSED_ACTION = 'Off Day is paused for a moment. You can still report, block and manage your account.';

/** Discover's end of the deck while paused (it shows nobody), instead of "You've seen everyone" and Add travel dates. */
export const PAUSED_DISCOVER_TITLE = 'Discover is paused for a moment';

/** The database refuses a stopped action with this sentence (and hint "paused"), from a function or a direct write. */
export function isPausedError(error: { message?: string; hint?: string | null } | null | undefined): boolean {
  if (!error) return false;
  return error.hint === 'paused' || /Off Day is paused/.test(error.message ?? '');
}

export type PauseState = { paused: boolean; memberMessage: string | null };
export const NOT_PAUSED: PauseState = { paused: false, memberMessage: null };

/** app_pause_state() answers one row. Before the database change is live the function doesn't exist: not paused. */
export function readPauseState(data: unknown, error: unknown): PauseState {
  if (error || !Array.isArray(data) || !data[0]) return NOT_PAUSED;
  const row = data[0] as { paused?: unknown; member_message?: unknown };
  return { paused: row.paused === true, memberMessage: typeof row.member_message === 'string' ? row.member_message : null };
}

/** How often an open screen checks again (and on returning to the app or tab). */
export const PAUSE_POLL_MS = 60_000;

/** Member notifications are held while paused; admin alerts and urgent reports still go out. */
export const ALWAYS_PUSHED = ['admin_alert', 'urgent_report'] as const;
export function pushHeldByPause(kind: string, state: PauseState): boolean {
  return state.paused && !(ALWAYS_PUSHED as readonly string[]).includes(kind);
}
