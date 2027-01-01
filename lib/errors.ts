/** The database raises "rate_limited: …", "content_blocked: …" or "account_unavailable: …" with a sentence meant for the member. */
export function limitMessage(error: { message?: string } | null | undefined): string | null {
  const m = error?.message ?? '';
  const hit = /(rate_limited|content_blocked|account_unavailable|note_invalid|note_already): (.*)$/s.exec(m);
  return hit ? hit[2] : null;
}
