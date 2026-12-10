// Error monitoring (Sentry, free plan), privacy-first. Rules and what is collected: lib/sentryPrivacy.ts and
// docs/MONITORING.md. Errors and crashes only: no session replay, no tracing, no logs, no screenshots, no view
// hierarchy, no user identity. Off in development builds.
import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';
import { SENTRY_BASE, scrubEvent, scrubBreadcrumb } from '../../../lib/sentryPrivacy';

const DSN = process.env.EXPO_PUBLIC_SENTRY_DSN;

export function startMonitoring() {
  if (!DSN || __DEV__) return;
  Sentry.init({
    dsn: DSN,
    ...SENTRY_BASE,
    release: `offday-app@${Constants.expoConfig?.version ?? '0'}`,
    environment: 'internal-testing',
    attachScreenshot: false,
    attachViewHierarchy: false,
    enableUserInteractionTracing: false,
    enableAutoSessionTracking: true,   // crash-free session counts only (no identity), for the release gates
    // Native (iOS/Android) code records its own breadcrumbs, which skip beforeBreadcrumb. Turn all of them off so a
    // native crash can never carry a network address, tap, or system event; only scrubbed JS navigation remains.
    enableNetworkBreadcrumbs: false,
    enableNetworkEventBreadcrumbs: false,
    enableAutoBreadcrumbTracking: false,
    enableUserInteractionBreadcrumbs: false,
    enableSystemEventBreadcrumbs: false,
    enableAppComponentBreadcrumbs: false,
    enableActivityLifecycleBreadcrumbs: false,
    enableAppLifecycleBreadcrumbs: false,
    enableCaptureFailedRequests: false,
    beforeSend: (e) => scrubEvent(e as never),
    beforeBreadcrumb: (b) => scrubBreadcrumb(b as never),
  });
}
export const captureError = (err: unknown) => { if (DSN && !__DEV__) Sentry.captureException(err); };
export const wrap = Sentry.wrap;
