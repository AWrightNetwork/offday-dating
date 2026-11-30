# Technical architecture

| Layer | Choice | Where |
| --- | --- | --- |
| Source control | GitHub `AWrightNetwork/offday-dating` (private) | github.com |
| Database, auth, storage, realtime | Supabase project `mbfzhkphtkcvljdzebop`, org "Off Day Dating" (Free plan), us-east-1 | supabase.com |
| Hosting | Vercel project `offday-dating` (`prj_1xwQGJoAbLYVIFUAocsEmFIu5PSd`), deployments protected by Vercel login until launch | vercel.com |
| Domain | App at app.offdaydating.com (GoDaddy CNAME app → Vercel). offdaydating.com and www stay on the GoDaddy landing site. | godaddy.com |

Separation from AWN: different GitHub repo, different Supabase organization and project, different Vercel project, no shared credentials or data.

## Data model
`supabase/migrations/20261130000100_core_schema.sql`

| Table | Purpose | Who can read |
| --- | --- | --- |
| profiles | Member profile, private discretion fields, status, verification | Own row; admins |
| photos | Photo records (files in private `photos` bucket) | Own rows; others via `get_profile_card` + storage policy |
| stops | Routing: date, canonical city, show/off/travel | Own rows only |
| cities, role_categories | Reference lists | Signed-in members |
| likes, passes, blocks | Member actions | Own outgoing rows only |
| matches | Mutual likes | The two participants |
| messages | Chat | Participants; send only in an active, unblocked match, as yourself |
| reports | Safety reports | Reporter; admins |
| notifications | Match and message alerts | Own |
| invites, invite_redemptions | Founding-member invites | Nobody directly; `redeem_invite()` |
| admins | Admin list | Admins |

## How privacy is enforced
- Members can only read their own rows. Information about other members comes from `SECURITY DEFINER` functions that return safe columns only: `discover_feed`, `get_profile_card`, `crossroads`, `my_matches`.
- `can_discover(viewer, target)` is the single visibility rule: both approved, target not snoozed, not blocked either way, compatible Dating/Crew/Both mode, and not hidden by same tour or same company.
- `shared_stops(a, b)` returns only the dates and cities two members share, from today in each city's time zone. No other stop is ever exposed.
- Likes, passes and blocks are written only through `like_member`, `pass_member`, `block_member`.
- Messages: policy requires `sender_id = auth.uid()` and an active, unblocked match (`can_send_in`). `sender_id` cannot be set by the client (column privilege).
- Members cannot change their own `status`, `verification` or `birth_date` (column privileges).

## Application
Next.js App Router. `middleware.ts` refreshes the Supabase session and redirects signed-out visitors. `lib/session.ts` sends members without a profile to onboarding and unapproved members to the invite screen. Account deletion runs server-side in `app/api/account/delete` with the service-role key (server-only env var).

## Environments
- Production: Supabase `mbfzhkphtkcvljdzebop` + Vercel production.
- Development: local Next.js against the same project until a second free project or Supabase branching is approved (branching is a paid feature). Vercel preview deployments for every branch.
