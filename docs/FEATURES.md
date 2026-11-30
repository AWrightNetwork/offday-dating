# Feature completion register

Status: BUILT = code complete and type-checked; DB-TESTED = enforced by database and passing automated tests; LIVE-TESTED = verified on the deployed app with real accounts.

| Feature | Status | Evidence |
| --- | --- | --- |
| Sign up / sign in (email link) | BUILT | `app/login`, `app/auth/callback` |
| Profile create and edit | BUILT, DB-TESTED | `ProfileForm`; tests: own-row only, no self-approval |
| Date of birth, 18+ | BUILT, DB-TESTED | `adults_only` constraint; birth date not editable |
| Photos (private, metadata stripped) | BUILT | `PhotoManager`, storage policies |
| Routing add/edit/remove, day types | BUILT, DB-TESTED | `RoutingEditor`; tests: no access to others' stops |
| City normalization | BUILT | Canonical `cities` list (fixes audit D3) |
| Time zones | BUILT | Upcoming computed in each city's zone; dates shown as calendar dates |
| Discover, shared stops first | BUILT, DB-TESTED | `discover_feed()` |
| Like / pass / mutual match | BUILT, DB-TESTED | `like_member()`, match + notifications |
| Crossroads | BUILT, DB-TESTED | `crossroads()` |
| Private messaging, realtime, pagination | BUILT, DB-TESTED | chat page; tests: outsiders can't read or post, no spoofing |
| Match and message notifications (in app) | BUILT, DB-TESTED | `notifications` + realtime badge |
| Email notifications | NOT STARTED | Needs an email provider (see COSTS) |
| Hide from own tour / company | BUILT, DB-TESTED | `can_discover()` |
| Hide tour name | BUILT, DB-TESTED | Tour name never leaves the database |
| Reveal city on the day | BUILT, DB-TESTED | `shared_stops()` |
| Snooze while home | BUILT, DB-TESTED | |
| Dating / Crew friends / Both | BUILT, DB-TESTED | |
| Block and report | BUILT, DB-TESTED | `block_member()` |
| Admin: approvals, verification, reports, invites | BUILT, DB-TESTED | `/admin`, admin functions |
| Founding invites | BUILT, DB-TESTED | `redeem_invite()` |
| Account deletion | BUILT, DB-TESTED (cascade) | `/api/account/delete` |
| Privacy policy, terms | DRAFT | Needs legal review |
| Off-day planner | NOT STARTED | After pilot |
| Off Day+, Festival Mode, native apps | DEFERRED | Not before the core is proven |

LIVE-TESTED on 2026-11-29 (Test 1, two accounts): sign-in, profile, invite redemption, routing overlap, photo upload, Discover, like, match, messaging, notifications, admin.
