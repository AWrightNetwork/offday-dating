# Security and privacy register

Audit findings (2026-11-29 audit of the Claude artifact prototype) and their status in the new app.
"Fixed (DB-tested)" = enforced by the database and proven by an automated test in `tests/db/privacy.test.mjs`. Live verification happens in Phase 6.

| ID | Severity | Finding | Status | Evidence |
| --- | --- | --- | --- | --- |
| C1 | Critical | Outside users could not join | Fixed by design | Standalone app with its own email sign-in; to be proven in Test 2 (external account) |
| C2 | Critical | Any member could read any chat | Fixed (DB-tested) | "Nobody outside the match can read its messages" |
| C3 | Critical | Full routing and tour names exposed | Fixed (DB-tested) | "cannot list anyone else's routing", "Discover shows only shared stops", "Hide me from my own tour…" |
| C4 | High | Sender spoofing / posting into others' chats | Fixed (DB-tested) | "cannot send a message as someone else", "Nobody outside the match can post into it" |
| C5 | High | Likes and blocks public | Fixed (DB-tested) | "Likes are private", "Blocks are private" |
| C6 | High | No account deletion | Fixed (DB-tested cascade; API built) | "Deleting an account removes the member's data everywhere" |
| C7 | High | No age or crew verification | Partly fixed | DOB + 18+ constraint (tested); manual crew verification in admin; invites/approval gate (tested) |
| C8 | Medium | Photo metadata, orphaned files | Fixed (built) | Canvas re-encode strips EXIF; delete removes file |
| C9 | Medium | No report review | Fixed (built) | `/admin` report queue |
| C10 | Medium | Editors could change code | Fixed by design | Code changes only through GitHub; admin role is a database row, not code access |
| C11 | Low | Storage cap | Fixed by design | Postgres; free tier 500 MB |

## Rules that must hold for every future change
1. Never read another member's rows from a table directly; add a SECURITY DEFINER function returning safe columns.
2. Every new table: enable RLS, revoke defaults, grant only what is needed, add a test.
3. The service-role key is used only in `app/api/account/delete`, server-side.
4. Run `npm run test:db` before every merge (CI does this).

## Open items
- Email notifications and Supabase custom SMTP (the built-in email sender is rate-limited and not for production).
- Rate limiting on likes and messages (Supabase/Vercel free tiers have basic limits only).
- Supabase advisors to be run after the migration is applied.
- Legal review of privacy policy and terms.
