/** The database raises "rate_limited: …" or "content_blocked: …" with a sentence meant for the member. */
export function limitMessage(error: { message?: string } | null | undefined): string | null {
  const m = error?.message ?? '';
  const hit = /(rate_limited|content_blocked): (.*)$/s.exec(m);
  return hit ? hit[2] : null;
}
