# Backups and restore (production database)

Status 31 Dec 2026: **proposed**. Nothing here has been done to production. Production (mbfzhkphtkcvljdzebop) is on
Supabase's Free plan (docs/ARCHITECTURE.md, docs/COSTS.md), and sessions can't read its settings (get_project refused
31 Dec, as list_migrations was on 18 and 30 Dec).

## What the plans give (Supabase docs, read 31 Dec)
- Free: **no automatic backups**. Supabase recommends exporting with the CLI and keeping off-site copies. Logs kept 1 day.
  A Free project pauses after a week with no activity.
- Pro (about $25 a month): a backup every day, the last 7 kept, restored from the dashboard (Database → Backups). Logs
  kept 7 days. Point-in-time recovery (to the second) is a paid add-on on top; not needed for wave 1.
- On every plan: **photo files are not in any database backup** (only their rows are). Restoring an old backup does not
  bring back files deleted since, and a restore into a new project doesn't move the files at all.
- A restore replaces the whole database: everything after the backup point is lost, and the project is down while it runs.

## Recommendation
Pro before the first production change window (W13, from 5 Jan), so every window has a backup from that morning, and in
any case before wave 1 (14 Feb). Its cost and the plan change are Aubrey's decision.
Fallback if not: Aubrey exports the database on her own computer before each window and weekly after launch (steps
below; they need the database password, which stays with her). Slower, and the drill shows it needs a repair step.

## Before every production change window (with Pro)
1. Dashboard → Database → Backups: note the time of the latest daily backup. If it is more than a day old, stop.
2. Run 1-verify-after-restore-READ-ONLY.sql (supabase/release/restore) and write down its counts. This is the "before".

## If a restore is ever needed
1. Turn the emergency pause on (once it is in production) or put the website in maintenance, so nothing is written.
2. Decide the restore point: the latest backup before the problem. Everything after it is lost, including messages.
3. **Deletions since the backup come back.** Account deletion keeps no record, by design. Before restoring, open the
   auth logs (Logs → Auth, kept 7 days on Pro) and list the accounts deleted since the backup point (the admin
   delete-user requests; not yet confirmed that they show there: check on the first Pro day with a team test account). After the restore, delete those accounts again, the same way the app does (photos first).
   A member who deleted their account must never reappear.
4. Restore from the dashboard (Supabase backup) and wait for the notice that it finished.
5. Run 1-verify-after-restore-READ-ONLY.sql. Every *_ok must be true; compare the counts with the "before".
6. Photos: rows whose file was deleted after the backup show the member's letter (31 Dec fallback). No action needed.
7. Re-delete the accounts from step 3, check again, then turn the pause off.
8. Tell affected members only with Aubrey's approval (operations pack, incidents).

## Do-it-yourself export (fallback, Free plan)
Export (on Aubrey's computer, with the Supabase CLI and the database connection string):
`supabase db dump --db-url "$DB" -f roles.sql --role-only`, then `-f schema.sql`, then
`-f data.sql --use-copy --data-only`, plus migration history: `-f history_schema.sql --schema supabase_migrations` and
`-f history_data.sql --use-copy --data-only --schema supabase_migrations`. Keep the files encrypted, off this laptop's
sync folders; they hold every member's data.
Restore into a new or emptied project: apply roles.sql on its own (Supabase's own roles already exist; see the drill),
then schema and data in one transaction with `SET session_replication_role = replica`, then migration history, then
**2-repair-after-logical-restore-CHANGES-PRODUCTION.sql**, then the check. The export leaves out our rules in
Supabase's auth and storage areas (the photo rules, including the access gate on photos, and the new-account alert);
without the repair, photos would have no privacy rules.

## Drill
.github/workflows/restore-drill.yml (push native-journey's head to the restore-drill branch): builds a throwaway
database from our migrations with three test accounts and a photo file, exports it as above, restores it into a second
empty throwaway database, and runs the check before and after the repair. Level 4 evidence for the fallback route and
for the check itself. A Supabase dashboard restore can only be drilled on a paid project.
