# Physical-device test plan (level 6)

What the simulators can't prove, checked on real phones by the internal group only (Aubrey, Krista). Results go in
the two-phone test log sheet, tab "Native app (two phones)" (Result dropdown, one row per check). A check passes only
when it works on both phones it applies to.

## Before it can start (approvals)

| Needed | Why | Register |
|---|---|---|
| Plan-accept guards, admin fixes, Suggest a time, account deletion live | The phones talk to the real backend; these must be in it | W10, W13, W1, W3 |
| iPhone build to Aubrey and Krista through TestFlight (internal group only) | The only way to put a test build on an iPhone | W6, W9 |
| Android test build to the same two phones (installed by hand, internal only) | Same, for Android | W9 |
| Two team test accounts on the access list | Nobody outside the group can sign in | (Admin → Access list, after W13) |

Everyone else stays on the waitlist. Nothing goes to a store.

## Phones

- 1 iPhone, recent iOS (Aubrey's or Krista's).
- 1 Android, ideally mid-range and a year or two old. That is where speed problems show.
- If possible, one small-screen phone (iPhone SE or mini size) for the keyboard and safe-area checks.

## Session 1: one phone each, about 45 minutes

1. **Install and first open.** The app opens at sign-in in under 3 seconds, with no white flash or crash.
2. **Sign-in with a real email.** The code arrives within a minute. On iPhone, the code is offered above the keyboard
   from Mail. Close the app and reopen it: you're still signed in.
   - Sign-in look (U1/U2, merged 23 Dec, in the next build): the blue hero with the white logo and the Fraunces
     headline. Tap the email box: the hero folds to just the logo and the email box and button stay above the keyboard,
     with nothing under the status bar. Same on the code screen, where the number pad must not cover the code box.
     Check on the smallest phone available (iPhone SE size is the hard case; the emulator check was 320×640).
   - Close the keyboard (tap outside or the return key): the hero comes back without a jump.
   - Onboarding step 1: the "Home base" field has the same space above it as the fields around it.
3. **Onboarding with your own photos.**
   - Pick an iPhone photo (HEIC) and a screenshot. Both upload. Location data is removed (the admin checks the
     stored file).
   - Choose your birth date on the phone's own picker. The latest date it offers is today's date 18 years ago
     (exactly, not a day before or after); Continue stays off for anything later (22 Dec pm fix, same as the
     database's 18+ rule).
   - Type a city with the keyboard open. The suggestions stay visible.
   - Photo access: on iPhone choose "Limited access" and allow only two photos; only those two show and one uploads.
     Then deny photo access (Settings) and tap Add photo: a clear message says how to allow it, no crash.
   - Add three photos, remove one, set another as the main photo. The order holds after closing the app.
   - A large photo (a 48-megapixel iPhone shot or a long panorama) uploads within 15 seconds on mobile data.
4. **Leave mid-setup.** Leave the app at the Photos step for 5 minutes, or switch apps, then come back. It resumes at
   the same step.
5. **Look and feel.**
   - Turn on the phone's dark mode. The app stays light and readable, including the clock and battery icons.
   - Set the largest text size. Nothing is cut off on sign-in, Crossroads, a chat or a plan.
   - Rotate the phone. The app stays upright.
6. **Sound and vibration** (Me → Notifications and feel). Volume up, ringer on.
   - Sounds on: a like, a sent message and a save each play their soft sound; "Hear them" plays Like, Message and
     Match. With the iPhone silent switch on (or Android on vibrate/silent), none play.
   - Sounds off: nothing plays anywhere, including the match chime.
   - Vibration on: a tap on a match and when something fails (send in airplane mode). Vibration off: no taps.
   - Reduce motion: turn it on in the app, then separately in the phone's settings. Screens fade instead of sliding;
     the match moment still shows, without the zoom. With the phone's setting on, the app's switch says so.
   - Play music in another app, then use Off Day with sounds on: the music keeps playing (Off Day's sounds mix in;
     they never pause it).
7. **Screen reader quick pass (VoiceOver or TalkBack).** Sign-in, Like, Send and Report can be reached and each says
   what it does.
8. **One-handed use.** The bottom tabs, Like and Send can be reached with the thumb on a large phone.

## Session 2: two phones together, about 60 minutes

The admin approves both profiles in Admin on the website first. Both phones are set to the same city on the same day
with an off day.

1. **Crossroads.** Each phone sees the other. A like on both makes a match, and both see "It's a match".
2. **Push notifications** (real phones only).
   - Phone A messages. Phone B gets a notification when the app is closed and when it is in the background.
   - Tapping the notification opens that chat.
   - The lock screen shows who and what kind of thing ("Bea: Sent you a message"), never the message text, a place or a
     plan time.
   - Turning on Notifications in Me asks the phone's permission once. If you refused it, the row says notifications
     are blocked and how to allow them, and nothing else breaks.
   - Turn Notifications off in Me: messages arrive in the app but no notification. Turn it back on: they resume.
   - Sign out on phone B, then message from A: phone B gets nothing. Sign back in and turn Notifications on again.
   - Added 26 Dec pm (sheet rows 3.7 and 3.8, next build): leave two or three Off Day notifications unopened on phone B, with
     the number showing on the app icon, then sign out. They leave the notification list and lock screen, and the
     icon has no number. Do the same with the website installed on a computer or phone: its notifications close and
     its icon number goes. Deleting an account does the same.
   - With the app fully closed, tap a message notification: the chat opens once (Back goes to Crossroads, not to a
     second copy of the same chat).
   - A match, an accepted plan and the review decision (approved) each arrive as one notification, not two.
   - Added 27 Dec (sheet row 3.9, next website release): delete the Off Day app from phone B (don't sign out first).
     Phone A sends B two messages about a minute apart: A's chat works normally, with no error. Reinstall the app on B,
     sign in and turn Notifications on. A sends one more: B gets exactly one notification for it. (The website now
     forgets a phone a few seconds after Apple or Google reports the app gone; the private test backend proves the
     forgetting, only real phones prove Apple and Google report it.)
3. **Messaging.** The reply shows on the other phone within 2 seconds. Send while in airplane mode: you get a clear
   message, and the text isn't lost. Turn the connection back on and send.
4. **Plans.**
   - Propose a plan, accept it and decline a second one. Both phones show the right status.
   - On the smaller phone, open "Plan our off day" and scroll to the bottom. "Send plan" can be reached and tapped,
     also with the keyboard open in "Where". Do the same for Paste schedule. (Fixed 18 Dec after the emulator found
     the button out of reach.)
   - Paste schedule mid-tour (sheet 5.18, next build and website release): paste a list with no year that starts with
     two dates more than a week past and ends with upcoming ones. Only the upcoming dates are offered; nothing lands
     next October or November (before 28 Dec, S32, past days more than a week old were read as next year and kept).
   - "Suggest a time" works.
5. **After a plan is accepted.**
   - Add to calendar: on iPhone, the phone's own New Event screen opens with the right time; on Android, the calendar
     opens with the event filled in (Google Calendar or the phone's own calendar app). Nothing asks for full calendar
     access on either phone.
   - With the phone set to another time zone (Settings, turn off automatic time zone, pick e.g. New York), add a
     Denver plan at 7:00 PM. The calendar shows 9:00 PM New York time, which is 7:00 PM in Denver. Set the time zone
     back afterwards.
   - The same on the website (Safari on a Mac or iPhone): Add to calendar's file opens at 9:00 PM New York time, and
     the same file imported into a Google Calendar set to Eastern shows 9:00 PM too (sheet 5.17, next website release;
     before 27 Dec the file held a floating 7:00 PM that each calendar read in its own zone).
   - Share My Date opens the share sheet with the text.
   - Directions open the maps app, and Get a ride opens Uber or its web page.
   - In a city whose name repeats (Portland, Maine; Paris, Texas), Directions and Get a ride go to that city, and the
     calendar's place and Share My Date's message name the state ("Portland, ME") (sheet 5.16, next build).
6. **Safety.**
   - Report from the chat menu. The admin sees the report.
   - The report sheet's danger line names the emergency number of the city where you are off today (sheet 7.4), and
     falls back to "your local emergency number (911 in the US)" with no stop today. The options menu says the other
     person isn't told.
   - Unmatch: the chat closes on both phones.
   - Block from a profile: the person is gone from Crossroads and Discover.
7. **Edit profile and travel dates.** Changes show on the other phone after a refresh.
7a. **A member's profile, with real photos** (the photo-led profile; in the first build after Build 3).
   - Open the other phone's profile from Discover and from Crossroads. The first photo fills the top of the screen;
     the name, age and work on it are readable on a bright photo and a dark one, and the words don't cover the face.
   - Back and the options button are readable over the photo. Scroll past the photo: a slim header with the name
     appears and stays readable.
   - Each day under "Where you cross paths" opens that day. With more than three shared days, "+ more" shows the rest.
   - Pass and Like float above the home indicator (iPhone) or navigation bar (Android) and never hide the last lines:
     "Report or block" can be scrolled into view and opens the safety menu.
   - Largest text size: the name on the photo wraps instead of being cut off.
   - VoiceOver or TalkBack reads each shared day as one item ("Denver, Sat, Dec 19, Both off. Open the day").
7b. **Message times.** Times show in each phone's own time zone, with Today and Yesterday dividers. Set one phone to
   another time zone: its times move, the other phone's don't.
7c. **Build 6 retest (the 20 Dec iPhone QA fixes; sheet rows 4.11 to 5.13).**
   - Unread: the day after an accepted plan, before answering "Did you meet?", send the last message in that chat.
     No dot on the chat and no number on the app icon; the question still waits on the plan card.
   - Chat: the latest message stays above the message box when the keyboard opens and as plan cards load; no white
     gap above the keyboard.
   - Sheets: drag down from the content at its top to close; a drag let go halfway springs back; the sheet rises with
     the keyboard; each sheet shows its title once.
   - Crossroads: the line under the filters explains each one; the pull-to-refresh spinner sits below the status bar;
     your day and its links on their own row; date ideas only on days off; whole city names with short dates.
   - Discover: a swipe in progress keeps following the finger.
   - Photos kept on the phone (sheet row 2.10): after closing the app completely, photos you have seen show at once
     on weak signal, with the same crop.
7d. **Added 21 Dec (sheet rows 9.3 and 8.7; 63 checks in all).**
   - Sign-out clears the phone's photos (next build after Build 6): Off Day's storage in the phone's settings drops
     after signing out; signing back in downloads your photo again.
   - Sounds: two messages within a second give one sound, never two on top of each other; the match chime always
     plays.
7e. **Added 21 Dec afternoon (sheet row 9.4; 64 checks in all).**
   - One phone, two accounts (next build after Build 6): on phone A, start setup with a fresh test account and stop at
     Photos; sign out; sign in with the approved test account on the same phone. It opens Crossroads, not the first
     account's setup. Sign back in with the fresh account: setup carries on at Photos.
7f. **Added 22 Dec (sheet rows 5.14 and 4.16; 66 checks in all).**
   - Share My Date in the evening (next build after Build 6): with a plan accepted for tonight, after 4 PM Pacific or
     7 PM Eastern (past midnight UTC), Share My Date shares tonight's plan, not the When and where form.
   - Dates in the evening: after an unmatch or a block, Chat ended and Blocked show today's date, not tomorrow's.
7g. **Added 23 Dec (sheet row 4.17; 67 checks in all).**
   - Very long text on a real keyboard: paste a long block (a page of notes) into a message, the bio in Edit
     profile and a day note. Each box stops at its limit (2,000, 500 and 500 characters), nothing freezes, and saving
     or sending works with no error. Emoji count as more than one character on the phone, so the box may stop a
     little early; it never lets through more than the database takes.
8. **Account deletion.**
   - Delete one test account: you're back at sign-in.
   - The admin confirms that the profile, photos and messages are gone.
   - Signing in again with the same email starts fresh, on the access list.
   - Added 24 Dec pm (sheet rows 9.5, 9.6 and 2.13 since 25 Dec): with the chat open on the other phone, the deleted member's chat
     disappears there too (no crash, Messages reloads), and the other phone gets no push about them afterwards.
   - The deleting phone keeps none of the deleted member's photos: put it in airplane mode, open the app, and no
     profile photo from before shows (deletion ends in the one sign-out path).
   - The role list in onboarding (Your work) shows no "crew" names under any group (the test backend had two until
     24 Dec; production was already right).
   - Added 28 Dec pm (sheet row 9.7, next website release): delete a second test account from the website in the phone's
     own browser (Safari on iPhone, Chrome on Android), not the app. It completes and returns to sign-in, with no
     "wrong origin" or error. The website now refuses deletion started from another site (S34); this proves the
     phone's browser still counts as our own site.
   - Added 29 Dec (sheet row 2.14, next build and website release; 91 checks): remove a photo with airplane mode on.
     It says "Could not remove that photo. Try again." and the photo stays; with signal it goes, and the other phone
     no longer sees it on the profile. Since S35 the photo's row is deleted only after Storage confirms the file is
     gone, so a failed removal can no longer leave the picture stored with nothing pointing at it.

## Things to watch the whole time

- Crashes or freezes. Note the time, so we can find it in Sentry.
- Battery and heat during a 30-minute session.
- Anything that feels slow: more than 1 second after a tap, or scrolling that stutters on Android.
- Wording that is confusing or wrong for people who tour or travel for work.

## Done when

- Every row is "Pass" on both phones, or a defect is logged and fixed and the row is passed again.
- The board's Android and iOS rows move to level 6.
- Any open defect is either fixed or you've accepted it in writing.
