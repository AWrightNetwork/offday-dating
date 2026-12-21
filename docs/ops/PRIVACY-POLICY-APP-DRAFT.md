# Privacy policy: what the apps add (draft, 21 Dec, not live)

The live privacy policy (app/privacy/page.tsx) was written for the website. The iPhone and Android apps do four things
it doesn't describe. This is a draft for Aubrey, to be decided together with W4 (legal view of data kept after
deletion). Nothing here is on the website; the policy changes only when Aubrey approves the wording and a website
release carries it.

## Gaps found (checked against the code on native-journey, 21 Dec)

| What the app does | Where in the code | Policy today |
| --- | --- | --- |
| Photos are resized and re-encoded on the phone before upload (removes location and camera data) | mobile/src/components/PhotoManager.tsx | Says "in your browser" only |
| Photos you have seen are kept on the phone so they open quickly, and removed when you sign out or delete your account | mobile/src/components/Photo.tsx, mobile/src/lib/photoDisk.ts | Not mentioned |
| Phone notifications: a device token is stored with your account and sent through Expo's push service (Apple and Google deliver it); no message text on the lock screen; forgotten on sign-out | mobile/src/lib/push.ts, app/api/push/dispatch | Not mentioned |
| Crash reports go to Sentry from store builds only: no names, emails, messages, places or screenshots; scrubbed first | mobile/src/lib/monitoring.ts, lib/sentryPrivacy.ts | Not mentioned |
| Sounds and vibration choices are stored on the device only | lib/feedback.ts, mobile/src/lib/feedback.ts | Not mentioned (no personal data; optional line) |

## Proposed wording (plain, same voice as the live page)

**Photos** (replaces the current paragraph):
Photos are resized and re-encoded on your phone or in your browser before upload, which removes location and camera
data. They are stored privately and shown only to members allowed to see your profile. To keep the app fast, photos
you have already seen are kept on your phone. They are removed from the phone when you sign out or delete your
account.

**Notifications** (new section):
If you turn on notifications, we store a code for your phone or browser with your account so we can send them. App
notifications go through Expo's push service and are delivered by Apple or Google. Notifications never show message
text on your lock screen. Signing out, turning notifications off, or deleting your account removes the code.

**Crash reports** (new section):
The apps send crash and error reports to Sentry so we can fix problems. Reports are cleaned before they leave your
phone: they carry no name, email, messages, places or screenshots.

**Where data is stored** (add one sentence):
App notifications go through Expo, and crash reports are kept by Sentry, both in the United States.

## Open questions for Aubrey

1. Approve the wording above, or send it with W4 for the legal view.
2. Sentry's region: check the Sentry organisation's data region before stating "United States".
3. Ship with the next website release (same window as W3, account deletion from the app).
