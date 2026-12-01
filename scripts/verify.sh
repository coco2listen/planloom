#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")/.."

fail() {
  printf '%s\n' "$1" >&2
  exit 1
}

stage() {
  printf '\n== %s ==\n' "$1"
}

# shellcheck source=scripts/toolchain.sh
source scripts/toolchain.sh
planloom_prepare_toolchain

verification_mode=${1:-full}
case "$verification_mode" in
  --preflight)
    swift .github/scripts/ci-visual-font.swift
    exit 0
    ;;
  --hosted|full) ;;
  *) fail '用法：verify.sh [--preflight|--hosted]' ;;
esac

if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  stage '检查产品树中的开发过程文件'
  tracked_work_files=$(git ls-files -- .scratch ':(glob)**/__pycache__/**' ':(glob)**/*.py[co]')
  if [[ -n "$tracked_work_files" ]]; then
    printf '%s\n' "$tracked_work_files" >&2
    fail '请将需发布的规范和夹具移入对应模块，并从 Git 索引移除本地过程文件。'
  fi
fi

verify_home=$(mktemp -d "${TMPDIR:-/tmp}/planloom-verify.XXXXXXXX")
trap 'rm -rf -- "$verify_home"' EXIT
# 夹具会设置各自的临时目录，此处为未显式覆盖的进程提供隔离默认值。
export PLANLOOM_HOME="$verify_home"

stage '收集 Playwright 用例'
npm run test:e2e:list -w web

stage '构建 Web 并验证后端'
npm run build -w web
"$PLANLOOM_MAVEN" -f server/pom.xml clean verify
jars=("$PWD"/server/target/planloom-*.jar)
[[ "${#jars[@]}" -eq 1 && -f "${jars[0]}" ]] || fail '无法唯一确定本次打包的服务 JAR。'
export PLANLOOM_TEST_JAR="${jars[0]}"

stage 'Web 单元测试与本地 MCP'
npm test -w web
npm run build -w local
npm exec -w local -- vitest run --exclude test/planloom-cli-launchd.test.mjs

stage '打包版业务测试时钟'
python3 server/src/test/runtime/cleanup_test.py
python3 server/src/test/runtime/task_graph_test.py
python3 server/src/test/runtime/setup_http.py "$JAVA_HOME/bin/java" "$PLANLOOM_TEST_JAR" --clock

stage '打包 JAR 的页面直达和刷新'
npm run test:e2e -w web -- --grep @packaged-smoke --update-snapshots=none

if [[ "$verification_mode" == --hosted ]]; then
  stage '托管 macOS 的 HTTP 契约、请求保护与核心业务流程'
  npm run test:e2e -w web -- '(-http|core-loop|s2-journey|request-protection)\.spec\.ts$' --update-snapshots=none
else
  stage 'Chromium 回归'
  npm run test:e2e -w web -- --grep-invert '@packaged-smoke|@formal-task-deletion-visual' --update-snapshots=none
  stage '任务永久删除弹窗双视口严格视觉'
  PLANLOOM_ENFORCE_FORMAL_VISUAL=1 npm run test:e2e -w web -- --grep '@formal-task-deletion-visual$' --update-snapshots=none
fi

stage '隔离 launchd CLI 和启动恢复'
npm exec -w local -- vitest run --maxWorkers=1 test/planloom-cli-launchd.test.mjs
python3 server/src/test/runtime/workspace_startup.py "$JAVA_HOME/bin/java" "$PLANLOOM_TEST_JAR"
