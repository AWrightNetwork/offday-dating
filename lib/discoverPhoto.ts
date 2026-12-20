// Full-screen Discover (approved 19 Dec): the photo rules and what each photo says, shared by the app and the website.
// Rules: portrait photos (4:5 or taller) fill the screen; square and landscape photos show as a 4:5 card; small
// screens get a shorter caption. No face detection and nothing new stored: the shape comes from the image itself.

/** Portrait (width / height at most 0.8, i.e. 4:5 or taller) fills the screen; anything wider shows as a 4:5 card. */
export function photoFit(width: number, height: number): 'fill' | 'card' {
  if (!width || !height) return 'fill';            // shape not known yet: assume a phone photo
  return width / height <= 0.8 + 1e-6 ? 'fill' : 'card';
}

/** Phones the height of an iPhone SE or shorter get the shorter caption. */
export function isSmallScreen(height: number): boolean { return height < 700; }

/** What the words on each photo say. Photo 1: who they are and their perfect off day. Photo 2: where you cross paths
 *  (prompts take this place once they're approved and built). Later photos: just the name, so the photo leads. */
export type PhotoLayer = 'identity' | 'cross' | 'name';
export function layerFor(index: number, hasShared: boolean): PhotoLayer {
  if (index === 0) return 'identity';
  if (index === 1 && hasShared) return 'cross';
  return 'name';
}

/** Tap zones on the photo: the left 40% goes back, the rest goes forward. Returns the new photo index. */
export function stepPhoto(current: number, count: number, tapX: number, width: number): number {
  if (count <= 1) return 0;
  const back = tapX < width * 0.4;
  return Math.max(0, Math.min(count - 1, current + (back ? -1 : 1)));
}
