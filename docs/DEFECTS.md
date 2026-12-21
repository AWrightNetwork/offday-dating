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

## 2026-12-10 (native app)
| ID | Severity | Defect | Root cause | Fix | Prevention |
| --- | --- | --- | --- | --- | --- |
| N-CI1 | Medium (process) | The repo's code-style check failed on the app branch from the step 2 release until 3pm | Pre-release ran native checks and unit tests but not the full `npm run check` (lint) | Test rewritten lint-clean; all checks green | `scripts/prerelease.sh` runs everything CI runs; CI gained a native job; checklist forbids carrying a red check |
| N-UI1 | High | iOS: Crossroads opened scrolled under the top bar, hiding the menu and first card | iOS draws a see-through bar by default; lists didn't adjust insets | Solid bar + automatic insets, then tab screens without the bar | Real-device check in NATIVE-TESTING.md; full-app preview screenshots before release |
| N-UI2 | High | Native screens were functional shells, not the web's design (found by Aubrey on build 8) | The motion port changed feel, not layout; no screen-by-screen comparison with the web | Screens rebuilt to the web's layout | Each screen ships with a side-by-side web comparison and parity tests |
| N-UI3 | Medium | "Verified" badge on native Discover (retired model) | Native copied an older card | "Work checked" | Parity test blocks retired wording |
| N-UI4 | Medium | Segmented filter squashed; like buttons misplaced | Shared Press put layout styles on the inner view | Layout keys moved to the touchable | Visual check of every screen in the full-app preview |
| N-SEC1 | Medium | Native Sentry layer recorded network breadcrumbs that bypass scrubbing | SDK default | All native auto-breadcrumbs off | tests/unit/nativeMonitoring.test.ts |
| W-SND1 | Low (web, fixed on native-journey 21 Dec) | Web can play two sounds within a second, against the approved spec | Not implemented on web | One shared rule, lib/soundGate, used by web and app: never two sounds within a second, the match chime always plays (21 Dec). Live with the next website release | tests/unit/soundGate.test.ts; nativeParity checks both use the gate |
| W-COPY1 | Low (web and native) | Day page heading read "YOU’RE WORK DAY" for work and travel days | Label reused from the day-type list without rewording | One shared youreLine(): YOU’RE OFF / WORKING / TRAVELING on web and app (19 Dec) | nativeParity test |
| N-JOURNEY1 | High (native, fixing) | Builds 8–9 dead-end after matching: no plans, profiles, day page, route editing or onboarding | Screens were ported one at a time without a journey-level click-through check | Button-by-button audit; journey tests (two accounts) gate every release | Planning, chat, profiles, day page and route editing ported on native-journey |

## 2026-12-18 (found by the emulator and simulator journeys; all on `native-journey`, not yet released)
| ID | Severity | Defect | Root cause | Fix | Prevention |
| --- | --- | --- | --- | --- | --- |
| N-ED1 | High | App: saving Me → Edit profile always failed ("Could not save") | The app sent back a column members may not change | Shared helper sends only permitted fields (a6ac459) | Unit test against the database's permission list; emulator step 05e |
| N-KB1 | Medium | City suggestions opened under the keyboard (web and app) | List placed below the field without scrolling it into view | Field and list scroll above the keyboard (7f1ec81) | Emulator steps type a city with the keyboard open |
| N-CR1 | High | App crashed right after Unmatch | Two tab bars (old and new screen) asked for the same live-update channel; adding listeners to a subscribed channel throws | Each screen gets its own channel; shared chat channel replaces stale copies (0d1221e) | Emulator step 05g; app errors now captured in results |
| N-SH1 | High | Android, phone-sized screens: the bottom of a sheet couldn't be reached, hiding "Send plan" / "Send new time" (also end of Paste schedule, long role lists) | A second scroller inside the sheet's own; the outer wasn't height-limited | The sheet is the only, height-limited scroller (22052cc) | tests/unit/sheetScroll.test.ts (fails on the old code); emulator step 05b2 |
| N-SI1 | Medium | Sign-in did nothing (no message) if verifying the code threw, e.g. connection drop or the phone failing to save the session | Unhandled rejection in verify | Clear message: "We couldn’t sign you in…" (03ff9a8) | iOS journey asserts the outcome of Sign in |
| N-SI2 | Low | iPhone: the email keyboard could cover the sign-in button; offline gave only a shake | No way to close the keyboard; thrown network error not caught | Tap outside closes it, Send key sends, offline message shown (961162e) | iOS smoke flow |
| N-CAL1 | Medium | iPhone: Add to calendar opened Google Calendar's web page | Same link on both platforms | The phone's own New Event screen, right time in the plan's city; no calendar access requested (774a8cf) | tests/unit/calendarEvent.test.ts (zones, clock changes, phone zone) |
| A-ADM1 | High (pilot) | Admin: letting in someone without a profile failed; dashboard always showed 0 waiting | Decision-log link needs a profile; retired status counted | Fixed on branch; live needs W13 | Admin browser test 10/10 |
