#!/usr/bin/env bash
set -euo pipefail

oasdiff_bin=${OASDIFF_BIN:-oasdiff}
expected_version='oasdiff version 1.38.0'
actual_version=$("$oasdiff_bin" --version)
if [[ "$actual_version" != "$expected_version" ]]; then
  printf 'Expected %s, got %s\n' "$expected_version" "$actual_version" >&2
  exit 1
fi

cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
baseline=$(mktemp "${TMPDIR:-/tmp}/planloom-contract.XXXXXXXX")
trap 'rm -f -- "$baseline"' EXIT
# 默认沿用此前使用的契约冻结基线，也可比较指定的正式产品版本。
base_ref=${1:-contract-v1.2.0}
base_commit=$(git rev-parse --verify --end-of-options "${base_ref}^{commit}")
git show "${base_commit}:docs/contracts/openapi.yaml" > "$baseline"
"$oasdiff_bin" breaking "$baseline" openapi.yaml --fail-on WARN
