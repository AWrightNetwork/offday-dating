# Release checklist (every production release)

1. `npm run check` passes on the exact commit (typecheck, lint, CSS, database tests, unit tests).
   The database tests include the access-gate structure tests: they fail if any member function or
   table is not behind the access list.
2. Vercel preview and GitHub CI are green on that commit.
3. Access check against production BEFORE merging: run `scripts/access-check.sql` (it changes nothing).
   Result must be `ACCESS_CHECK PASS`. Anything else: stop.
4. Aubrey merges the pull request (Claude cannot merge to main by design).
5. After the deploy: live sign-in page loads, a team account reaches Crossroads, Vercel runtime errors are
   empty for 15 minutes, and the access check is run again.
6. Record the release, commit, deployment id and checks in the launch register.
Rollback: promote the previous Vercel deployment; run the migration's rollback script if one was applied.
