#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"
helper='build/Planloom Notifications.app/Contents/MacOS/planloom-notification'
status=$("$helper" status)
if [[ "$status" != 2 ]]; then
  echo "Planloom 通知权限为 ${status}。请完成 README 中的通知授权后重试。" >&2
  exit 1
fi

id="planloom-verify-$(uuidgen)"
deadline=$(python3 -c 'import time; print(time.time_ns() // 1_000_000)')
"$helper" deliver "$id" "$deadline" "Planloom 通知验证"
for ((attempt=0; attempt<10; attempt++)); do
  if "$helper" delivered | python3 -c '
import json, sys
sys.exit(0 if any(n["id"] == sys.argv[1] for n in json.load(sys.stdin)) else 1)
' "$id"; then
    echo "已在 macOS 通知中心找到本次 Planloom 验证通知。"
    exit 0
  fi
  sleep 0.5
done
echo "助手已提交请求，5 秒内未在通知中心读到本次通知。请检查 Planloom 的通知中心展示设置。" >&2
exit 1
