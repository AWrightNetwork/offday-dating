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
