// Where the guided setup keeps the member's current step on this device (web: localStorage, app: AsyncStorage).
// The waiting screen reads it to send someone who left part-way back to the step they were on.
//
// The saved value names its member ("<user id>:<step>"). A shared phone or browser can sign in a second account;
// without the owner, that account was taken into the first one's setup (an approved member sent back through the
// steps). A value without an owner, or with someone else's, reads as "not mid-setup". Signing out keeps it, so the
// same member can sign back in and carry on where they left off.
export const ONBOARDING_STEP_KEY = 'od-onboarding-step';

/** The value to save for this member at this step. */
export function stepValue(uid: string, step: number): string {
  return `${uid}:${step}`;
}

/** The saved step for this member, or NaN when nothing is saved for them on this device. */
export function savedStep(raw: string | null | undefined, uid: string | null | undefined): number {
  if (!raw || !uid) return NaN;
  const i = raw.lastIndexOf(':');
  if (i <= 0 || raw.slice(0, i) !== uid) return NaN;
  const tail = raw.slice(i + 1);
  return /^\d{1,2}$/.test(tail) ? Number(tail) : NaN;
}
