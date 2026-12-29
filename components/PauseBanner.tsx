'use client';
import { pauseBanner } from '@/lib/pause';
import { usePauseState } from './usePauseState';

// Emergency pause: shown on every screen while an admin has paused Off Day (definition, 29 Dec 2026).
export default function PauseBanner() {
  const { paused, memberMessage } = usePauseState();
  if (!paused) return null;
  return <div className="pause-banner" role="status" aria-live="polite">{pauseBanner(memberMessage)}</div>;
}
