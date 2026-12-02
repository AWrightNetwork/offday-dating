// Reduced motion: the phone's setting, or Off Day's own switch in Me (stored on this device only).
export const MOTION_KEY = 'od-motion';

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  if (document.documentElement.dataset.motion === 'reduced') return true;
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

export function setAppReducedMotion(on: boolean) {
  try { if (on) localStorage.setItem(MOTION_KEY, 'reduced'); else localStorage.removeItem(MOTION_KEY); } catch { /* private mode */ }
  if (on) document.documentElement.dataset.motion = 'reduced'; else delete document.documentElement.dataset.motion;
}

/** Runs before first paint (inlined in the layout), so a reduced-motion choice never flashes an animation. */
export const MOTION_BOOT = `try{if(localStorage.getItem('${MOTION_KEY}')==='reduced')document.documentElement.dataset.motion='reduced'}catch(e){}`;

/** The like heart pops once (240 ms). Skipped under reduced motion. */
export function popHeart(el: Element | null | undefined) {
  if (!el || prefersReducedMotion() || !('animate' in el)) return;
  (el as HTMLElement).animate([{ transform: 'scale(1)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }],
    { duration: 240, easing: 'cubic-bezier(.2,0,0,1)' });
}

// Where a tap opened a detail page from (viewport y), kept for one second.
let origin: { y: number; at: number } | null = null;
export function markOrigin(el: Element | null | undefined) {
  if (!el) return; const r = el.getBoundingClientRect();
  origin = { y: r.top + r.height / 2, at: Date.now() };
}
export function takeOrigin(): { y: number } | null {
  const o = origin; origin = null;
  return o && Date.now() - o.at < 1000 ? { y: o.y } : null;
}
