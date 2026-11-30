# Testing results

## Database privacy tests: 33 / 33 passed (2026-11-29)
Command: `npm run test:db`. Runs the real migration in an in-memory Postgres (PGlite) with stand-ins for Supabase's `auth` schema, then attempts each forbidden action as a signed-in member or anonymous visitor.

```
PASS  Anonymous visitors cannot read profiles
PASS  Anonymous visitors cannot call discover
PASS  Under-18 birth date is rejected
PASS  A member cannot create a profile for someone else
PASS  A member cannot approve or verify themselves
PASS  A member cannot change their birth date after signup
PASS  A member reads only their own profile row (tour name, company, birth date stay private)
PASS  A member cannot list anyone else's routing
PASS  A member cannot add stops to someone else's routing
PASS  Internal helpers (shared_stops, can_discover) cannot be called directly
PASS  Pending (unapproved) members see nobody and are seen by nobody
PASS  Non-admins cannot approve members or create invites
PASS  A founding invite approves the member who redeems it, once
PASS  Discover shows only shared stops, never the rest of a member's routing
PASS  Shared cities sort first in Discover
PASS  Hide me from my own tour is enforced in the database (spelling-insensitive)
PASS  Snoozed members disappear from Discover and Crossroads
PASS  Dating-only and crew-only members do not see each other
PASS  Reveal city on the day hides a far-off overlap until the day before
PASS  Likes are private: the liked member cannot see who liked them
PASS  A member cannot write likes directly (no faking a like)
PASS  A mutual like creates one match and notifies both members
PASS  Matched members can message each other
PASS  A new message notifies the other member
PASS  Nobody outside the match can read its messages
PASS  Nobody outside the match can post into it
PASS  A member cannot send a message as someone else
PASS  Members cannot see other people's matches
PASS  Blocking ends the match and stops all contact both ways
PASS  Blocks are private: the blocked member cannot see the block
PASS  Reports reach admins, not the reported member
PASS  Non-admins cannot read the member queue
PASS  Deleting an account removes the member's data everywhere

33/33 privacy tests passed
```

Limits: PGlite stands in for Supabase. Storage and realtime policies are not covered here; they are tested live in Phase 6.

## Build
`next build` passes with TypeScript strict mode (2026-11-29).

## Phase 6 plan (not yet run)
1. Two independent accounts: overlapping routing, discover, like, match, chat; confirm each cannot see the other's routing beyond shared days.
2. External account outside Aubrey's organization.
3. Security: repeat forbidden actions against the live API with a member's token.
4. Five-person pilot.
5. Founding 50 only after the pilot passes.
