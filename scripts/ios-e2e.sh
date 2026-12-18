#!/usr/bin/env bash
# Runs on the macOS job of ios-journey.yml. Maestro drives the real iOS app (simulator) as Ari; the harness plays the
# other members and the review team against the throwaway test backend on the same Mac (scripts/ios-backend.sh).
set -Eeuo pipefail
export PATH="$HOME/.maestro/bin:$PATH" MAESTRO_DRIVER_STARTUP_TIMEOUT=240000 MAESTRO_CLI_NO_ANALYTICS=1
H="node tests/native/harness.mjs"
F=mobile/.maestro/ios-flows
OUT=ios-e2e; mkdir -p "$OUT"
pass() { echo "✓ $1" | tee -a "$OUT/results.txt"; }
diagnose() {
  echo "✗ failed; screen at the time:" | tee -a "$OUT/results.txt"
  perl -e 'alarm shift; exec @ARGV' 120 maestro --device "$DEV" hierarchy 2>/dev/null | node -e '
    let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const out=[];const walk=n=>{if(!n)return;const a=n.attributes||{};
    const t=[a.text,a.accessibilityText,a.hintText,a.title,a.value].filter(Boolean).join(" | ");if(t)out.push((a.enabled==="false"?"[disabled] ":"")+t);
    (n.children||[]).forEach(walk)};try{walk(JSON.parse(s))}catch(e){out.push("no hierarchy")}console.log([...new Set(out)].slice(0,80).map(x=>"  "+x).join("\n"))})' | tee -a "$OUT/results.txt"
  echo "app log (errors):" | tee -a "$OUT/results.txt"
  xcrun simctl spawn "$DEV" log show --last 3m --predicate 'process == "OffDay" AND (subsystem == "com.facebook.react.log" OR eventMessage CONTAINS "ReactNativeJS" OR eventMessage CONTAINS "sign-in failed" OR eventMessage CONTAINS[c] "keychain")' 2>/dev/null \
    | grep -v -e XCTAutomation -e CHHaptic -e UIKBFeedback | tail -25 | cut -c1-240 | tee -a "$OUT/results.txt" || true
}
# Each step gets 15 minutes; a hung step fails with Maestro's own last lines instead of running until the job is
# cancelled (a cancelled job keeps no log). macOS has no `timeout`, so perl's alarm does it.
run() {
  echo "… $(basename "$1" .yaml)" | tee -a "$OUT/results.txt"
  if ! perl -e 'alarm shift; exec @ARGV' 900 maestro --device "$DEV" test --test-output-dir "$OUT" "$@" > "$OUT/maestro.log" 2>&1; then
    echo "Maestro said (last lines):" | tee -a "$OUT/results.txt"; grep -vE "^\s*$" "$OUT/maestro.log" | tail -25 | cut -c1-200 | tee -a "$OUT/results.txt"
    diagnose; exit 1
  fi
}

xcrun simctl addmedia "$DEV" tests/native/fixtures/gallery.jpg
# Warm up Maestro's iPhone driver once (a slow Mac can take minutes the first time); retry up to three times.
for i in 1 2 3; do perl -e 'alarm shift; exec @ARGV' 300 maestro --device "$DEV" hierarchy >/dev/null 2>&1 && { echo "iPhone driver ready (try $i)" | tee -a "$OUT/results.txt"; break; }; echo "driver not ready yet (try $i)" | tee -a "$OUT/results.txt"; sleep 20; done
$H setup;                                    pass "Throwaway backend on this Mac ready: Bea approved in Denver, Ari on the access list"
ARI=$(node -e "console.log(require('./.native-state.json').ari)")
run "$F/01-sign-in.yaml" -e ARI_EMAIL="$ARI"; pass "iPhone: sign-in code requested from the app"
CODE=$($H otp)
run "$F/02-code-and-profile.yaml" -e CODE="$CODE"; pass "iPhone: code accepted; onboarding steps 1 and 2 saved"
run "$F/02b-add-photo.yaml";                 pass "iPhone: photo picked from the photo library and uploaded"
$H checkOnboardingSaved;                     pass "Backend has Ari's profile, work and the photo exactly as entered on the iPhone"
echo "IOS JOURNEY (STAGE 2a) PASSED" | tee -a "$OUT/results.txt"
