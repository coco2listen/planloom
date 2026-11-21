#!/bin/zsh -f

# 只保留 PATH 中可执行的绝对入口，包括稳定符号链接。
program_path() {
  local candidate
  candidate=$(command -v -- "$1") || return
  [[ "$candidate" = /* && -f "$candidate" && -x "$candidate" ]] && print -r -- "$candidate"
}

node_path=$(program_path node)
if [[ -z "$node_path" ]]; then
  print -r -- '{"error":"NODE_NOT_INSTALLED","detail":"当前 PATH 找不到可执行的 Node。"}'
  exit 1
fi

if [[ -v PLANLOOM_HOME ]]; then
  planloom_dir=$PLANLOOM_HOME
else
  planloom_dir="$HOME/Library/Application Support/Planloom"
fi
installer="$planloom_dir/local/dist/planloom-integrations.js"
if [[ "$planloom_dir" != /* || ! -f "$installer" ]]; then
  print -r -- '{"error":"INSTALLER_UNAVAILABLE","detail":"找不到已构建的 Planloom 安装器。请先安装 Planloom。"}'
  exit 1
fi

exec "$node_path" "$installer" discover "$node_path" "$(program_path codex)" "$(program_path claude)"
