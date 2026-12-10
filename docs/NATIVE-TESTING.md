# Native app: internal testing process (iOS and Android)

Private testing only. Testers are the people on the access list (today: Aubrey, Krista, the info@ team account).
No build is shared outside that group, listed on a store, or sent by public link.

## How a build is made
1. A change to `mobile/**` is pushed to the `mobile-app` branch.
2. GitHub workflow `native-build.yml` type-checks, then starts two Expo builds:
   - **iOS** `production` profile, build number auto-increments. Auto-submits to App Store Connect when the
     App Store Connect API key is set up for EAS Submit (see "One-time owner setup").
   - **Android** `preview` profile: an installable APK for internal devices. Not uploaded to Google Play.
3. The result is posted as a comment on the commit (readable without the Actions pages).

## Checking status and submitting by hand
Push to the `native-ops` branch. Its workflow lists the latest Expo builds and, if `ops/request.json` names an iOS
build id, submits that build to TestFlight. It never builds and never touches Google Play.

## Getting a build onto a tester's phone
- **iOS:** TestFlight → app "Off Day Dating" → internal group "Team (Expo)". Add the build to the group;
  testers get it in the TestFlight app. Internal testers only. No external groups, no public link.
- **Android:** open the build's install link from Expo on the device (internal testers only), allow the install.
  Uninstall the previous build first if Android refuses the update.

## Release-candidate checklist (each build, each platform)
| # | Check | Pass when |
|---|---|---|
| 1 | Sign in with email code | 8-digit code accepted; wrong code shows the error |
| 2 | Account not on the access list | Sees "You're on the waitlist", can sign out, sees no member data |
| 3 | Crossroads | Same city runs as the website for the same account |
| 4 | Discover | Like and pass work; card leaves; nothing shown for blocked members |
| 5 | Matches and chat | Messages send and arrive both ways |
| 6 | Sign out and back in | Session restored; no data from the previous account |
| 7 | Crash-free | No crash in a 10-minute session |
Record results in the launch register (row N.01) with build number, device, tester and date.

## One-time owner setup (Aubrey)
- Expo → project offday → Credentials → iOS → com.offdaydating.app → App Store Connect API Key:
  choose the existing key Q77BKS36V7 for EAS Submit. After this, iOS builds reach TestFlight automatically.

## Rollback
A bad build is removed from the TestFlight group (iOS) or uninstalled (Android); testers reinstall the previous
build. Nothing in a native build changes the database.
