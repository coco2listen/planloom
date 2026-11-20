#!/usr/bin/env bash
# 以预加载 PingFang SC 的方式运行 OpenPencil CLI，参数原样传给 openpencil。
# 例：docs/design/frontend/tools/openpencil.sh export docs/design/frontend/planloom.fig --node 1:2 -o out.png
# 第一个参数为 --script <file.mjs> 时，改为在同样的预加载环境中运行该脚本（只读检查工具用它在一个进程里处理整个文件，见 headless.mjs）。
set -euo pipefail

REQUIRED_VERSION=0.16.0
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

bin="$(command -v openpencil)" || { echo "未找到 openpencil，请安装 @open-pencil/cli@${REQUIRED_VERSION}" >&2; exit 1; }
entry="$(readlink -f "$bin")"
pkg="$(dirname "$entry")/.."
version="$(node -p "require('$pkg/package.json').version")"
if [[ "$version" != "$REQUIRED_VERSION" ]]; then
  echo "OpenPencil 版本为 ${version}，字体预加载只在 ${REQUIRED_VERSION} 上验证过；不自动升级，先重新验证字体加载" >&2
  exit 1
fi

core_text="$(node -p "require.resolve('@open-pencil/core/package.json', { paths: ['$pkg'] }).replace(/package\.json\$/, 'dist/text/index.js')")"
ttc="${OP_FONT_TTC:-$(find /System/Library/Fonts /System/Library/AssetsV2 -name PingFang.ttc 2>/dev/null | head -n 1 || true)}"
[[ -n "$ttc" ]] || { echo "未找到系统 PingFang.ttc，可用 OP_FONT_TTC 指定" >&2; exit 1; }

if [[ "${1:-}" == "--script" ]]; then
  [[ -n "${2:-}" ]] || { echo "用法：openpencil.sh --script <file.mjs> [参数...]" >&2; exit 2; }
  entry="$2"
  shift 2
fi

OP_CLI_PKG="$pkg" OP_CORE_TEXT="$core_text" OP_FONT_TTC="$ttc" exec node --import "$here/font-preload.mjs" "$entry" "$@"
