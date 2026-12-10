# Release checklist (web and native)

Enforced by `scripts/prerelease.sh <target> <candidate>`, which runs everything CI runs. Nothing ships unless it prints
`PRE-RELEASE: PASS` and every check on the target branch is green. No known failing check is carried forward: a red
check on any branch is fixed before the next release on that branch.

## Before release
1. **Approval:** Aubrey's explicit approval names what ships (each production database change separately).
2. **Scope:** the changes listed by the script are exactly the approved ones, and the release is a fast-forward.
3. **Checks:** `scripts/prerelease.sh` passes (web types, lint, CSS, privacy tests, unit tests and web-vs-native
   consistency tests, web build, native clean install and types, sounds match the web).
4. **Behaviour:** the step's demo and its behaviour tests pass (recorded in the step's report).
5. **Rollback point:** branch `rollback/<name>` pushed at the current target before the release.

## After release
6. **CI:** every check on the released commit is green (read via commit check runs).
7. **Native builds:** the build comment shows both builds succeeded and the iOS submission was scheduled.
8. **Build ledger:** record the build in the launch register's build table under the right state:
   - **Submitted:** sent to App Store Connect / built on Expo.
   - **Processed:** shows in TestFlight as Testing (Team (Expo) is added automatically).
   - **Tested:** a named tester ran docs/NATIVE-TESTING.md on a real device; record the device and the results.
   A build is never called tested until a person has run it on a phone.

## Branches
- `main`: the website (merging deploys production). `mobile-app`: the native app (pushing builds and submits to
  TestFlight internal). Feature work on its own branch (`native-step3`, `native-screens`, …), never directly on either.
- `rollback/*`: the state before each native release. Website rollback is the previous Vercel deployment.
