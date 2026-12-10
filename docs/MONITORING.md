# Error monitoring (Sentry): what is collected

Approved by Aubrey on 10 Dec 2026 with conditions: free plan only; privacy-first; no session replay; never capture
private messages, photos, sign-in credentials, email codes or travel itineraries; scrub personal information;
document exactly what is collected; no paid upgrades without her approval.

Organization `off-day-dating` (US region). Projects: `offday-web` (website) and `offday-app` (iPhone and Android).
The project keys (DSNs) are public by design: apps send errors with them, and they cannot read anything.

## What is sent, per error
| Sent | Example |
|---|---|
| Error type and message, scrubbed | `TypeError: Cannot read properties of null` |
| Stack trace (which code failed) | file and line numbers |
| App release and environment | `offday-app@0.1.0`, `internal-testing` |
| Device or browser model and OS | `iPhone 15, iOS 19` |
| Screen path with every id removed | `/people/:id` |
| Up to 20 recent screen changes, ids removed | `/discover → /people/:id` |
| Crash-free session counts (app only) | a count, no identity |

## Never sent
- **Who it is:** no user id, name, email, phone or IP address (`sendDefaultPii: false`; identity removed before sending).
- **What they wrote:** no messages, bios, prompts, reports or anything typed. Console lines, network calls, taps and typing are dropped from breadcrumbs.
- **Photos:** no images, screenshots or signed photo links.
- **Sign-in:** no email codes, links, tokens, keys or cookies; any 6–10 digit number in an error is replaced by `[number]`.
- **Travel:** no itineraries, cities-and-dates lists or request bodies; query strings are removed from every URL.
- **No session replay, no performance tracing, no logs, no view hierarchy.**

On the phone, the native (iOS/Android) layer's own automatic breadcrumbs (network requests, taps, system and app
events) are all switched off, because they would skip the scrubbing below; failed network requests are not captured.

All scrubbing is in `lib/sentryPrivacy.ts` (shared by web and app) and tested in `tests/unit/sentryPrivacy.test.ts`.

## Account settings to keep (in Sentry)
- Organization → Security & Privacy: **Data Scrubber on**, **Use Default Scrubbers on**, **Prevent Storing of IP Addresses on**.
- Plan: **Developer (free)**. A new organization may start on a free trial of a paid plan; it returns to the free plan
  when the trial ends unless a payment method is added. Do not add one without Aubrey's approval.

## Known limits
- Stack traces are minified until source maps are uploaded, which needs a Sentry auth token stored as a build secret
  (an owner step, to be brought separately).
- Development builds send nothing.
