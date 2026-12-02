// The life of a button press, shared by every action button. No imports, so it unit-tests under Node.
//   idle → pending (press) → slow (after 300 ms, shows a spinner) → done (shows a check) or failed (shakes) → idle
// Presses while pending or slow are ignored: that is the double-tap guard.
export type Phase = 'idle' | 'pending' | 'slow' | 'done' | 'failed';
export type ActionEvent = 'press' | 'slow' | 'ok' | 'fail' | 'reset';

export const SLOW_AFTER_MS = 300;
export const DONE_FOR_MS = 1100;
export const FAILED_FOR_MS = 600;

export function next(phase: Phase, ev: ActionEvent, showsDone = true): Phase {
  switch (ev) {
    case 'press': return phase === 'pending' || phase === 'slow' ? phase : 'pending';
    case 'slow': return phase === 'pending' ? 'slow' : phase;
    case 'ok': return phase === 'pending' || phase === 'slow' ? (showsDone ? 'done' : 'idle') : phase;
    case 'fail': return phase === 'pending' || phase === 'slow' ? 'failed' : phase;
    case 'reset': return phase === 'done' || phase === 'failed' ? 'idle' : phase;
  }
}

export const isBusy = (p: Phase) => p === 'pending' || p === 'slow';
