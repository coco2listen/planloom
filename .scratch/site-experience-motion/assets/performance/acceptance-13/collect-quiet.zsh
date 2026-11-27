#!/bin/zsh -f
setopt errexit nounset pipefail
accept=${0:A:h}
perf=${accept:h}
root=${perf:h:h:h:h}
cd "$root"
export JAVA_HOME=$(/usr/libexec/java_home -v 25)
export PATH="$JAVA_HOME/bin:$PATH"
candidate=${1:A}
revision=$2
before="$perf/planloom-main-94a5f253.jar"
mkdir -p "$accept/quiet"
{
  printf 'before %s\nafter %s\n' 94a5f253f599697163be4d1829959e9121fe52f1 "$revision"
  shasum -a 256 "$before" "$candidate"
  shasum -a 256 "$perf/capture.spec.ts" "$perf/playwright.config.ts"
  sw_vers
  sysctl -n hw.model hw.memsize machdep.cpu.brand_string
  pmset -g batt
  /usr/libexec/java_home -v 25
  node --version
  node_modules/.bin/playwright --version
  node -p 'JSON.stringify(require("./node_modules/playwright-core/browsers.json").browsers[0])'
  osascript -l JavaScript -e 'ObjC.import("CoreGraphics"); let d=$.CGMainDisplayID(); let m=$.CGDisplayCopyDisplayMode(d); [$.CGDisplayModeGetRefreshRate(m),$.CGDisplayModeGetWidth(m),$.CGDisplayModeGetHeight(m),$.CGDisplayModeGetPixelWidth(m),$.CGDisplayModeGetPixelHeight(m)].join(" ")'
} > "$accept/quiet/environment.txt" 2>&1
typeset -A grep_for
grep_for[1]='cold-day|disconnect-readback|narrow-date-filter|publish-lost-receipt|publish-timer-review|schedule-motion|stats-switch'
grep_for[4]='narrow-date-filter|pending-confirm|publish-lost-receipt|publish-timer-review|schedule-motion|settings-anchor|version-reopen'
for rate in 1 4; do
  export PLANLOOM_TRACE_RATES="$rate" PLANLOOM_TRACE_RUNS=6
  for side in before after; do
    if [[ "$side" = before ]]; then
      export PLANLOOM_TEST_JAR="$before" PLANLOOM_TRACE_DIR="$accept/quiet/before"
      args=(--grep "$grep_for[$rate]")
    else
      export PLANLOOM_TEST_JAR="$candidate" PLANLOOM_TRACE_DIR="$accept/quiet/after"
      args=()
    fi
    date -u "+$side ${rate}x begin %Y-%m-%dT%H:%M:%SZ" >> "$accept/quiet/environment.txt"
    uptime >> "$accept/quiet/environment.txt"
    pmset -g batt >> "$accept/quiet/environment.txt"
    capture_exit=0
    node_modules/.bin/playwright test --config="$perf/playwright.config.ts" \
      --output="/tmp/planloom-motion-quiet-$side-$rate" --update-snapshots=none "${args[@]}" \
      > "$accept/quiet/$side-${rate}x.log" 2>&1 || capture_exit=$?
    date -u "+$side ${rate}x end %Y-%m-%dT%H:%M:%SZ (--exit $capture_exit)" >> "$accept/quiet/environment.txt"
  done
  if [[ "$rate" = 1 ]]; then
    for side in before after; do
      python3 "$perf/summarize.py" "$accept/quiet/$side" > "$accept/quiet/$side-1x-summary.json"
    done
    python3 "$accept/compare.py" "$accept/quiet/before-1x-summary.json" "$accept/quiet/after-1x-summary.json" \
      > "$accept/quiet/comparison-1x.json"
  fi
done
for side in before after; do
  python3 "$perf/summarize.py" "$accept/quiet/$side" > "$accept/quiet/$side-summary.json"
  python3 "$accept/cadence.py" "$accept/quiet/$side" > "$accept/quiet/$side-cadence.json"
done
python3 "$accept/compare.py" "$accept/quiet/before-summary.json" "$accept/quiet/after-summary.json" > "$accept/quiet/comparison.json"
