// Photos that failed to load on this screen (expired link, removed file, no signal and not on the phone). Rule in
// lib/avatar (photoShown); web twin: components/usePhotoFailed.ts.
import { useCallback, useState } from 'react';
import { photoShown, withFailed } from '../../../lib/avatar';

export function usePhotoFailed() {
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set());
  const fail = useCallback((url: string) => setFailed((f) => withFailed(f, url)), []);
  const shown = (url: string | null | undefined): url is string => photoShown(url, failed);
  return { shown, fail };
}
