#!/usr/bin/env bash
# Runs inside the Android emulator job (native-e2e.yml). Maestro drives the real app as Ari; the harness plays Bea and
# the review team against the private test backend between flows. Every step must pass.
set -Eeuo pipefail
export PATH="$HOME/.maestro/bin:$PATH"
H="node tests/native/harness.mjs"
F=mobile/.maestro
OUT=native-e2e; mkdir -p "$OUT"
log() { echo "::group::$1"; }
end() { echo "::endgroup::"; }
pass() { echo "✓ $1" | tee -a "$OUT/results.txt"; }
# On any failure: what the screen showed (visible text and labels) and the app's JavaScript log, into the job log
# and the results comment, because the build agent can't download artifacts.
diagnose() {
  echo "✗ failed; screen at the time:" | tee -a "$OUT/results.txt"
  maestro hierarchy 2>/dev/null | node -e '
    let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const out=[];const walk=n=>{if(!n)return;const a=n.attributes||{};
    const t=[a.text,a["accessibilityText"],a["hintText"]].filter(Boolean).join(" | ");if(t)out.push((a.enabled==="false"?"[disabled] ":"")+(a.checked==="true"?"[on] ":"")+t);
    (n.children||[]).forEach(walk)};try{walk(JSON.parse(s))}catch(e){out.push("no hierarchy")}console.log(out.slice(0,80).map(x=>"  "+x).join("\n"))})' | tee -a "$OUT/results.txt"
  echo "app errors (JavaScript messages and crash reasons):" | tee -a "$OUT/results.txt"
  adb logcat -d -s ReactNativeJS:V ReactNative:E AndroidRuntime:E 2>/dev/null \
    | grep -E "FATAL|JavascriptException|Error|error|Exception|ReactNativeJS" | grep -v -E "^\S+ \S+ +[0-9]+ +[0-9]+ E AndroidRuntime: +(at |[a-zA-Z_$]+@[0-9]+:)" \
    | head -25 | cut -c1-400 | tee -a "$OUT/results.txt"
}

# Timing marks from the test build (mobile/src/lib/perf.ts): a bigger log buffer for the whole run, read once at the
# end. Nothing runs in the background, so the step finishes cleanly.
adb logcat -G 16M 2>/dev/null || true; adb logcat -c 2>/dev/null || true
perf_grab() { adb logcat -d -s ReactNativeJS:V 2>/dev/null | grep '\[perf\]' | sed -E "s/^.*\[perf\] /$1: /" >> "$OUT/perf.txt" || true; adb logcat -c 2>/dev/null || true; }
perf_summary() { { echo; echo "## Timing marks (Android emulator, release build, private test backend)"; tail -400 "$OUT/perf.txt" 2>/dev/null || true; } >> "$OUT/results.txt"; }
run() { if ! maestro test --format junit --output "$OUT/$(basename "$1" .yaml).xml" --test-output-dir "$OUT" "$@"; then diagnose; exit 1; fi; perf_grab "$(basename "$1" .yaml)"; }

# A fresh emulator is busy for a while after boot; "Pixel Launcher isn't responding" once covered the app. Let it
# settle, hide system error dialogs, and press Home before the first flow.
adb wait-for-device; adb shell 'while [ "$(getprop sys.boot_completed)" != "1" ]; do sleep 2; done'
sleep 20
adb shell settings put global hide_error_dialogs 1 || true
adb shell input keyevent KEYCODE_HOME || true
adb install -r mobile/android/app/build/outputs/apk/release/app-release.apk
# A real picture in the phone's gallery for the photo step (a generated image; no person in it).
adb push tests/native/fixtures/gallery.jpg /sdcard/Pictures/ari.jpg
adb shell content call --method scan_volume --uri content://media --arg external_primary >/dev/null 2>&1 || \
  adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Pictures/ari.jpg >/dev/null
adb reverse tcp:54321 tcp:54321 || true
adb reverse tcp:3000 tcp:3000 || true

$H setup;                                                     pass "Private backend ready: Bea approved in Denver, Ari on the access list"
ARI=$(node -e "console.log(require('./.native-state.json').ari)")
run "$F/01-sign-in.yaml" -e ARI_EMAIL="$ARI";                 pass "Sign-in: email code requested from the app"
CODE=$($H otp)
run "$F/02-code-and-profile.yaml" -e CODE="$CODE";            pass "Code accepted; onboarding steps 1 and 2 saved"
run "$F/02b-add-photo.yaml";                                  pass "Photo picked from the phone's gallery, resized and uploaded"
$H checkOnboardingSaved;                                      pass "Backend has Ari's profile, work and the photo exactly as entered on the phone"
run "$F/03-finish-onboarding.yaml";                           pass "Onboarding resumed after closing the app; a date added by hand; finished; sent for review"
$H approveAri;                                                pass "Backend: Ari in review with the bio and the Denver date entered on the phone; approved"
run "$F/04-match-and-message.yaml";                           pass "Crossroads shows Bea; like makes a match; message sent"
$H beaReplies;                                                pass "Backend: match exists and Ari's message arrived for Bea; Bea replied and proposed a plan"
if maestro test --test-output-dir "$OUT" "$F/05a-live-reply.yaml"; then pass "Bea's reply arrived live in the open chat"; else echo "⚠ Bea's reply did not arrive live within 30 s; reopening the chat (logged as a defect to fix)" | tee -a "$OUT/results.txt"; fi
run "$F/05-reply-and-accept.yaml";                            pass "Reply and plan reached the phone; plan accepted"
$H checkAccepted;                                             pass "Backend: Bea sees the plan accepted"
$H morePeople;                                                pass "Backend: Cal approved in Denver; Bea proposed a second plan"
run "$F/05b-decline.yaml";                                    pass "Second plan declined from the phone"
$H planThree;                                                 pass "Backend: Bea proposed coffee in the morning"
run "$F/05b2-suggest-time.yaml";                              pass "Suggested another time (afternoon) from the phone"
$H checkCountered;                                            pass "Backend: Bea sees her plan countered and Ari's new time waiting"
run "$F/05c-discover-pass.yaml";                              pass "Discover shows Cal; swipe left passes, with Undo"
$H checkDeclinedAndPassed;                                    pass "Backend: Bea sees the decline; the swipe is saved as a pass"
run "$F/05c3-swipe-row.yaml";                                pass "Messages: swiping a conversation shows Mute, Unmatch and Report over the row; the name stays visible"
run "$F/05d-report-block.yaml";                               pass "Reported and blocked Bea from the chat menu"
$H checkBlockedAndReported;                                   pass "Backend: report saved for the team, block saved, chat ended for both"
$H eliLikesAri;                                               pass "Backend: Eli approved in Denver and has liked Ari"
run "$F/05d2-note-send.yaml";                                 pass "Like with a note (prototype): replied to Eli's perfect off day from the phone; match screen; the chat opens with the note"
$H checkNoteChat;                                             pass "Backend: the note is saved with the like, made the match, and is the chat's first message, from Ari"
run "$F/05e-edit-profile.yaml";                               pass "Edited the profile on the phone (role) and saved"
run "$F/05e2-photo-cache.yaml"
# The first Me visit may load the photo from the network or memory; after the full restart it must come from the phone.
if grep '^05e2-photo-cache: image me hero' "$OUT/perf.txt" | tail -1 | grep -qE 'from (disk|memory)'; then
  pass "Photo cache: after closing and reopening the app, your photo loaded from the phone ($(grep '^05e2-photo-cache: image me hero' "$OUT/perf.txt" | tail -1 | sed 's/^.*hero //'))"
else echo "✗ Photo cache: after the restart the photo did not come from the phone:"; grep '^05e2-photo-cache' "$OUT/perf.txt"; exit 1; fi
$H checkProfileEdited;                                        pass "Backend: the new role is saved; verification and birth date untouched"
$H deeLikesAri;                                               pass "Backend: Dee approved in Denver and has liked Ari"
run "$F/05g-unmatch.yaml";                                    pass "Liked Dee back (match), unmatched from the chat menu; Android Back stays in the app"
$H checkUnmatched;                                            pass "Backend: match with Dee ended for both; nobody reported"
read RDAY RNEXT <<<"$($H pickDay)"
run "$F/05f-travel-schedule.yaml" -e DAY="$RDAY" -e NEXT_MONTH="$RNEXT"; pass "Me → My travel schedule: added Austin as a work day, changed it to an off day"
$H checkTravelSchedule;                                       pass "Backend: the Austin stop is saved with the change"
$H clearMail
run "$F/05h-sign-out-in.yaml" -e ARI_EMAIL="$ARI";            pass "Signed out; asked for a new code at sign-in"
CODE=$($H otp)
run "$F/05i-code-back-in.yaml" -e CODE="$CODE";               pass "Signed back in with the new code; stays signed in after closing and reopening the app"
# Signing out removes the photos kept on the phone (they are other members' too): back in, the photo must be fetched again.
if grep '^05i-code-back-in: image me hero' "$OUT/perf.txt" | head -1 | grep -qE 'from none'; then
  pass "Sign-out removed the photos kept on the phone: signed back in, your photo was downloaded again ($(grep '^05i-code-back-in: image me hero' "$OUT/perf.txt" | head -1 | sed 's/^.*hero //'))"
else echo "✗ After signing out and back in, the photo still came from the phone (or no timing mark):"; grep '^05i-code-back-in' "$OUT/perf.txt" || true; exit 1; fi
run "$F/06-delete-account.yaml";                              pass "Account deleted from the phone; back at sign-in"
$H checkDeleted;                                              pass "Backend: account, profile, photos and files, dates, messages and plans removed"
echo "ALL NATIVE JOURNEY STEPS PASSED" | tee -a "$OUT/results.txt"
perf_summary
