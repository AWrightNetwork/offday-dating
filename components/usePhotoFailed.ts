'use client';
// Photos that failed to load on this screen (expired link, removed file, no signal). Rule in lib/avatar
// (photoShown); native twin: mobile/src/lib/usePhotoFailed.ts.
import { useCallback, useState } from 'react';
import { photoShown, withFailed } from '@/lib/avatar';

export function usePhotoFailed() {
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set());
  const fail = useCallback((url: string) => setFailed((f) => withFailed(f, url)), []);
  const shown = (url: string | null | undefined): url is string => photoShown(url, failed);
  // Props for the <img>: onError, plus a ref that catches a photo that failed before the page became interactive
  // (its error fired before onError was attached).
  const watch = (url: string) => ({
    onError: () => fail(url),
    ref: (el: HTMLImageElement | null) => { if (el && el.complete && el.naturalWidth === 0) fail(url); },
  });
  return { shown, watch };
}
