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
