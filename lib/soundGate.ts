// One rule for when a sound may play, shared by the website (lib/feedback.ts) and the app (mobile/src/lib/feedback.ts).
// Approved motion spec (1 Dec 2026): never two sounds within a second. Exception (Aubrey, 19 Dec): the match's Glass
// chime always plays when Sounds are on. The Try buttons in settings (`force`) always play. Every sound that plays
// starts the gap (as the app has done since 1 Dec).
export const SOUND_GAP_MS = 1000;

export type SoundGate = { allow: (ev: string, force?: boolean, now?: number) => boolean };

export function makeSoundGate(gap = SOUND_GAP_MS): SoundGate {
  let last = -Infinity;
  return {
    allow(ev, force = false, now = Date.now()) {
      if (!force && ev !== 'match' && now - last < gap) return false;
      last = now;
      return true;
    },
  };
}
