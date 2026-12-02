// Swipe physics shared by the Discover deck. No imports, so it unit-tests under Node.
export const FLICK_SPEED = 0.65;   // px per ms: a quick flick counts even if it's short
export const COMMIT_SHARE = 0.35;  // or drag past 35% of the card width
export const RESIST_FROM = 0.4;    // past 40% of the width the card follows the finger at half speed
export const TILT_DIVISOR = 40;    // degrees of tilt = dx / 40 (half the old tilt)
export const UNDO_FOR_MS = 5000;   // a pass can be undone free for 5 seconds

/** Where the card is drawn for a finger at dx, with resistance past 40% of the width. */
export function follow(dx: number, width: number): number {
  const edge = width * RESIST_FROM;
  const a = Math.abs(dx);
  return a <= edge ? dx : Math.sign(dx) * (edge + (a - edge) * 0.5);
}

/** What a released drag means: like, pass or spring back. `speed` is px/ms, signed like dx. */
export function verdict(dx: number, speed: number, width: number): 'like' | 'pass' | null {
  const far = Math.abs(dx) > width * COMMIT_SHARE;
  const flick = Math.abs(speed) > FLICK_SPEED && Math.sign(speed) === Math.sign(dx) && Math.abs(dx) > 24;
  if (!far && !flick) return null;
  return dx > 0 ? 'like' : 'pass';
}

export const tilt = (dx: number) => dx / TILT_DIVISOR;
