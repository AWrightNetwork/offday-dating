// Pure rules for notifications on a phone that more than one member may use (31 Dec). Kept apart from push.ts so the
// shared-phone cases can be tested in node, without a phone.

/** Finish turning notifications on after the phone's settings allowed them? Only for the member who asked on this
 *  phone, only when the phone allows them, and only if they aren't already on. */
export function shouldFinishPush(x: { wanted: string | null; token: string | null; uid: string | null; granted: boolean }): boolean {
  return !!x.wanted && !x.token && !!x.uid && x.uid === x.wanted && x.granted;
}

/** On a sign-in, release this phone from anyone else's notifications? Whenever the phone could show them (allowed
 *  in its settings), whoever signs in: a sign-out made offline may have left the last member's link behind. */
export function shouldReleasePhone(x: { uid: string | null; granted: boolean }): boolean {
  return !!x.uid && x.granted;
}

/** The notification ask's "Not now", stored as "<user id>:<ISO date>". Older values (a bare date) and other members'
 *  answers don't count, so each member on a shared phone gets asked once. */
export function askDismissValue(uid: string, at: Date): string { return `${uid}:${at.toISOString()}`; }
export function askDismissedFor(saved: string | null, uid: string | null): boolean {
  if (!saved || !uid) return false;
  const i = saved.indexOf(':');
  return i > 0 && saved.slice(0, i) === uid;
}

/** The member said yes on this phone and the phone allows notifications, but registration hasn't gone through yet
 *  (1 Jan 2027: build 19 against a backend without the phone-registration function). Only for the member who asked,
 *  so on a shared phone the next person is still asked normally. */
export function pushWaiting({ granted, token, wanted, uid }: { granted: boolean; token: string | null; wanted: string | null; uid: string | null }): boolean {
  return granted && !token && !!uid && wanted === uid;
}
