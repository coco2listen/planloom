#!/bin/zsh -f
setopt errexit nounset pipefail
if [[ ${PLANLOOM_TRACE_HEADED:-} != 1 ]]; then
  print -u2 -- '正式采集与已归档的前台样本配对。预留桌面后，用 PLANLOOM_TRACE_HEADED=1 显式启动。'
  exit 2
fi
accept=${0:A:h}
perf=${accept:h}
root=${perf:h:h:h:h}
cd "$root"
export JAVA_HOME=$(/usr/libexec/java_home -v 25)
export PATH="$JAVA_HOME/bin:$PATH"
export PYTHONDONTWRITEBYTECODE=1
candidate=${1:A}
revision=$2
out=${3:A}
mkdir -p "$out"
{
  printf 'before %s\nafter %s\nbrowser headed\n' 94a5f253f599697163be4d1829959e9121fe52f1 "$revision"
  shasum -a 256 "$perf/planloom-main-94a5f253.jar" "$candidate" "$perf/capture.spec.ts" "$perf/playwright.config.ts"
  sw_vers
  sysctl -n hw.model hw.memsize machdep.cpu.brand_string
  node --version
  node_modules/.bin/playwright --version
  node -p 'JSON.stringify(require("./node_modules/playwright-core/browsers.json").browsers[0])'
  osascript -l JavaScript -e 'ObjC.import("CoreGraphics"); let d=$.CGMainDisplayID(); let m=$.CGDisplayCopyDisplayMode(d); [$.CGDisplayModeGetRefreshRate(m),$.CGDisplayModeGetWidth(m),$.CGDisplayModeGetHeight(m),$.CGDisplayModeGetPixelWidth(m),$.CGDisplayModeGetPixelHeight(m)].join(" ")'
} > "$out/environment.txt"
export PLANLOOM_TEST_JAR="$candidate" PLANLOOM_TRACE_DIR="$out/after" PLANLOOM_TRACE_PUBLISH_SIDE=after PLANLOOM_TRACE_RUNS=6
for rate in 1 4; do
  export PLANLOOM_TRACE_RATES="$rate"
  date -u "+after ${rate}x begin %Y-%m-%dT%H:%M:%SZ" >> "$out/environment.txt"
  uptime >> "$out/environment.txt"
  pmset -g batt >> "$out/environment.txt"
  result=0
  node_modules/.bin/playwright test --config="$perf/playwright.config.ts" \
    --output="/tmp/planloom-motion-final-$rate" --update-snapshots=none > "$out/after-${rate}x.log" 2>&1 || result=$?
  date -u "+after ${rate}x end %Y-%m-%dT%H:%M:%SZ (--exit $result)" >> "$out/environment.txt"
done
python3 "$perf/summarize.py" "$out/after" > "$out/after-summary.json"
python3 "$accept/cadence.py" "$out/after" > "$out/after-cadence.json"
python3 "$accept/compare.py" <(jq -s add "$perf/before-summary.json" "$accept/quiet/before-summary.json") \
  "$out/after-summary.json" > "$out/comparison.json"
python3 "$accept/report-quiet.py" "$out" > "$out/metrics.md"
