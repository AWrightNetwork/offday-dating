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
export const C = { bg: '#ffffff', page: '#f7f5f1', soft: '#f1efea', navy: '#111a33', ink: '#1b1b1f', mute: '#5f6170', line: '#e6e8f0', switchOff: '#8f8a82' /* off-state switch track: 3.1:1 on page, meets the 3:1 control minimum (audit U7) */, tint: '#eef1fd',
  blue: '#2944e6', blueInk: '#1f35b8', warnBg: '#fff1ec', warn: '#9a3412', goodBg: '#e8f7ef', good: '#136c3a' } as const;
// Type (approved 18 Dec): Fraunces for city names, screen titles and member names only; system sans for everything
// else (buttons, body, messages). Loaded in app/_layout.tsx; text falls back to the system font until it is ready.
export const F = { display: 'Fraunces_600SemiBold', displayItalic: 'Fraunces_500Medium_Italic' } as const;
// One type scale for every screen.
export const TYPE = { hero: 44, title: 32, header: 22, name: 20, body: 16, small: 13, label: 11 } as const;
