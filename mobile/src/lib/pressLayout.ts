// When should a button's drawn shape grow to fill the button? (shared by Press; pure so it can be tested in node)
//
// A full-width or flex button (width '100%', flex 1, alignSelf stretch) fills the space it is given, so its
// background grows with it. A button with a fixed height is a fixed shape: a round 44 × 44 Like or Message
// button must stay round even beside a taller row. Growing it there stretched the Crossroads Like button into
// a tall capsule the height of the person row (31 Dec, Android journey screenshot 08-crossroads).
export function shouldGrowInner(outer: Record<string, unknown>, inner: Record<string, unknown>): boolean {
  if (inner.height !== undefined) return false;
  return outer.flex !== undefined || outer.width !== undefined || outer.alignSelf === 'stretch';
}
