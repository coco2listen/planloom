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

# macOS 上的交互式 shell 可能由 jenv 选中了其他 JDK。
jdk=${PLANLOOM_VERIFY_JAVA_HOME:-}
if [[ -z "$jdk" && -x /usr/libexec/java_home ]]; then
  jdk=$(/usr/libexec/java_home -v 25 2>/dev/null) || jdk=
fi
export JAVA_HOME=${jdk:-${JAVA_HOME:-}}
[[ -n "$JAVA_HOME" && -x "$JAVA_HOME/bin/java" && -x "$JAVA_HOME/bin/javac" ]] ||
  fail '验证需要 JDK 25。请安装 JDK 25 或设置 PLANLOOM_VERIFY_JAVA_HOME。'
jdk_version=$("$JAVA_HOME/bin/javac" -version 2>&1)
[[ "$jdk_version" =~ ^javac[[:space:]]25([.+-]|$) ]] ||
  fail "验证需要 JDK 25，当前为 ${jdk_version}。请检查 PLANLOOM_VERIFY_JAVA_HOME。"
export PATH="$JAVA_HOME/bin:$PATH"

maven=$(command -v mvn) || fail '找不到 Maven。'
if command -v jenv >/dev/null && [[ "$maven" = "$(jenv root)/shims/mvn" ]]; then
  maven=$(jenv which mvn)
fi
maven_version=$("$maven" --version)
[[ "$maven_version" =~ Java[[:space:]]version:[[:space:]]25([.+,-]|$) ]] ||
  fail "Maven 需要使用 JDK 25。当前环境：$maven_version"
printf '%s\n' "$jdk_version"

verify_home=$(mktemp -d "${TMPDIR:-/tmp}/planloom-verify.XXXXXXXX")
trap 'rm -rf -- "$verify_home"' EXIT
# 夹具会设置各自的临时目录，此处为未显式覆盖的进程提供隔离默认值。
export PLANLOOM_HOME="$verify_home"

stage '收集 Playwright 用例'
npm run test:e2e:list -w web

stage '验证 API 契约'
npm run verify --prefix docs/contracts

stage '构建 Web 并验证后端'
npm run build -w web
"$maven" -f server/pom.xml clean verify
jars=("$PWD"/server/target/planloom-*.jar)
[[ "${#jars[@]}" -eq 1 && -f "${jars[0]}" ]] || fail '无法唯一确定本次打包的服务 JAR。'
export PLANLOOM_TEST_JAR="${jars[0]}"

stage 'Web 单元测试与本地 MCP'
npm test -w web
npm run build -w local
npm exec -w local -- vitest run --exclude test/planloom-cli-launchd.test.mjs --exclude test/snapshot-lifecycle.test.mjs

stage '打包版业务测试时钟'
python3 server/src/test/runtime/setup_http.py "$JAVA_HOME/bin/java" "$PLANLOOM_TEST_JAR" --clock

stage '打包 JAR 的页面直达和刷新'
npm run test:e2e -w web -- --grep @packaged-smoke --update-snapshots=none

stage 'Chromium 回归'
npm run test:e2e -w web -- --grep-invert @packaged-smoke --update-snapshots=none

stage '隔离 launchd CLI 和启动恢复'
npm exec -w local -- vitest run --maxWorkers=1 test/planloom-cli-launchd.test.mjs test/snapshot-lifecycle.test.mjs
python3 server/src/test/runtime/workspace_startup.py "$JAVA_HOME/bin/java" "$PLANLOOM_TEST_JAR"
