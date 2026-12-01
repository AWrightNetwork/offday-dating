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
- `pair_visible(viewer, target)` is the single visibility rule: neither on a safety hold, target not snoozed, not blocked either way, compatible Dating/Friends/Both mode, and not hidden by same tour or same company. `can_discover` (both approved + `pair_visible`) and `my_route_count` both use it.
- `shared_stops(a, b)` returns only the dates and cities two members share, from today in each city's time zone. No other stop is ever exposed.
- Likes, passes and blocks are written only through `like_member`, `pass_member`, `block_member`.
- Messages: policy requires `sender_id = auth.uid()` and an active, unblocked match (`can_send_in`). `sender_id` cannot be set by the client (column privilege).
- Members cannot change their own `status`, `verification` or `birth_date` (column privileges).

## Application
Next.js App Router. `middleware.ts` refreshes the Supabase session and redirects signed-out visitors. `lib/session.ts` sends members without a profile to onboarding and unapproved members to the invite screen. Account deletion runs server-side in `app/api/account/delete` with the service-role key (server-only env var).

## Environments
- Production: Supabase `mbfzhkphtkcvljdzebop` + Vercel production.
- Development: local Next.js against the same project until a second free project or Supabase branching is approved (branching is a paid feature). Vercel preview deployments for every branch.

## Cities (2026-11-30)
- `public.cities` holds featured cities (hand-added, always loaded by the schedule reader) and ~24k GeoNames cities (CC BY 4.0; attribution kept in `data/world-cities.json`).
- `metro_id` links a suburb to its metro (nearest featured or 300k+ city within 40 km, same country, chains collapsed). A trigger saves every stop under its metro, so matching code compares a single city id.
- Search: `search_cities(q)` (members only). Unknown places in pasted schedules: `guess_cities(places[])`.
- Loading: `/api/admin/import-cities` (admin session required; service role on the server) calls `import_cities`, `link_city_metros`, `set_featured_city_geo` (service_role only). Idempotent.
- Limit: `cities.id` is smallint (max 32,767). Widen to integer before adding more than ~8k further cities.

## How the code is organized

Short rules so the app stays in small, findable pieces as it grows.

### Where things go
| Folder | What lives there |
| --- | --- |
| `app/` | One folder per screen. A screen loads data and arranges components; it shouldn't hold long blocks of markup. |
| `components/` | Pieces used on screens. Used on more than one screen → here, not copied (e.g. `PersonRow`, `ShareDateSheet`). `components/admin/` holds the admin sections. |
| `lib/` | Plain logic with no screen code: dates, overlap labels, city runs, starters, scam signals, sharing. Anything with rules gets a unit test in `tests/unit/`. |
| `app/styles/` | One style file per area. A class name gets its base style in one file only (`npm run test:css` enforces this). |
| `supabase/migrations/` | Every database change, numbered, never edited after it's live. Who-can-see-whom lives in one function, `pair_visible()`; everything else calls it. |
| `tests/db/` | Privacy and safety tests against the real migrations. A new table or function fails the test until it's listed and tested. |

### Size guide
- A screen file over ~250 lines, or a component doing two jobs, gets split.
- If you copy a block a second time, make it a component or a `lib/` function instead.

### Before every release (automatic)
`npm run check` runs types, code style (zero warnings), style-name clashes, the database privacy tests and the unit tests.
It runs on GitHub for every change, and Vercel runs it before each build (`vercel-build`), so a failing check stops the release.
