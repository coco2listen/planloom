#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")/.."

mode=${1:-full}
case "$mode" in
  full|server|web|mcp|e2e|--preflight) ;;
  *) printf '用法：verify.sh [server|web|mcp|e2e|--preflight]\n' >&2; exit 2 ;;
esac
if (( $# > 0 )); then shift; fi
if [[ "$mode" != e2e && $# -gt 0 ]]; then
  printf '仅 e2e 接受额外的 Playwright 参数。\n' >&2
  exit 2
fi

backend() {
  "$PLANLOOM_MAVEN" -f server/pom.xml "$@"
}

browser() {
  local jars=("$(pwd)"/server/target/planloom-*.jar)
  if [[ ${#jars[@]} -ne 1 || ! -f "${jars[0]}" ]]; then
    printf '无法唯一确定本次构建的服务 JAR。\n' >&2
    return 1
  fi
  PLANLOOM_TEST_JAR="${jars[0]}" env -u NO_COLOR npm run test:e2e -w web -- "$@" --update-snapshots=none
}

case "$mode" in
  full|server|e2e|--preflight)
    source scripts/toolchain.sh
    planloom_prepare_toolchain
    ;;
esac

if [[ "$mode" == full || "$mode" == web || "$mode" == e2e ]]; then
  npm run build -w web
fi
if [[ "$mode" == full || "$mode" == web ]]; then
  npm test -w web
fi
if [[ "$mode" == full || "$mode" == mcp ]]; then
  npm test -w local
fi
case "$mode" in
  full) backend clean verify; browser ;;
  server) backend clean verify ;;
  e2e) npm run build -w local; backend -DskipTests clean package; browser "$@" ;;
esac
