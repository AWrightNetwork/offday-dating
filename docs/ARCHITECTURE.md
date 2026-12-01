# How the Off Day code is organized

Short rules so the app stays in small, findable pieces as it grows.

## Where things go
| Folder | What lives there |
| --- | --- |
| `app/` | One folder per screen. A screen loads data and arranges components; it shouldn't hold long blocks of markup. |
| `components/` | Pieces used on screens. Used on more than one screen → here, not copied (e.g. `PersonRow`, `ShareDateSheet`). `components/admin/` holds the admin sections. |
| `lib/` | Plain logic with no screen code: dates, overlap labels, city runs, starters, scam signals, sharing. Anything with rules gets a unit test in `tests/unit/`. |
| `app/styles/` | One style file per area. A class name gets its base style in one file only (`npm run test:css` enforces this). |
| `supabase/migrations/` | Every database change, numbered, never edited after it's live. Who-can-see-whom lives in one function, `pair_visible()`; everything else calls it. |
| `tests/db/` | Privacy and safety tests against the real migrations. A new table or function fails the test until it's listed and tested. |

## Size guide
- A screen file over ~250 lines, or a component doing two jobs, gets split.
- If you copy a block a second time, make it a component or a `lib/` function instead.

## Before every release (automatic)
`npm run check` runs types, code style (zero warnings), style-name clashes, the database privacy tests and the unit tests.
It runs on GitHub for every change, and Vercel runs it before each build (`vercel-build`), so a failing check stops the release.
