// The native Sentry setup must match docs/MONITORING.md: errors only, no replay, no identity, no native breadcrumbs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const m = readFileSync(new URL('../../mobile/src/lib/monitoring.ts', import.meta.url), 'utf8');
const code = m.replace(/\/\/.*$/gm, '');
assert.match(code, /\.\.\.SENTRY_BASE/, 'shared privacy settings applied');
assert.match(code, /beforeSend: \(e\) => scrubEvent/, 'every error scrubbed');
assert.match(code, /beforeBreadcrumb: \(b\) => scrubBreadcrumb/, 'every breadcrumb scrubbed');
for (const k of ['attachScreenshot', 'attachViewHierarchy', 'enableUserInteractionTracing', 'enableNetworkBreadcrumbs', 'enableNetworkEventBreadcrumbs',
  'enableAutoBreadcrumbTracking', 'enableUserInteractionBreadcrumbs', 'enableSystemEventBreadcrumbs', 'enableAppComponentBreadcrumbs',
  'enableActivityLifecycleBreadcrumbs', 'enableAppLifecycleBreadcrumbs', 'enableCaptureFailedRequests'])
  assert.match(code, new RegExp(`${k}: false`), `${k} is off`);
assert.doesNotMatch(code, /replay|Replay|setUser|tracesSampleRate:\s*[1-9]|profilesSampleRate|enableLogs:\s*true/, 'no replay, identity, tracing, profiling or logs');
assert.match(code, /if \(!DSN \|\| __DEV__\) return/, 'off in development builds');
console.log('nativeMonitoring: all checks passed');
