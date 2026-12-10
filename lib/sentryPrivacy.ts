// Error monitoring privacy rules, shared by the website and the iPhone/Android app (Sentry, free plan).
// Aubrey's conditions (10 Dec 2026): privacy-first; no session replay; never capture private messages, photos,
// sign-in credentials, email codes or travel itineraries; scrub personal information; document what is collected
// (docs/MONITORING.md). This file has no imports so it unit-tests under Node.
//
// What leaves the device: the error type and message (scrubbed), the stack trace, the app version, the device or
// browser model and OS, and the screen path with every id removed. Nothing else.

type Crumb = { category?: string; type?: string; message?: string; data?: Record<string, unknown> } | null;
type Ev = {
  message?: string; user?: unknown; request?: Record<string, unknown>; extra?: unknown; breadcrumbs?: Crumb[];
  exception?: { values?: { value?: string }[] }; contexts?: Record<string, unknown>; tags?: Record<string, unknown>;
  transaction?: string; server_name?: string;
};

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const JWT = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;
const KEYS = /\b(sb_(publishable|secret)_[A-Za-z0-9_-]+|sk_[A-Za-z0-9]{16,}|token_hash=[^&\s]+|access_token=[^&\s]+|refresh_token=[^&\s]+)/gi;
const CODE = /\b\d{6,10}\b/g;              // email sign-in codes (and any long number: phone, card)
const SIGNED = /(\/storage\/v1\/object\/sign\/)[^\s?"']+(\?token=[^\s"']+)?/gi; // signed photo links

/** Remove anything personal from a piece of text. */
export function scrubText(s: string): string {
  return s.replace(JWT, '[token]').replace(KEYS, '[secret]').replace(SIGNED, '$1[photo]').replace(EMAIL, '[email]')
    .replace(UUID, ':id').replace(CODE, '[number]');
}

/** A screen or request path with ids and the query string removed: /people/3f2a…?x=1 → /people/:id */
export function scrubPath(u: string): string {
  const noQuery = u.split(/[?#]/)[0];
  return scrubText(noQuery);
}

/** Only navigation breadcrumbs are kept, with ids removed. Console lines, network calls, taps and typing are dropped. */
export function scrubBreadcrumb<T extends Crumb>(b: T): T | null {
  if (!b || b.category !== 'navigation') return null;
  const d = (b.data ?? {}) as Record<string, unknown>;
  const data: Record<string, unknown> = {};
  if (typeof d.from === 'string') data.from = scrubPath(d.from);
  if (typeof d.to === 'string') data.to = scrubPath(d.to);
  return { category: 'navigation', type: b.type, data } as T;
}

/** Applied to every error before it is sent. Returns the cleaned event. */
export function scrubEvent<T extends Ev>(e: T): T {
  delete e.user; delete e.extra; delete e.server_name;
  if (e.message) e.message = scrubText(e.message);
  for (const v of e.exception?.values ?? []) if (v.value) v.value = scrubText(v.value);
  if (e.transaction) e.transaction = scrubPath(e.transaction);
  if (e.request) {
    const url = typeof e.request.url === 'string' ? scrubPath(e.request.url) : undefined;
    e.request = url ? { url } : {};          // no body, headers, cookies or query string
  }
  if (e.breadcrumbs) e.breadcrumbs = e.breadcrumbs.map((b) => scrubBreadcrumb(b)).filter(Boolean);
  if (e.contexts) { for (const k of Object.keys(e.contexts)) if (!['os', 'device', 'app', 'browser', 'runtime'].includes(k)) delete e.contexts[k]; }
  if (e.tags) for (const [k, v] of Object.entries(e.tags)) if (typeof v === 'string') e.tags[k] = scrubText(v);
  return e;
}

/** Settings both apps use. Errors only: no replay, no tracing, no logs, no screenshots, no personal data. */
export const SENTRY_BASE = {
  sendDefaultPii: false,
  tracesSampleRate: 0,
  enableLogs: false,
  maxBreadcrumbs: 20,
  attachStacktrace: true,
} as const;
