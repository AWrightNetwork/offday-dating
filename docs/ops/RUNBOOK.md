# Off Day: working-session runbook

Read this at the start of every autonomous working session, after the execution board. It holds what a fresh session
needs to carry on without re-learning: where things are, how to build and test, and what must never happen.

## Where things are
- Execution board (tasks, status, evidence, approvals, daily log): Claude Doc "Off Day execution board",
  project 3d61f7ad-337e-420f-b3f9-73ebd4ccf889, node 324335e7-d1aa. Read first, update last.
- Journey levels per item: Claude Doc "Off Day recovery roadmap", project 2b9b84fc-4dbc-488a-a74a-d15de32fcb1f,
  node 709e8203-875a, status table m265gwfgz3f.634.
- Design mockups: artifact c6f5fa3f-7008-4fae-abdb-0a304a5cc210 (Design canvas, https://claude.ai/artifact/RZyYo4RYor79yvFZmXQMB5).
  Pages, newest first: For review (29 Dec: Me → Edit profile, removing a photo), For review (28 Dec: Add your whole schedule, what we read; pm: a match’s profile after your shared days), For review (27 Dec: Discover, your route in chapters; pm: Me, when your route runs out), For review (26 Dec: Chat, an accepted plan as your day's ticket; pm: Crossroads, landing in a new city), For review (25 Dec: Me → Notifications, what your lock screen shows; pm: Report, what happens next), For review (24 Dec: first open after approval, You’re in; pm: Me → Account, leaving said plainly), For review (23 Dec: Profile of a match, your next day together; pm: Crossroads when a match is off the same day), For review (22 Dec: Me → Privacy, who sees what; pm: Me → My travel schedule as an itinerary), For review (21 Dec: Messages quiet states, Day page as city guide), For review (20 Dec: month line, quiet Crossroads, Discover end of deck), Heart pin (19 Dec, for review), Premium (19 Dec), Next to build (19 Dec), Refined (18 Dec), 17 Dec. Design review: Claude Doc ebb5c6b3-095e-4af7-954a-6bc9e4ed682e.
- Two-phone test log (sheet): artifact 1d334ec8-690e-46b0-899e-85bcd9bfc6a0 (91 checks; 29 Dec: removing a photo with no signal, 2.14; 28 Dec pm: deleting from the website in the phone's browser, 9.7; 28 Dec: a tour sheet pasted mid-tour, 5.18; 27 Dec pm: the website's calendar file in another time zone, 5.17; 27 Dec: a deleted app is forgotten, 3.9; 26 Dec pm: notifications gone after sign-out and deletion, one push tap one chat, 3.7 and 3.8; 25 Dec: deletion seen from the other phone, photos gone after deletion, role list; pm: the report sheet's danger line, 7.4; 26 Dec: plan places in a repeated city name, 5.16).
- Release checklist: docs/ops/RELEASE-CHECKLIST.md (go through it before any build or website release).
- Repo AWrightNetwork/offday-dating. Integration branch: native-journey (web + app). main = live website.
  mobile-app = app release branch.

## Branch rules (hard)
- Work on native-journey or short-lived branches off it. Push freely there.
- NEVER push to main (deploys production) or to mobile-app (builds and auto-submits to TestFlight). Release PRs are
  prepared and left for Aubrey; she merges.
- NEVER apply a migration to the production Supabase project (mbfzhkphtkcvljdzebop) and never write to it. Read-only
  checks only (list_migrations, read-only SELECTs that touch no member content).
- No invitations, emails, posts, scheduling (Buffer), paid services, account or access changes.

## Build and test
- Web: `npm ci && npm run check && npx next build` at the repo root (check = types, lint, CSS, 154 database
  privacy tests on PGlite, unit tests incl. nativeParity).
- App: `cd mobile && npm ci --legacy-peer-deps && npx tsc --noEmit`.
- Private backend journey: GitHub Actions workflow e2e.yml (local Supabase from our migrations; push hook to
  production disabled; test refuses non-local URLs). Results as a commit comment and artifact. Docker is not
  available in the session container, so anything needing Supabase or an emulator runs in Actions.
- Job-level `if: hashFiles(...)` is not allowed in workflows: it stops the whole workflow from starting (0 jobs).
  That silently broke CI 10-17 Dec.
- Before pushing a workflow: `python3 -c "import yaml;yaml.safe_load(open(f))"` on it. A `${{ }}` inside a `{ … }`
  flow mapping is invalid YAML and the workflow silently never starts (0 jobs).
- Realtime tests: wait for the channel's `system` message (extension postgres_changes, status ok) before
  inserting; SUBSCRIBED alone can come before the change feed is attached (flaky 1 in 3 otherwise).
- Access gate trap: since 20261210000300 every member function `f` is a wrapper (require_app_access, then
  `f__core`). A migration that changes a member function must replace `f__core` and restate the wrapper, never
  `create or replace f` with a plain body (that silently drops the gate). The DB test "every member-callable function
  checks access first" fails if this happens. New member functions must call require_app_access() themselves.
- Held-back migrations dated before what production already has (e.g. 20261210000100 phone push, written before the
  gate) run AFTER the gate in production, so the gate never wrapped them. Each needs a companion that gates itself
  (20261218000400 for phone push) and a PGlite test that replays production's order. Every migration must be loaded by
  tests/db/privacy.test.mjs (only storage_realtime and more_cities are skipped).
- Another session may work native-journey at the same time: `git fetch` before pushing, and don't redo a fix it just
  pushed.
- Before pushing app, lib, supabase or app/api changes, check whether native-e2e is running on native-journey: a push
  cancels it, and the previous commit loses its Android evidence. Docs-only pushes don't trigger it.
- native-e2e is cancel-in-progress per branch and also triggers on supabase/** and lib/**. To iterate on the backend
  or browser tests without cancelling a running emulator journey, push to a side branch and dispatch e2e there:
  `gh api -X POST repos/AWrightNetwork/offday-dating/actions/workflows/e2e.yml/dispatches -f ref=<branch>`.
- e2e.yml also runs tests/e2e/admin-review.web.mjs (Playwright 1.63.0, Chromium) after the journey: Admin in a real
  browser. Sign-in there uses admin.generateLink's hashed_token through /auth/confirm, so no email is sent.
- e2e.yml also runs tests/e2e/push.test.mjs (A4): it calls /api/push/dispatch the way the database trigger would and
  captures every phone push in a local Expo stand-in on 127.0.0.1:4555. The website only honours EXPO_PUSH_URL for a
  plain-http localhost address (lib/pushUrl.ts). Test-only VAPID keys are generated in the run; NEXT_PUBLIC_* keys are
  baked in at build time, so they must be set before `next build`.
- Push receipts (27 Dec, S30): /api/push/dispatch keeps each accepted Expo ticket with its phone and, in
  `after()` from next/server, waits RECEIPT_DELAY_MS (4 s, lib/pushReceipts) and reads getReceipts at
  expoReceiptsUrl() (same localhost-only rule as sends). Only DeviceNotRegistered forgets a phone. The stand-in in
  push.test.mjs answers /getReceipts; a token containing "Late" is accepted at send and reported gone in its receipt.
  Receipt reads from earlier steps can land during a later step (they run 4 s after each dispatch), so never assert an
  exact count of receipt reads.
- The database keeps one unread message notification per chat: a test that sends several messages must mark the
  previous one read (as opening the chat does) or no new notification is made.
- What makes a chat unread (Messages dots, tab badge, app icon, pushed badge) is lib/unread on web, app and
  /api/push/dispatch. my_matches.unread also counts an open "Did you meet?" (kept unread in the database until
  answered, on purpose), so never show my_matches.unread on its own; nativeParity and a PGlite test guard this.
- Signing out must go through signOutHere (web lib/signOutHere.ts, app mobile/src/lib/push.ts), which forgets the
  device for push first and (26 Dec pm, S29) takes shown notifications, the app-icon number and the last push tap off
  the device. Account deletion ends in it on web and app. nativeParity fails on any other auth.signOut() in the app,
  app/ or components/. Push taps go through pushTapHandler (one screen per notification id).
- Order trap for reference data: the test backend (supabase start / db reset) runs EVERY migration first and
  supabase/seed.sql last, but production got the seed's rows before the early migrations, and the PGlite tests replay
  production's order. A migration that updates seeded rows (the role renames) therefore did nothing on the test
  backend until 24 Dec, which showed "Festival crew". The seed now replays those renames at its end, a PGlite test
  re-runs the seed's role part to imitate the CLI order, and the backend journey checks the role list. Any future
  migration that changes seeded rows needs the same replay at the end of seed.sql.
  Since 25 Dec tests/db/seedOrder.test.mjs (part of npm run test:db, ~3 s) builds two PGlite databases from every
  migration and the seed, in production's order and in the CLI's, and compares every table the seed writes, row for
  row. It fails on the 24 Dec seed with exactly S24 and S25, so a future change to seeded rows is caught in CI.
- Unit tests can import shared lib files with extensionless imports (scripts/ts-resolve.mjs, test-only).
- Pin action versions (supabase/setup-cli is pinned to 2.122.1: "latest" hit a rate limit).
- `| tee` in a workflow step needs `set -o pipefail` or failures pass.
- Browser preview of the app (sample data, level 3 evidence only): copy mobile/src and lib to a scratch folder,
  replace mobile/src/lib/supabase.ts with a stateful mock and monitoring.ts with a stub, install
  react-dom + react-native-web (--no-save), `EXPO_OFFLINE=1 CI=1 npx expo export --platform web`, serve dist with an
  SPA fallback, drive with Playwright at 390x844. Swipe gestures need CDP touch events.

## Evidence rules
- Browser preview with sample data: level 3 at most. Private test database: level 4/5. Physical phone: 6.
  Production with team accounts: 7. Never call a preview "tested" or "working".
- Every board status change carries its evidence (test name and count, run link or commit).

## Known gaps (update as they close)
- Android emulator journey (A1) runs in native-e2e.yml: Maestro flows in mobile/.maestro, harness in
  tests/native/harness.mjs, driver scripts/native-e2e.sh. Never press hideKeyboard when no keyboard is open (it is
  Back on Android and leaves the app).
- native-e2e flake (26 Dec pm, run 52013667155 attempt 1): 01-sign-in passed, then 02-code-and-profile failed in about
  150 ms with the code box on screen and no app error; the rerun passed 35/35. The run's artifact can't be downloaded
  from a session (blob host not allowed), so the Maestro output wasn't seen. Rerun failed jobs once; if it repeats,
  have scripts/native-e2e.sh print the code's length (never the code) before 02 and the Maestro error text.
- iOS full journey (ios-journey.yml): throwaway backend on the same Intel Mac (Colima), app built on Apple silicon.
  About 50 minutes a run (backend ~35). W12 is held: no Supabase branch, no org-wide token.
- iOS selector trap: on iPhone a pressable with children is ONE accessibility element. Its label is its
  accessibilityLabel if set ("Department, choose"), otherwise its texts joined with commas ("Account, Sign out, or
  delete your account."). Maestro on Android sees each child text, so an Android flow's `tapOn: "Choose"` must become
  the full label (or a regex like "Account.*Sign out.*") in mobile/.maestro/ios-flows. Check every new iOS target
  against the component's accessibilityLabel before spending a 50-minute run.
- Production Supabase read-only checks: the Supabase connector refused list_migrations on the production project on
  18 Dec (no permission), so which migrations are live can't be confirmed from a session.
- Sentry (read-only, connector works): org off-day-dating, projects offday-app and offday-web. 20 Dec: no issues
  at all in 30 days. The app sends only from store builds (EXPO_PUBLIC_SENTRY_DSN in eas.json, never in dev); the
  website has no Sentry SDK, so offday-web receives nothing and website errors are only in Vercel's logs.
- Website errors (read-only, Vercel connector works): team team_SizDmxbk5dz3ZYNsA37srooo, project
  prj_1xwQGJoAbLYVIFUAocsEmFIu5PSd (offday-dating). get_runtime_errors with since "7d" (max 7 days) is the website's
  only error check until it reports to Sentry. 20 Dec pm: no runtime errors in 7 days. Never change Vercel settings.
- iOS attempt 4 (20 Dec pm, run 50684205621, side branch ios-journey-4 with the parked calendar fix): the Maestro
  driver needed 3 tries to start, then hung in 01-sign-in; its retry hung past the 15-minute alarm until the 170-minute
  job limit cancelled it (no results). Don't run it again with this approach (stop rule; W15 already makes the
  TestFlight test iOS's evidence). If it is ever revived: bound every simctl/pkill in the retry path with the same perl
  alarm, and note that a push touching scripts/ios-e2e.sh or ios-flows on native-journey starts a 3-hour Mac run.
- ios-sim failing with "iOS driver not ready in time" (22 Dec, run 51178723392, attempt 3) is Maestro's iPhone
  driver starting slowly, not the app: same image and simulator as a passing run. Since 23 Dec (014ae76) the smoke
  step allows 4 minutes for the driver, bounds every Maestro call, and retries once only on that message.
- ios-sim driver retry (23 Dec pm, run 51385494183): both tries timed out because the first try's driver build
  (xcodebuild) was still running during the retry. The retry now kills every leftover Maestro driver process and
  uninstalls the driver app before trying again (merged into native-journey 23 Dec pm). First passing run with it:
  51458363561 on 9d43586 (attempt 3; attempts 1-2 got no Mac), driver started on the first try, so the retry itself is
  still unexercised. Maestro is pinned to 2.14.0 in all three workflows since 24 Dec (MAESTRO_VERSION on the install
  step; that run logged 2.14.0). Update it on purpose, in native-e2e, ios-sim and ios-journey together, and watch one
  Android and one iPhone run on the new version.
- ios-journey.yml is manual only since 24 Dec (workflow_dispatch). Its push trigger on ios-flows started 3-hour Mac runs
  (attempt 5, 23 Dec, run 51458323281: sign-in code box not found after "Email me a sign-in code", no hierarchy
  captured) that held the Mac the smoke check needed. Stop rule stands: don't dispatch it again without a new approach
  approved by Aubrey.
- Branches named mockup-* or ux-audit carry "MOCKUP ONLY (not for merge)" commits; their CI is red on purpose (the
  design-standards guard catches the mockup). Not a regression on native-journey.
- Button labels: tests/unit/buttonLabels.test.ts parses every web and app .tsx and fails on an icon-only button or
  link with no words for a screen reader. Give new icon buttons accessibilityLabel (app) or aria-label (web).
- Form limits: tests/unit/formLimits.test.ts reads each text limit from the migrations and checks every web and app
  input that saves to the database. A new input that saves text must be added there; a migration that tightens a
  limit fails it until the forms follow.
- ios-sim "failure" with 0 steps and no runner name, cancelled exactly 15 minutes after start, means GitHub gave it no
  macos-26 machine (22 Dec pm, twice in a row), not a test failure. Rerun failed jobs once or twice; if it keeps
  happening, the last passing smoke stays the evidence and the board says so.
- iOS flows (mobile/.maestro/ios-flows) must follow every Android flow change that touches the same screens. Before a
  run, diff each against its Android twin and check new targets against accessibilityLabel (see the selector trap).
- Emergency numbers: never write "911" into a safety line. The day page uses emergencyNumber(city.country) and the
  safety menu dangerLine(today) from lib/emergency (25 Dec pm), with the member's own stop for today; dangerLine falls
  back to "your local emergency number (911 in the US)" when there is no stop or no number on file. nativeParity
  fails on "call 911" in either menu.
- Plan places: Directions, Get a ride, Share My Date and both calendars take their words from placeLine
  (lib/cityLabel, 26 Dec, S28): place plus the city with its state (US, CA, AU) or country. City names repeat in the
  city list (654 names shared by 1,625 cities: Portland ME and OR, Paris and Paris TX, London ON), so never join
  place and city name by hand. nativeParity and planLinks fail on a bare "place, city" or a map or ride URL built
  outside lib/plans. Calendar files fold lines at 75 bytes (foldIcsLine).
  Calendar times (27 Dec pm, S31): every calendar path gives the plan's real moment from its city's zone. The website's
  .ics file writes DTSTART/DTEND in UTC (…Z) from planInstants, the same helper as the app's own event screen; the
  Google link keeps wall-clock times plus ctz. Never write a floating DTSTART (no Z, no TZID) when the city has a
  zone: each calendar reads it in its own zone, so a calendar on home time got the wrong hour. planCalendar and
  nativeParity check this. A unit test that runs a lib file in a child
  node process must pass `--import scripts/ts-resolve.mjs`, or an extensionless import inside it fails.
- Pasted schedules (28 Dec, S32): with no year anywhere on the sheet, lib/parseSchedule reads every yearless date as
  one route in list order (rolling over at New Year's) and puts it in the earliest year that leaves its last day at
  most a week past; past days are then dropped by the paste screens' `date >= today` filter. Single dates, lists that
  step back (not at New Year's) or jump more than 183 days, and sheets with a header year keep their rules. Before 28
  Dec each line was dated alone, so a tour sheet pasted mid-tour put its past days into next year as stops. The
  review rows still show no year (C14 mockup).
- Sounds: one rule for web and app in lib/soundGate.ts (never two within a second, the match chime always plays).
  Don't add a private timer in either feedback.ts; nativeParity fails on one.
- Photos kept on the phone (expo-image memory and disk cache) are removed by signOutHere (mobile/src/lib/photoDisk.ts),
  which account deletion also ends in. The Android journey checks it: after 05h/05i (sign out, back in) the first
  "me hero" timing mark must read "from none". Any new sign-out path must go through signOutHere.
- Anything saved on the device about one member must either be cleared by signOutHere or name its member. The setup
  step (lib/onboardingStep.ts) names its member ("<user id>:<step>", 21 Dec pm) so a second account on a shared
  phone or browser is never taken into someone else's setup, while the same member still resumes after signing back
  in. Read and write it only through savedStep/stepValue (nativeParity checks web and app). Device settings (sounds,
  vibration, reduce motion) are the phone's, not a member's, and stay on purpose.
  tests/unit/deviceStores.test.ts (24 Dec) lists every write to localStorage, sessionStorage, AsyncStorage and
  SecureStore on web and app with its reason; a new one fails CI until it is listed (and cleared or member-named).
- Dates: never take "today" from `new Date().toISOString().slice(0, 10)` or cut a date from a timestamp
  (`ended_at.slice(0, 10)`): both are the UTC date, a day ahead on every US evening. A plan's or stop's "today" is its
  city's (`localToday(tz)` in lib/checkin); the member's own day is `localToday()` in lib/format; a moment shown as a
  date is `localDateOf(ts)`. Share My Date picks its plan with `nextSharePlan` (22 Dec: it skipped tonight's plan
  after midnight UTC). nativeParity guards the chat, Messages, Blocked and onboarding screens.
  The 18+ birth-date limit is `latestAdultBirthDate()` in lib/birthDate (22 Dec pm): exact calendar years from the
  UTC date, the database's own adults_only rule, so the picker and the database never disagree. This is the one place
  a UTC "today" is right. Never approximate years as 365.25 days. The declined screen's reapply date is
  `localDateOf(reapply_after)` (nativeParity checks both).
- Held for production (28 Dec, S33, W20): 20261228000100_signin_failure_cap.sql caps record_signin_failure (200
  stored per 15 minutes, one alert row per address or flood); rollback in supabase/rollback. /api/security/signin-failed
  is public by design (the sign-in page calls it), so anything it writes must stay capped in the database.
- Cookie routes (28 Dec pm, S34): every POST/PUT/PATCH/DELETE route handler that acts on a member's cookie calls
  crossSite(req.headers, req.url) from lib/sameOrigin and answers 403. Never parse Origin by hand: `new URL('null')`
  throws, which answered 500. Routes with no cookie are listed with their reason in tests/unit/sameOrigin.test.ts.
- Photo files (29 Dec, S35): Supabase Storage's remove() answers a delete it didn't do (not your folder, already
  gone, refused by a policy) with error null and data []. Check it with fileRemoved(result, path) from lib/photoRemove
  before deleting the photos row (web and app PhotoManager; nativeParity and photoRemove.test.ts check). Account
  deletion pages its folder listing (list stops at 1,000) and checks every file; the backend journey proves the silent
  answer and that a stray file with no row is removed at deletion.
- Old-site compatibility (30 Dec): tests/db/oldSite.test.mjs, on branch old-site-check (stacked on d9-gate-fix,
  because it needs 20261209000110), replays all 88 database calls in the live website's code (main f1f2c82) against
  production's assumed state and after each pending change in the approved order; only admin_create_invite may differ.
  Merge it with the 9 Dec package. Refresh its call list from main's code whenever main moves.
- Waitlist (30 Dec): public.waitlist holds only email, source and dates of signing up. No cities, dates or job, so no
  production query can score wave 1 by overlap; routes must come from people (waitlist replies or applicants' stops).
- Density model (research, synthetic members): python3 scripts/density/model.py (about a minute). Replace its
  assumptions with real counts only after Aubrey approves a read; never point it at production.
- Production read access: the Supabase connector refused list_migrations on mbfzhkphtkcvljdzebop again on 30 Dec.
  Preflight queries stay with Aubrey (SQL editor).
- W10 (30 Dec): 20261218000100 and its rollback replace only respond_plan__core and leave the wrapper alone (the file
  refuses to run without the gate). So W10 has no order with the emergency pause any more; a migration that changes
  a member function only needs to restate the wrapper if the wrapper itself changes. Paste-ready scripts in
  supabase/release/W10 embed the files byte for byte; after editing either file, re-embed them and push native-journey's
  head to the w10-rehearsal branch (fast-forward) to rerun the real-Postgres rehearsal (posted as a commit comment).
  Expected fingerprints (whitespace-normalised): core 757b4c60… before, d51ca133… after; wrapper d3d84868… throughout.
  The old-site check now also covers W10's intended change (91 calls).
- Round avatars (30 Dec): web and app Avatar fall back to the letter (lib/avatar avatarInitial) when the photo fails
  to load; mobile Photo passes onError on. avatar.test checks both. Bigger photos got the same
  fallback on 31 Dec (see Larger photos below).
- Privacy policy gaps for the apps (on-phone photos, push, crash reports): draft in docs/ops/PRIVACY-POLICY-APP-DRAFT.md,
  waiting on Aubrey with W4. Never edit app/privacy/page.tsx without her approval of the wording.
- CI on mobile-app has the same hashFiles bug; it is fixed when native-journey is merged into it at release.
- W1 (31 Dec): 20261211000100 now builds suggest_plan_time as a gated wrapper plus suggest_plan_time__core (locked).
  The emergency pause wraps only functions that exist when it runs, so W1 reaching production after the pause would
  have been unpaused; the file now writes the pause's own wrapper form when require_not_paused() exists, the gate's
  form otherwise (fingerprints: core 5766b3ff…, wrapper 801387ef… gate form, 526cbb78… pause form). Rollback drops both
  parts. Scripts in supabase/release/W1; rehearsal: push to w1-rehearsal (two cases, pause not live and pause live
  first, the pause file taken from the emergency-pause branch). Any NEW member function written after the gate must
  follow the same pattern (wrapper + core, pause guard when installed) until the pause is merged into native-journey.
- W20 (31 Dec): scripts in supabase/release/W20 (before/after-rollback 2dd773c6…, after af0c07a0…); rehearsal on
  w20-rehearsal includes a behaviour check (rehearsal-behaviour-TEST-ONLY.sql, never for production).
- Rehearsal workflows (w1/w10/w20-rehearsal.yml) run only on their own branches; push native-journey's head there
  (`git push -f origin HEAD:refs/heads/w1-rehearsal`). The w1 and w20 ones fail the run unless every *_ok is true and
  both safety steps were refused. A push under supabase/** to native-journey cancels a running native-e2e: push the
  rehearsal branch first and native-journey after the emulator run finishes.
- W3 has no database part: it is the deletion endpoint, released with the website. Packages for W1, W3 and W20 are
  Claude Docs (links on the execution board, 31 Dec).
- Backups (31 Dec): production is on Supabase's Free plan, which keeps **no backups**; Pro keeps 7 daily ones (and 7 days
  of logs). Photo files are in no backup. get_project on production is refused to sessions too. Procedure and
  recommendation: docs/ops/BACKUP-RESTORE.md (proposed; the plan change and its cost are Aubrey's). Read-only
  after-restore check and the repair for a do-it-yourself export: supabase/release/restore. Drill: push native-journey's
  head to restore-drill (two throwaway stacks in one job, ports 5442x for the second; about 6 minutes). Traps the drill
  found in Supabase's documented CLI export: roles.sql has a GRANT on log_min_messages that a project's postgres user
  can't run (apply roles on their own, the error is harmless); data.sql has COPY blocks for Supabase-managed tables
  (storage.buckets_vectors) that postgres can't write, which rolls back the whole restore
  (scripts/restore/strip_unwritable.py leaves them out and fails if any held rows); the export leaves out our storage
  policies (including the access gate on photos) and the auth.users new-account trigger (the repair script restores them).
  If a migration ever adds a storage policy, an auth trigger or a realtime table, add it to both restore scripts.
- Larger photos (31 Dec): Discover cards, profile, Me and Matches rings drop a photo that fails to load (usePhotoFailed,
  web components/ and app mobile/src/lib/, rule photoShown in lib/avatar). Every member <img> / CachedPhoto on those
  screens must report its failure; nativeParity checks.
- Sheets on Android (31 Dec evening): mobile Sheet sits in the KeyboardAvoidingView's column (justifyContent flex-end,
  position relative on Android). Absolutely placed at bottom 0, the keyboard's padding only made it shorter and it stayed
  under the keyboard, hiding the field being typed in and Send (seen in the like-with-note journey, 12d1b). nativeParity
  checks it. iPhone keeps its own keyboard tracking (bottom: kb). Send may still need one scroll inside the sheet.
- Maestro taps under the floating bar (31 Dec evening): on the profile, scrollUntilVisible stops as soon as a target
  peeks out under the floating Pass / Like bar, and the tap lands on Pass. Use `centerElement: true` for anything near
  the bottom of a screen with a floating bar (the tab bar too), as 04, 05c, 05f and 06 do.
- native-e2e can be dispatched on any side branch (`gh api -X POST …/workflows/native-e2e.yml/dispatches -f ref=<branch>`):
  its concurrency group is per ref, so it doesn't cancel a journey on ux-audit or native-journey.
- Held changes beyond the six (1 Jan): 20261218000500_device_push_release (proposed third W2 file) and
  20261231000100_snooze_both_ways (own window after W1, after review) are now steps in productionOrder.test.mjs and
  oldSite.test.mjs on old-site-check (fc893bd: 43 order checks; 91 live-site calls unchanged after each). Any new held
  migration must be added to both STEPS lists, with its rollback, before its package goes to Aubrey. The old-site call
  list has no snoozed viewer, so it shows snooze changes nothing else, not the snooze behaviour itself (that is in
  privacy.test.mjs).
- Build 8 (29 Dec, Expo 9d2ad898) is from mobile-app-hold b1f7ea1, 47 commits behind native-journey on 1 Jan: it lacks
  My perfect off day (required setup step), the Android sheet fix, the notification ask and the Cancel plan fix. App
  code calling a function production doesn't have yet must fail quietly (release_device_push does: push.ts).
- Like with a note (branch like-note, private): block_member (the only way to report) deletes the likes between the
  two, so since 1 Jan the migration also replaces block_member__core to copy the reported member's note into the
  report's details ("Their note to you (added by Off Day): “…”", after the reporter's own words). Wrapper untouched;
  rollback restores the old body (fingerprint test). Journey flow 05d2-note-send: Eli (harness eliLikesAri) liked Ari,
  Ari sends a real note from the profile, match screen, chat opens with the note; checkNoteChat checks the backend.
- App ActionButton has a `link` variant (quiet underlined text, the web's .plan-cancel): use it for any text-style
  action that saves, so it gets the busy state and the double-tap guard. Never put a save on a plain Press.
- W2 package (1 Jan pm): paste-ready scripts in supabase/release/W2 cover all four files (tokens, gate, shared-phone
  release, device forget code) in one transaction; the rollback undoes part 4, part 3, then 1-2 (the tokens rollback's
  own begin/commit only warns inside it and ends the whole rollback). Rehearsal: push native-journey's head to
  w2-rehearsal (production's state at W2's turn: W2 and everything after it held out, W13a kept); it checks the
  scripts against the files byte for byte and runs a rolled-back behaviour check. First pass: run 53206757155 on
  5aada9a. After editing any W2 file, re-embed it in 2-apply or 4-rollback (markers name each file) and rerun.
- e2e.yml (backend, admin, push journeys) runs on native-journey, not on ux-audit. A side branch that changes
  app/api, lib or supabase and is proven only by native-e2e/web-audit on ux-audit can still break e2e after the merge
  (1 Jan: the lock-screen wording left push.test.mjs expecting "Bea accepted your plan"). Before merging such a branch,
  dispatch e2e on it: `gh api -X POST …/workflows/e2e.yml/dispatches -f ref=<branch>`.
- appOnProduction (1 Jan): a private branch's new database calls (like-note: like_with_note, my_notes; say-yes:
  yes_to_for) are listed in HANDLED with what members would see, and its migration in HELD. It checks functions and
  tables, not columns: say-yes's profiles.yes_to is missing in production too (saving picks would say "Could not save";
  Skip still works). Neither branch may reach a production-backed build until its migration is live.
- Small-iPhone check (1 Jan pm): branch ios-se-sheet (like-note + a test-only preview screen, mobile/src/app/e2e-preview.tsx,
  shown only when EXPO_PUBLIC_E2E_PREVIEW=1). ios-sheet-se.yml runs on that branch or by hand: iPhone SE simulator with
  the software keyboard (ConnectHardwareKeyboard off; with a hardware keyboard no keyboard appears and the check
  says so), flow ios-flows/90-note-sheet-se, then scripts/ios-keyboard-check.mjs reads the layout and fails if
  "Send like with note" isn't fully above the top key row. Screenshots: audit-shots-ios-se branch. It uses a
  macos-26 machine, so it can starve ios-sim of one (ios-sim then shows the 15-minute no-machine cancel): rerun ios-sim after.
- W2 website check (2 Jan): w2-website-check.yml runs on the w2-website-check branch (push native-journey's head there,
  or dispatch it). It builds the website from w2-website (the live site plus the phone sender and three helpers) in
  site/, a throwaway database in production's state at W2's turn (same held list as w2-rehearsal), then: phase 1
  website first (tests/e2e/w2-order.test.mjs), phase 2 W2 applied by the paste-ready script and the site's own
  push.test.mjs, phase 3 rolled back by the paste-ready script and w2-order again. First pass: run 53278662822 (3/3,
  13/13, 3/3). It runs the **site's** push test, so after changing tests/e2e/push.test.mjs or the sender on
  native-journey, copy them to w2-website too (the sender must stay byte-identical: `git diff native-journey
  origin/w2-website -- app/api/push/dispatch/route.ts lib/pushReceipts.ts lib/pushUrl.ts lib/unread.ts` is empty).
  Trap it found: plans.replaces arrives with W1; any read of a W1 column must fall back when the column is missing.
- Near dates, level 2 overlap (2 Jan): private branch near-dates (database only: 20270102000200 + rollback, 9 tests).
  No UI: a visual proposal goes to Aubrey first. Reciprocal switch (see the migration's header for the choices to
  confirm). Must not reach a production-backed build; add near_dates to appOnProduction HELD when the app calls it.
- Three chances (2 Jan): `python3 scripts/density/model.py --three-chances` (~10 s). The route-request package for
  decision 11 is the Claude Doc https://claude.ai/artifact/S4XCxdQ5Z1cm7W8dfF3Uf4 (nothing sent or stored).
