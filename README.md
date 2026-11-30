# Off Day Dating

Dating and social app for people who live on the road. **Match by routing, not location.** Same city, same off day.

Standalone project. Not part of A Wright Network (AWN): separate repository, Supabase organization and project, and Vercel project.

## Stack
- Next.js 15 (App Router, TypeScript) on Vercel
- Supabase: Postgres, Auth (email magic link), Storage (private `photos` bucket), Realtime
- All privacy rules are enforced in the database (`supabase/migrations`), never in the browser

## Run locally
```bash
npm ci
cp .env.example .env.local   # fill in the Supabase URL and publishable key
npm run dev
npm run test:db              # 33 privacy tests against an in-memory Postgres
```

## Project records
| Record | File |
| --- | --- |
| Technical architecture | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Feature completion | [docs/FEATURES.md](docs/FEATURES.md) |
| Security and privacy | [docs/SECURITY.md](docs/SECURITY.md) |
| Bugs and defects | [docs/DEFECTS.md](docs/DEFECTS.md) |
| Roadmap | [docs/ROADMAP.md](docs/ROADMAP.md) |
| Test results | [docs/TESTING.md](docs/TESTING.md) |
| Costs | [docs/COSTS.md](docs/COSTS.md) |
| Releases | [docs/RELEASES.md](docs/RELEASES.md) |
| Moderation procedure | [docs/MODERATION.md](docs/MODERATION.md) |
