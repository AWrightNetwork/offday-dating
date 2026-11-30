# Bug and defect register

| ID | Severity | Defect | Status | Evidence |
| --- | --- | --- | --- | --- |
| D1 | High | Profile overwritten on slow connection | Fixed (built) | Onboarding checks for an existing profile first and only ever inserts; `birth_date` not updatable |
| D2 | High | Chat stopped after 300 messages | Fixed (built) | Loads newest 50, "Load earlier" pages back by id |
| D3 | Medium | Free-text cities never matched | Fixed (built) | Canonical city list |
| D4 | Medium | First liker not told about the match | Fixed (DB-tested) | Both members get a match notification |
| D5 | Medium | No notifications | Partly fixed | In-app notifications + realtime badge (tested); email pending |
| D6 | Medium | Pass permanent | Open | Passes are deletable by the member; no UI yet |
| D7 | Low | "Unread" dot meant "any match" | Fixed (built) | Dot driven by unread notifications |
| D8 | Low | Tabs overwrote likes | Fixed by design | One row per like, no whole-list writes |
| D9 | Low | Local "today" | Fixed (built) | Upcoming computed per city time zone in SQL |
| N1 | High | New: members with no tour name were invisible to members who hid from their tour (NULL comparison) | Fixed (DB-tested) | Found by tests 2026-11-29; `coalesce` in `can_discover` |

## 2026-11-30
- D-PDF-WORKER (fixed before release): the sign-in middleware also guarded `/pdf.worker.min.mjs`, so the PDF reader got the sign-in page instead of its worker. Static `.mjs` and `.ico` files are now excluded from the guard. Found by a headless upload test with a real 14-page routing.
- D-DEPS (open, low): `npm audit` reports postcss advisories inside Next.js 15's build tooling (processes only our own CSS, never member input). Fix: upgrade to Next.js 16 in a dedicated change with full retest.
