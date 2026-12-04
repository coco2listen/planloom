#!/bin/bash
set -euo pipefail

expected_user="${PLANLOOM_RELEASE_USER:-planloomci}"
actual_user="$(id -un)"
home="${HOME:-}"
port="${PLANLOOM_RELEASE_PORT:-18089}"

fail() {
  printf 'reset-release-user: %s\n' "$*" >&2
  exit 1
}

[[ "$(uname -s)" == "Darwin" ]] || fail "仅支持 macOS。"
[[ "$actual_user" == "$expected_user" ]] || fail "必须以 $expected_user 身份运行，当前为 $actual_user。"
[[ "$(id -u)" -ne 0 ]] || fail "禁止以 root 运行清理脚本。"
[[ "$actual_user" != "silas" ]] || fail "禁止清理个人账户。"
[[ "$home" == "/Users/$expected_user" ]] || fail "HOME 不是 /Users/$expected_user：$home"
[[ -d "$home" && ! -L "$home" ]] || fail "HOME 不存在或是符号链接。"
home_real="$(cd "$home" && pwd -P)"
[[ "$home_real" == "$home" ]] || fail "HOME 解析后不是原始路径。"

domain="gui/$(id -u)"
label="$domain/com.planloom.local"
launchctl print "$domain" >/dev/null 2>&1 || fail "当前用户没有可用的 GUI 会话。"
if launchctl print "$label" >/dev/null 2>&1; then
  launchctl bootout --wait "$label" >/dev/null 2>&1 || fail "无法停止 $label。"
fi

if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
  fail "发布验收端口 $port 已被监听，拒绝清理后运行安装冒烟。"
fi

targets=(
  "$home/Library/Application Support/Planloom"
  "$home/Library/Logs/Planloom"
  "$home/Planloom"
  "$home/.local/bin/planloom"
  "$home/Library/LaunchAgents/com.planloom.local.plist"
)

for target in "${targets[@]}"; do
  [[ "$target" == "$home/"* ]] || fail "目标越出 HOME：$target"
  [[ -e "$target" || -L "$target" ]] || continue

  parent="$(dirname "$target")"
  [[ -d "$parent" ]] || fail "目标的父目录不存在：$parent"
  parent_real="$(cd "$parent" && pwd -P)"
  [[ "$parent_real" == "$home" || "$parent_real" == "$home/"* ]] ||
    fail "父目录解析后越出 HOME：$parent -> $parent_real"

  if [[ -L "$target" ]]; then
    [[ "$target" == "$home/.local/bin/planloom" ]] ||
      fail "拒绝删除非命令行入口的符号链接：$target"
    link_real="$(cd "$(dirname "$target")" && realpath "$target")"
    case "$link_real" in
      "$home/Library/Application Support/Planloom/"*) ;;
      *) fail "命令行入口指向意外位置：$link_real" ;;
    esac
    rm -f -- "$target"
    echo "已移除命令行入口 $target"
    continue
  fi

  rm -rf -- "$target"
  echo "已清理 $target"
done

echo "专用发布用户 $expected_user 的 Planloom 测试环境已清理。"
