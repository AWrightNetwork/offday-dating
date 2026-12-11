import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

export const FAILURE_REASONS = ['link_other_browser', 'link_expired', 'link_incomplete', 'wrong_code'] as const;
export type FailureReason = (typeof FAILURE_REASONS)[number];

// Records a failed sign-in for the security alerts. Never throws: sign-in must not break because
// recording failed. The email, if any, is turned into a keyed fingerprint in the database.
export async function recordSigninFailure(reason: FailureReason, email: string | null = null) {
  try {
    const clean = email && email.length <= 320 && /^[^\s@]+@[^\s@]+$/.test(email.trim()) ? email.trim() : null;
    await createAdminClient().rpc('record_signin_failure', { member_email: clean, reason });
  } catch { /* alerting is best effort */ }
}
