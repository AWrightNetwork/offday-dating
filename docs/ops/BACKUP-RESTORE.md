# Backups and restore (production database)

Status 2 Jan 2027: Pro **approved** (1 Jan), not yet activated; the rest is **proposed**. Nothing here has been done to production. Production (mbfzhkphtkcvljdzebop) is on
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

## Decision (1 Jan 2027)
Pro **approved** by Aubrey (about $25 a month). She activates it herself in Supabase billing, after confirming three
things on the billing screen: the exact monthly cost for this project, that the spend cap is on, and that nothing else
is being added. No point-in-time recovery, no other add-ons.

What to expect on that screen (supabase.com/pricing and the KB "database-only cost", read 2 Jan):
- Pro is $25 a month and includes $10 of compute credits, "enough to cover one Micro instance". One project on Micro
  therefore costs $25 in total. Check that production shows **Micro**; a bigger size is charged above the credits.
- Each **other** project in the same organization is billed its own compute, "from $10/mo". Off Day Test is in its own
  free organization (OffDay Test), so it should not add to this bill; if the screen lists it under the Pro organization,
  stop and ask.
- The spend cap is "enabled by default" on Pro. Supabase doesn't say exactly which charges it covers; keep it on.
- Included: 8 GB database disk, 100 GB photo storage, 250 GB egress. Wave 1 uses a tiny fraction of each.
- Point-in-time recovery would be $100 a month: not needed.

## Database backup strategy
- **What protects it:** Supabase's daily backup (Pro), last 7 kept, restored from the dashboard (Database → Backups).
  Plus every production change has its own tested rollback script (supabase/release/W*), which is the first tool for
  a bad change: a rollback loses nothing, a restore loses everything since the backup.
- **Before every production change window:** the steps in the next section. No window runs without a backup under a
  day old.
- **Weekly after launch:** Aubrey notes that the latest backup exists (one line in the operations log). From wave 2,
  reconsider a monthly do-it-yourself export kept off Supabase (below), so a lost project or account isn't the end.
- **Restore choice:** rollback script first; dashboard restore only for data loss or corruption a rollback can't undo.
- **Privacy in a restore:** deletions since the backup come back (accounts, photos, messages). The restore steps below
  re-delete them before members are let back in.
- **Tested:** the check and the do-it-yourself route on two private databases (restore drill, level 4). A dashboard
  restore can only be drilled on a paid project: once Off Day Test or another paid project exists, drill it once there,
  never on production.

## Photo backup strategy
- **What protects them today:** Supabase Storage itself (files are kept on durable cloud storage). **No database backup
  contains photo files**, on any plan; a restore brings back photo rows, not files.
- **Recommendation for wave 1: no separate copy of members' photos.** A copy would be a second place holding every
  member's face, outside the deletion path: a member who deletes a photo or their account would still exist in it,
  which breaks the promise that deletion removes their photos. Photos are also the easiest data to replace: a member can
  add them again in a minute, and a missing file already shows the member's letter (31 Dec fallback), never a broken
  image.
- **What we guard instead is our own mistakes:** photo files are only deleted by the member (Edit profile) and by
  account deletion, both checked with fileRemoved (29 Dec), and no production change touches the photos bucket. A
  change that would must say so in its package and add its own before/after file count.
- **If files are ever lost:** pause (once live), list the affected members from the photo rows whose file is missing
  (read-only), remove those rows so profiles don't wait on a file that isn't there, and, with Aubrey's approval only,
  ask those members to add their photos again.
- **Revisit** before 100 members, or if a lawyer or Aubrey wants a copy: it would need to be encrypted, kept in one
  place, and pruned on every photo and account deletion (its own approval).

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
6. Photos: rows whose file was deleted after the backup come back without their file (they show the member's letter).
   Remove those rows (the member had deleted that photo), so a deleted photo is never counted or re-offered.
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
