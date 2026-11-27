#!/bin/zsh -f
setopt errexit nounset pipefail
accept=${0:A:h}
perf=${accept:h}
root=${perf:h:h:h:h}
cd "$root"
if (( $# < 2 || $# > 3 )); then
  print -u2 -- '用法：collect-focused.zsh CANDIDATE_JAR OUTPUT_DIR [--pilot]'
  exit 2
fi
export JAVA_HOME=$(/usr/libexec/java_home -v 25)
export PATH="$JAVA_HOME/bin:$PATH"
export PYTHONDONTWRITEBYTECODE=1
candidate=${1:A}
out=${2:A}
baseline=${PLANLOOM_TRACE_BASELINE_JAR:-$perf/planloom-main-94a5f253.jar}
baseline=${baseline:A}
pilot=${3:-}
if [[ -n "$pilot" && "$pilot" != --pilot ]]; then
  print -u2 -- '用法：collect-focused.zsh CANDIDATE_JAR OUTPUT_DIR [--pilot]'
  exit 2
fi
mkdir -p "$out"
if [[ -n "$pilot" && -e "$out/environment.txt" ]]; then
  print -u2 -- '试跑需要新的输出目录。'
  exit 2
fi
export PLANLOOM_TRACE_RATES=${PLANLOOM_TRACE_RATES:-1} PLANLOOM_TRACE_RUNS=6
filter=${PLANLOOM_TRACE_FILTER:-'publish-timer-review|stats-switch|disconnect-readback'}
if [[ -n "$pilot" ]]; then
  export PLANLOOM_TRACE_PILOT=1 PLANLOOM_TRACE_DIRECT_INPUT_BOUNDARIES=1
  export PLANLOOM_TRACE_RATES=1 PLANLOOM_TRACE_RUNS=2
  filter='narrow-date-filter'
fi
order=${PLANLOOM_TRACE_ORDER:-'before after'}
if [[ "$order" != 'before after' && "$order" != 'after before' ]]; then
  print -u2 -- 'PLANLOOM_TRACE_ORDER 只接受 before after 或 after before。'
  exit 2
fi
zmodload zsh/system
lock="${TMPDIR:-/tmp}/planloom-focused-performance.flock"
: >> "$lock"
if ! zsystem flock -t 0 -f lock_fd "$lock" 2>/dev/null; then
  print -u2 -- "已有性能采集占用当前环境：$lock"
  exit 1
fi

check_environment() {
  local busy
  busy=$(ps -axo pid=,command= | awk '
    $2 !~ /(^|\/)(node|java)$/ { next }
    /playwright.* (test|lib\/worker)/ { print $1, "Playwright"; next }
    /classworlds\.launcher\.Launcher/ { print $1, "Maven"; next }
    /vite.* build/ { print $1, "Vite"; next }
    /vitest/ { print $1, "Vitest" }
  ')
  if [[ -n "$busy" ]]; then
    print -u2 -- "检测到并行构建或测试，待结束后重新采集：\n$busy"
    exit 1
  fi
}

browser_mode=headless
if [[ ${PLANLOOM_TRACE_HEADED:-} == 1 ]]; then
  browser_mode=headed
fi
{
  shasum -a 256 "$baseline" "$candidate" "$perf/capture.spec.ts" "$perf/playwright.config.ts"
  printf 'rates %s\nscenarios %s\norder %s\nbrowser %s\n' "$PLANLOOM_TRACE_RATES" "$filter" "$order" "$browser_mode"
  pmset -g batt
  osascript -l JavaScript -e 'ObjC.import("CoreGraphics"); let d=$.CGMainDisplayID(); let m=$.CGDisplayCopyDisplayMode(d); [$.CGDisplayModeGetRefreshRate(m),$.CGDisplayModeGetWidth(m),$.CGDisplayModeGetHeight(m)].join(" ")'
} > "$out/environment.txt"
for side in ${=order}; do
  check_environment
  export PLANLOOM_TEST_JAR="$candidate"
  if [[ "$side" = before ]]; then
    export PLANLOOM_TEST_JAR="$baseline"
  fi
  export PLANLOOM_TRACE_DIR="$out/$side"
  date -u "+$side begin %Y-%m-%dT%H:%M:%SZ" >> "$out/environment.txt"
  uptime >> "$out/environment.txt"
  node_modules/.bin/playwright test --config="$perf/playwright.config.ts" --grep "$filter" \
    --output="$out/playwright-$side" --update-snapshots=none > "$out/$side.log" 2>&1
  check_environment
  date -u "+$side end %Y-%m-%dT%H:%M:%SZ" >> "$out/environment.txt"
done
for side in before after; do
  python3 "$perf/summarize.py" "$out/$side" > "$out/$side-summary.json"
  python3 "$accept/cadence.py" "$out/$side" > "$out/$side-cadence.json"
done
if [[ -n "$pilot" ]]; then
  python3 "$accept/compare-presentations.py" "$out/before" "$out/after" narrow-date-filter 1x \
    scenario previous-day next-day goals-navigation goal-filter-open goal-filter-apply > "$out/presentations.json"
  python3 "$accept/compare.py" "$out/before-summary.json" "$out/after-summary.json" \
    --pilot "$out/before-cadence.json" "$out/after-cadence.json" > "$out/comparison.json"
  exit 0
fi
python3 "$accept/compare.py" "$out/before-summary.json" "$out/after-summary.json" > "$out/comparison.json"
