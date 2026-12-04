#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")/.."

fail() {
  printf '%s\n' "$1" >&2
  exit 1
}

python=$(command -v python3) || fail '当前 PATH 找不到 Python 3.12。'
actual_version=$("$python" -c 'import sys; print(".".join(map(str, sys.version_info[:2])))') ||
  fail "无法运行 Python：$python"
[[ "$actual_version" == "3.12" ]] ||
  fail "API 契约检查需要 Python 3.12，当前为 $actual_version（$python）。"
command -v npm >/dev/null 2>&1 || fail '当前 PATH 找不到 npm。'

npm --prefix docs/contracts ci

venv=$(mktemp -d "${TMPDIR:-/tmp}/planloom-contracts.XXXXXXXX")
trap 'rm -rf -- "$venv"' EXIT
"$python" -m venv "$venv"
export PIP_INDEX_URL="${PIP_INDEX_URL:-https://pypi.org/simple}"
"$venv/bin/python" -m pip install --disable-pip-version-check --index-url "$PIP_INDEX_URL" \
  -r docs/contracts/requirements.txt
PATH="$venv/bin:$PATH" npm --prefix docs/contracts run verify
