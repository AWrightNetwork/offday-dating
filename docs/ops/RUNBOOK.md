# Off Day: working-session runbook

Read this at the start of every autonomous working session, after the execution board. It holds what a fresh session
needs to carry on without re-learning: where things are, how to build and test, and what must never happen.

## Where things are
- Execution board (tasks, status, evidence, approvals, daily log): Claude Doc "Off Day execution board",
  project 3d61f7ad-337e-420f-b3f9-73ebd4ccf889, node 324335e7-d1aa. Read first, update last.
- Journey levels per item: Claude Doc "Off Day recovery roadmap", project 2b9b84fc-4dbc-488a-a74a-d15de32fcb1f,
  node 709e8203-875a, status table m265gwfgz3f.634.
- Design mockups: artifact c6f5fa3f-7008-4fae-abdb-0a304a5cc210 (Design canvas). Design review: Claude Doc ebb5c6b3-095e-4af7-954a-6bc9e4ed682e.
- Two-phone test log (sheet): artifact 1d334ec8-690e-46b0-899e-85bcd9bfc6a0.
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
- Web: `npm ci && npm run check && npx next build` at the repo root (check = types, lint, CSS, 138 database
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
- Emulator journey (board A1) not built yet: plan is Maestro flows on an Android emulator in Actions, app built
  pointing at the private Supabase from e2e.yml (host 10.0.2.2), the second member driven by the test harness.
- CI on mobile-app has the same hashFiles bug; it is fixed when native-journey is merged into it at release.
