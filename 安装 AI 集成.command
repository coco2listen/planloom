#!/bin/zsh -f

# 只保留 PATH 中可执行的绝对入口，包括稳定符号链接。
program_path() {
  local candidate
  candidate=$(command -v -- "$1") || return
  [[ "$candidate" = /* && -f "$candidate" && -x "$candidate" ]] && print -r -- "$candidate"
}

if [[ -t 0 ]]; then
  print -u2 -r -- "PATH=$PATH"
fi
node_path=$(program_path node)
if [[ -z "$node_path" && -t 0 ]]; then
  print -u2 -r -- '当前 PATH 找不到 Node。请输入 Node 24 的可执行绝对路径。'
  IFS= read -r node_path
fi
if [[ -z "$node_path" ]]; then
  print -r -- '{"error":"NODE_NOT_INSTALLED","detail":"当前 PATH 找不到可执行的 Node。"}'
  exit 1
fi
if [[ "$node_path" != /* || ! -f "$node_path" || ! -x "$node_path" ]]; then
  print -r -- '{"error":"PATH_INVALID","detail":"输入的 Node 路径不是可执行的绝对入口。"}'
  exit 1
fi

node_version=$("$node_path" --version 2>/dev/null)
if [[ "$node_version" != v24.* ]]; then
  print -r -- '{"error":"NODE_VERSION_INVALID","detail":"运行 AI 集成安装器需要 Node 24。"}'
  exit 1
fi
if [[ -t 0 ]]; then
  print -u2 -r -- "Node $node_version（$node_path）"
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

default_directory=$("$node_path" "$installer" recorded-directory)
if [[ $? -ne 0 ]]; then
  print -r -- "$default_directory"
  exit 1
fi
if [[ "$default_directory" == 'null' ]]; then
  default_directory=''
fi
if [[ -n "$default_directory" ]]; then
  print -u2 -r -- "请输入项目目录的绝对路径（直接回车使用：$default_directory）。"
else
  print -u2 -r -- '请输入项目目录的绝对路径。'
fi
IFS= read -r directory || exit 1
directory=${directory:-$default_directory}

exec "$node_path" "$installer" discover "$directory" "$node_path" "$(program_path codex)" "$(program_path claude)"
