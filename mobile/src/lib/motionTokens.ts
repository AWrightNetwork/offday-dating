// Motion language (approved 1 Dec 2026, "Off Day Interaction, Motion & Feedback Review"). Native copy of the web
// tokens in app/styles/motion.css; tests/unit/nativeMotion.test.ts fails if the two ever differ. No imports.
export const T_INSTANT = 90;   // press feedback
export const T_QUICK = 160;    // tab changes, fades, toggles
export const T_MOVE = 260;     // profiles, sheets, cards leaving the deck
export const T_MOMENT = 900;   // the match only
export const T_REDUCED_FADE = 120; // reduced motion: every slide, scale, tilt and draw becomes a fade this long or shorter
export const EASE_ENTER = [0.05, 0.7, 0.1, 1] as const;
export const EASE_MOVE = [0.2, 0, 0, 1] as const;
export const EASE_EXIT = [0.3, 0, 0.8, 0.15] as const;
export const PRESS_SCALE = 0.96;      // every button shrinks 4% the instant it's touched
export const REDUCED_PRESS_DIM = 0.92; // reduced motion: a slight darkening instead
export const SHAKE_PX = 5;            // failure shake
export const SHAKE_MS = 320;
export const MIN_TAP = 44;            // every tappable thing
// Brand (same as app/styles/base.css)
export const C = { bg: '#ffffff', page: '#f4f5f9', ink: '#1b1b1f', mute: '#5f6170', line: '#e6e8f0', tint: '#eef1fd',
  blue: '#2944e6', blueInk: '#1f35b8', warnBg: '#fff1ec', warn: '#9a3412', goodBg: '#e8f7ef', good: '#136c3a' } as const;
