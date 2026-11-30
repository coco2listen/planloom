#!/bin/zsh -f

setopt errexit
release=${0:A:h}
print -r -- "PATH=$PATH"

# 从当前 PATH 记录稳定入口，也允许 Finder 会话手动输入已有路径。
program_path() {
  local name=$1 supplied=$2 candidate
  candidate=${supplied:-$(command -v -- "$name" || true)}
  if [[ -z "$candidate" && -t 0 ]]; then
    print -u2 -r -- "当前 PATH 找不到 $name。请输入绝对路径，直接回车跳过。"
    read -r candidate
  fi
  if [[ -n "$candidate" ]]; then
    if [[ "$candidate" != /* || ! -f "$candidate" || ! -x "$candidate" ]]; then
      print -u2 -r -- "RUNTIME_PATH_INVALID：$name 的绝对入口不可执行：$candidate"
      return 1
    fi
    print -r -- "$candidate"
  fi
}

java_home=$(/usr/libexec/java_home -v 25) || {
  print -u2 -r -- 'RUNTIME_PATH_INVALID：找不到 Java 25。'
  exit 1
}
node_path=$(program_path node "${1:-}")
if [[ -z "$node_path" ]]; then
  print -u2 -r -- 'RUNTIME_PATH_INVALID：找不到 Node 24。'
  exit 1
fi
"$node_path" "$release/local/bin/check-node.cjs" >/dev/null
codex_path=$(program_path codex "${2:-}")
claude_path=$(program_path claude "${3:-}")

exec "$node_path" "$release/local/dist/install-planloom.js" "$release" "$java_home/bin/java" \
  "$codex_path" "$claude_path" "$node_path"
