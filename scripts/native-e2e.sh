#!/usr/bin/env bash
# Runs inside the Android emulator job (native-e2e.yml). Maestro drives the real app as Ari; the harness plays Bea and
# the review team against the private test backend between flows. Every step must pass.
set -euo pipefail
export PATH="$HOME/.maestro/bin:$PATH"
H="node tests/native/harness.mjs"
F=mobile/.maestro
OUT=native-e2e; mkdir -p "$OUT"
log() { echo "::group::$1"; }
end() { echo "::endgroup::"; }
pass() { echo "✓ $1" | tee -a "$OUT/results.txt"; }
run() { maestro test --format junit --output "$OUT/$(basename "$1" .yaml).xml" --test-output-dir "$OUT" "$@"; }

adb install -r mobile/android/app/build/outputs/apk/release/app-release.apk
adb reverse tcp:54321 tcp:54321 || true
adb reverse tcp:3000 tcp:3000 || true

$H setup;                                                     pass "Private backend ready: Bea approved in Denver, Ari on the access list"
ARI=$(node -e "console.log(require('./.native-state.json').ari)")
run "$F/01-sign-in.yaml" -e ARI_EMAIL="$ARI";                 pass "Sign-in: email code requested from the app"
CODE=$($H otp)
run "$F/02-code-and-profile.yaml" -e CODE="$CODE";            pass "Code accepted; onboarding steps 1 and 2 saved"
$H ariPhotoAndDates;                                          pass "Backend has Ari's profile and work exactly as entered on the phone"
run "$F/03-finish-onboarding.yaml";                           pass "Onboarding resumed after closing the app; finished; sent for review"
$H approveAri;                                                pass "Backend: Ari in review with the bio typed on the phone; approved"
run "$F/04-match-and-message.yaml";                           pass "Crossroads shows Bea; like makes a match; message sent"
$H beaReplies;                                                pass "Backend: match exists and Ari's message arrived for Bea; Bea replied and proposed a plan"
run "$F/05-reply-and-accept.yaml";                            pass "Reply and plan reached the phone; plan accepted"
$H checkAccepted;                                             pass "Backend: Bea sees the plan accepted"
run "$F/06-delete-account.yaml";                              pass "Account deleted from the phone; back at sign-in"
$H checkDeleted;                                              pass "Backend: account, profile, photos and files, dates, messages and plans removed"
echo "ALL NATIVE JOURNEY STEPS PASSED" | tee -a "$OUT/results.txt"
