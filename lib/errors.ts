import { PAUSED_ACTION, isPausedError } from './pause';

/** The database raises "rate_limited: …", "content_blocked: …" or "account_unavailable: …" with a sentence meant for the member,
 *  and "Off Day is paused …" for an action stopped by the emergency pause. */
export function limitMessage(error: { message?: string; hint?: string | null } | null | undefined): string | null {
  if (isPausedError(error)) return PAUSED_ACTION;
  const m = error?.message ?? '';
  const hit = /(rate_limited|content_blocked|account_unavailable): (.*)$/s.exec(m);
  return hit ? hit[2] : null;
}
