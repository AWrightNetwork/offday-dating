# Off Day: release checklist (first controlled internal release)

One list to go through before any build reaches phones beyond Aubrey's, and before any website release. Every line
needs its evidence (run link, test count, or Aubrey's approval with date) written on the execution board. Nothing here
is done by a session on its own: production changes, store submissions and invitations are Aubrey's.

## 1. Code and tests (a session can prepare and prove these)
- [ ] `npm run check` passes (types, lint, CSS, database privacy tests, unit tests including nativeParity).
- [ ] `npx next build` passes; `cd mobile && npx tsc --noEmit` passes.
- [ ] Android full journey passes on the exact commit (native-e2e), no skipped steps.
- [ ] Private-backend journey passes on the exact commit (e2e: backend, admin browser, push checks).
- [ ] iPhone simulator smoke test passes (ios-sim). iOS journey evidence is the TestFlight two-phone test (W15).
- [ ] Web and app changed together for every member-facing change, with a nativeParity check.

## 2. Privacy and data (check for every release, not only the first)
- [ ] Anything new kept on the device either names its member or is cleared by signOutHere (runbook rule; tests/unit/deviceStores.test.ts fails on any unlisted write).
- [ ] Signing out and deleting the account leave none of the member's notifications on the device: list, lock screen and app-icon number (S29; nativeParity, two-phone rows 3.7, 3.8).
- [ ] Any new service, data flow or on-device store has a privacy-policy check (W19 pattern). Nothing new is sent to
      a third party without Aubrey's approval (W16 holds: no analytics).
- [ ] Every new or changed member database function goes through the access gate (`f__core` plus wrapper); the
      "every member-callable function checks access first" test passes.
- [ ] Held-back migrations dated before what production has get a companion gate and a PGlite test of production's
      order.
- [ ] Any migration that changes seeded rows (roles, cities) is replayed at the end of supabase/seed.sql, so the test
      backend holds production's reference data; tests/db/seedOrder.test.mjs builds both orders and fails otherwise.
- [ ] Dates: no "today" from UTC and no date cut from a timestamp (runbook rule; nativeParity guards known screens).
- [ ] Forms follow the database's rules: any new text box that saves to the database is listed in
      tests/unit/formLimits.test.ts (limits read from the migrations), and any new age, length or date rule uses one
      shared helper that copies the database's exact rule (lib/birthDate is the model).
- [ ] Member travel data is never shared with partners (permanent principle, 18 Dec).
- [ ] Every address a visitor without an account can call (middleware PUBLIC_PATHS) stores nothing without a limit:
      the sign-in failure report is capped in the database (S33, W20); a new public route gets the same cap or a
      sign-in before it ships.
- [ ] Every route that changes something with a member's cookie refuses another site's request through crossSite
      (lib/sameOrigin, S34): an Origin from another host, "null" or garbage, or Sec-Fetch-Site cross-site.
      tests/unit/sameOrigin.test.ts fails on a new cookie route without it.
- [ ] Every delete of a stored file checks Storage's answer with fileRemoved (lib/photoRemove, S35): a refused or
      missed delete comes back with no error and an empty list. Delete the row that points at a file only after it.

## 3. Production changes (Aubrey approves each one separately)
- [ ] Each database change has its approval-register entry, its private-database evidence and a ready rollback
      script (W10, W13, W1, W2, W20; W3 is the website endpoint).
- [ ] Applied in one window, in the register's order, by Aubrey or with her explicit go-ahead for that window.
- [ ] After applying: browser and journey checks against the live site with team accounts only (level 7).

## 4. Builds and recipients
- [ ] The build's commit is named, and its app code matches a commit with a passing Android journey.
- [ ] Recipients confirmed before submission (TestFlight group membership checked by Aubrey); the Android link goes
      only to the approved testers.
- [ ] Nothing pushed to mobile-app (auto-submits) or main (deploys the website) without Aubrey's merge.

## 5. Safety operations ready
- [ ] Support and safety runbook current (SUPPORT-AND-SAFETY.md): report levels, holds, escalation, someone in danger.
- [ ] Admin can approve, ask for changes, decline and manage access without SQL (needs W13 live for people with no
      profile yet).
- [ ] Every admin has a profile (the decision log links to profiles).
- [ ] Account deletion works from both web and app (needs W3 live for the app).
- [ ] Safety words point at the right place: the danger line names today's city's number (S27), and Directions, Get a
      ride, Share My Date and calendars name the plan's city with its state or country (S28; sheet 7.4 and 5.16).

## 6. Monitoring and rollback
- [ ] Sentry (app, store builds only) and Vercel runtime errors checked read-only the day of release and the day
      after. The website has no Sentry reporting yet (recommendation on the board).
- [ ] Website rollback: previous Vercel deployment noted. Database rollback scripts at hand for each change applied.
- [ ] Two-phone test sheet run on the build (every row Pass, or a Fail with a defect logged and a decision).

## 7. People
- [ ] Everyone outside the internal group stays on the waitlist. Nobody on the waitlist is contacted.
- [ ] Pilot wording (W14) approved before any invitation; invitations are sent by Aubrey, not by a session.
