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
export PLANLOOM_TRACE_RATES=${PLANLOOM_TRACE_RATES:-1} PLANLOOM_TRACE_RUNS=6
filter=${PLANLOOM_TRACE_FILTER:-'publish-timer-review|stats-switch|disconnect-readback'}
order=${PLANLOOM_TRACE_ORDER:-'before after'}
if [[ "$order" != 'before after' && "$order" != 'after before' ]]; then
  print -u2 -- 'PLANLOOM_TRACE_ORDER 只接受 before after 或 after before。'
  exit 2
fi
{
  shasum -a 256 "$perf/planloom-main-94a5f253.jar" "$candidate" "$perf/capture.spec.ts" "$perf/playwright.config.ts"
  printf 'rates %s\nscenarios %s\norder %s\n' "$PLANLOOM_TRACE_RATES" "$filter" "$order"
  pmset -g batt
  osascript -l JavaScript -e 'ObjC.import("CoreGraphics"); let d=$.CGMainDisplayID(); let m=$.CGDisplayCopyDisplayMode(d); [$.CGDisplayModeGetRefreshRate(m),$.CGDisplayModeGetWidth(m),$.CGDisplayModeGetHeight(m)].join(" ")'
} > "$out/environment.txt"
for side in ${=order}; do
  export PLANLOOM_TEST_JAR="$candidate"
  if [[ "$side" = before ]]; then
    export PLANLOOM_TEST_JAR="$perf/planloom-main-94a5f253.jar"
  fi
  export PLANLOOM_TRACE_DIR="$out/$side"
  date -u "+$side begin %Y-%m-%dT%H:%M:%SZ" >> "$out/environment.txt"
  uptime >> "$out/environment.txt"
  node_modules/.bin/playwright test --config="$perf/playwright.config.ts" --grep "$filter" \
    --output="/tmp/planloom-motion-focused-$side" --update-snapshots=none > "$out/$side.log" 2>&1
  date -u "+$side end %Y-%m-%dT%H:%M:%SZ" >> "$out/environment.txt"
done
for side in before after; do
  python3 "$perf/summarize.py" "$out/$side" > "$out/$side-summary.json"
  python3 "$accept/cadence.py" "$out/$side" > "$out/$side-cadence.json"
done
python3 "$accept/compare.py" "$out/before-summary.json" "$out/after-summary.json" > "$out/comparison.json"
