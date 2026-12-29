'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { NOT_PAUSED, PAUSE_POLL_MS, readPauseState, type PauseState } from '@/lib/pause';

// One shared reading for the whole page: the banner and any button that stops while paused agree.
let current: PauseState = NOT_PAUSED;
const listeners = new Set<(s: PauseState) => void>();
let timer: ReturnType<typeof setInterval> | null = null;

async function refresh() {
  const { data, error } = await createClient().rpc('app_pause_state');
  const next = readPauseState(data, error);
  if (next.paused !== current.paused || next.memberMessage !== current.memberMessage) {
    current = next;
    listeners.forEach((l) => l(current));
  }
}
const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };

export function usePauseState(): PauseState {
  const [state, setState] = useState<PauseState>(current);
  useEffect(() => {
    listeners.add(setState);
    if (listeners.size === 1) {
      refresh();
      timer = setInterval(refresh, PAUSE_POLL_MS);
      document.addEventListener('visibilitychange', onVisible);
    }
    return () => {
      listeners.delete(setState);
      if (!listeners.size) {
        if (timer) clearInterval(timer);
        timer = null;
        document.removeEventListener('visibilitychange', onVisible);
      }
    };
  }, []);
  return state;
}

/** After the database refuses an action because of the pause, check again at once so the banner appears. */
export const recheckPause = () => { void refresh(); };
