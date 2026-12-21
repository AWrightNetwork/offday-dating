// Timing marks for the performance audit (20 Dec). Off in every real build; switched on only in the Android test
// build (EXPO_PUBLIC_PERF_LOG=1), which writes "[perf] …" lines the journey collects from the emulator's log.
const ON = process.env.EXPO_PUBLIC_PERF_LOG === '1';
const START = Date.now();   // when the app's code began running
let firstReady = true;

/** Time from a screen opening to its content being usable. Call at mount; call the result once data is shown. */
export function screenTimer(screen: string): () => void {
  if (!ON) return () => {};
  const t0 = Date.now(); let done = false;
  return () => {
    if (done) return; done = true;
    const now = Date.now();
    console.log(`[perf] screen ${screen} ready ${now - t0}ms after opening${firstReady ? ` (first screen, ${now - START}ms after app start)` : ''}`);
    firstReady = false;
  };
}

/** Time from a tap to its result (sending a message, liking). */
export function timeAction<T>(label: string, p: PromiseLike<T>): PromiseLike<T> {
  if (!ON) return p;
  const t0 = Date.now();
  return p.then((v) => { console.log(`[perf] action ${label} ${Date.now() - t0}ms`); return v; });
}

/** Every backend request, timed (wraps the Supabase client's fetch in the test build only). */
export const timedFetch: typeof fetch | undefined = ON
  ? async (input, init) => {
    const t0 = Date.now();
    const res = await fetch(input, init);
    const u = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    const what = u.pathname.replace(/^\/(rest|auth|storage)\/v1\//, '$1 ').replace(/\/object\/sign\/photos\/.*/, '/object/sign');
    console.log(`[perf] request ${what} ${res.status} ${Date.now() - t0}ms`);
    return res;
  }
  : undefined;

/** Photo load time, and where it came from: the phone's cache ('disk' or 'memory') or the network ('none'). */
export function imageTimer(label: string): { onLoadStart?: () => void; onLoad?: (e: { cacheType?: string }) => void } {
  if (!ON) return {};
  let t0 = 0;
  return {
    onLoadStart: () => { t0 = Date.now(); },
    onLoad: (e) => { console.log(`[perf] image ${label} ${t0 ? Date.now() - t0 : 0}ms from ${e?.cacheType ?? 'unknown'}`); t0 = 0; },
  };
}
