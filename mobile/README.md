# Off Day mobile (iOS and Android)

Expo SDK 58 / React Native, one codebase for both stores. It uses the **same Supabase project, database
functions and row-level security as the website**, so all product and safety rules live in one place. Shared,
framework-free logic is imported straight from `../lib` (see `metro.config.js`).

## Run it
1. `cp .env.example .env` and fill in the publishable key (public by design; never the service-role key).
2. `npm install`
3. `npx expo start`, then open on a phone with a development build (push and secure storage need one).

## Checks
- `npm run typecheck`
- `npx expo export --platform ios --platform android` (proves both store bundles build)

## Built so far (branch `mobile-app`)
- Sign-in with a 6-digit email code (Supabase OTP)
- Crossroads home, using the website's own `crossroads` function and `lib/cityRuns.ts`
- Matches list (`my_matches`)
- Push registration (`register_device_push`, database update pending approval), asked at a meaningful
  moment, never at launch
- Universal links / App Links config for app.offdaydating.com; **no location permission** (blocked on Android)

## Before TestFlight / Play testing
- Expo account + `eas init` (adds the EAS project id) — needs Aubrey
- Sign-in email must show the code `{{ .Token }}` — a live auth setting, needs approval
- Apply `20261210000100_device_push_tokens.sql` — needs approval
- `apple-app-site-association` and `assetlinks.json` on the website (need the Apple Team ID and the Play
  signing certificate fingerprint)
- Encrypt the stored session (see `src/lib/supabase.ts`)
- Remaining screens: profile setup and photos, dates, Discover/likes, chat, plans and calendar, report/block,
  settings and account deletion, 18+ store age signal
