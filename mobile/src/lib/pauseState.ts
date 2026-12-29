import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from './supabase';
import { NOT_PAUSED, PAUSE_POLL_MS, readPauseState, type PauseState } from '../../../lib/pause';

// Emergency pause: one shared reading for the whole app, so the banner and every stopped button agree. Checked on
// opening, every minute while open, and on coming back to the app.
let current: PauseState = NOT_PAUSED;
const listeners = new Set<(s: PauseState) => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let appSub: { remove: () => void } | null = null;

async function refresh() {
  const { data, error } = await supabase.rpc('app_pause_state');
  const next = readPauseState(data, error);
  if (next.paused !== current.paused || next.memberMessage !== current.memberMessage) {
    current = next;
    listeners.forEach((l) => l(current));
  }
}

export function usePauseState(): PauseState {
  const [state, setState] = useState<PauseState>(current);
  useEffect(() => {
    listeners.add(setState);
    if (listeners.size === 1) {
      refresh();
      timer = setInterval(refresh, PAUSE_POLL_MS);
      appSub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });
    }
    return () => {
      listeners.delete(setState);
      if (!listeners.size) {
        if (timer) clearInterval(timer);
        timer = null; appSub?.remove(); appSub = null;
      }
    };
  }, []);
  return state;
}

/** After the database refuses an action because of the pause, check again at once so the banner appears. */
export const recheckPause = () => { void refresh(); };
