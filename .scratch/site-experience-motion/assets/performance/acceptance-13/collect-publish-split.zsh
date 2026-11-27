#!/bin/zsh -f
setopt errexit nounset pipefail
accept=${0:A:h}
perf=${accept:h}
root=${perf:h:h:h:h}
cd "$root"
export JAVA_HOME=$(/usr/libexec/java_home -v 25)
export PATH="$JAVA_HOME/bin:$PATH"
candidate=${1:A}
out=${2:A}
mkdir -p "$out"
export PLANLOOM_TRACE_PUBLISH_SPLIT=1 PLANLOOM_TRACE_RUNS=6
{
  shasum -a 256 "$perf/planloom-main-94a5f253.jar" "$candidate" "$perf/capture.spec.ts" "$perf/playwright.config.ts"
  sw_vers
  pmset -g batt
  osascript -l JavaScript -e 'ObjC.import("CoreGraphics"); let d=$.CGMainDisplayID(); let m=$.CGDisplayCopyDisplayMode(d); [$.CGDisplayModeGetRefreshRate(m),$.CGDisplayModeGetWidth(m),$.CGDisplayModeGetHeight(m)].join(" ")'
} > "$out/environment.txt"
for rate in 1 4; do
  export PLANLOOM_TRACE_RATES="$rate"
  for side in before after; do
    export PLANLOOM_TEST_JAR="$candidate"
    if [[ "$side" = before ]]; then
      export PLANLOOM_TEST_JAR="$perf/planloom-main-94a5f253.jar"
    fi
    export PLANLOOM_TRACE_PUBLISH_SIDE="$side" PLANLOOM_TRACE_DIR="$out/$side"
    date -u "+$side ${rate}x begin %Y-%m-%dT%H:%M:%SZ" >> "$out/environment.txt"
    uptime >> "$out/environment.txt"
    node_modules/.bin/playwright test --config="$perf/playwright.config.ts" \
      --output="/tmp/planloom-motion-publish-split-$side-$rate" --update-snapshots=none > "$out/$side-${rate}x.log" 2>&1
    date -u "+$side ${rate}x end %Y-%m-%dT%H:%M:%SZ" >> "$out/environment.txt"
  done
done
for side in before after; do
  python3 "$perf/summarize.py" "$out/$side" > "$out/$side-summary.json"
  python3 "$accept/cadence.py" "$out/$side" > "$out/$side-cadence.json"
done
python3 "$accept/compare.py" "$out/before-summary.json" "$out/after-summary.json" > "$out/comparison.json"
