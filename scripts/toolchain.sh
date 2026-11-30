# 由 Bash 验证脚本与 Zsh 发行脚本共同加载。
planloom_project_version() {
  sed -n 's/^[[:space:]]*<revision>\([^<]*\)<\/revision>[[:space:]]*$/\1/p' server/pom.xml
}

planloom_toolchain_fail() {
  printf '%s\n' "$1" >&2
  exit 1
}

planloom_prepare_toolchain() {
  local node_path npm_path node_version npm_version jdk jdk_version maven_version
  local jdk_pattern='^javac[[:space:]]25([.+-]|$)'
  local maven_jdk_pattern='Java[[:space:]]version:[[:space:]]25([.+,-]|$)'

  node_path=$(command -v node) || planloom_toolchain_fail '当前 PATH 找不到 Node 24。'
  node_version=$("$node_path" local/bin/check-node.cjs 2>&1) ||
    planloom_toolchain_fail "$node_version（$node_path）"
  npm_path=$(command -v npm) || planloom_toolchain_fail '当前 PATH 找不到 npm。'
  npm_version=$("$npm_path" --version) || planloom_toolchain_fail "无法运行 npm：$npm_path"
  printf 'Node %s (%s)\nnpm %s (%s)\n' "$node_version" "$node_path" "$npm_version" "$npm_path"

  # macOS 的交互式 shell 可能由 jenv 选中了其他 JDK。
  jdk=${PLANLOOM_VERIFY_JAVA_HOME:-}
  if [[ -z "$jdk" && -x /usr/libexec/java_home ]]; then
    jdk=$(/usr/libexec/java_home -v 25 2>/dev/null) || jdk=
  fi
  export JAVA_HOME=${jdk:-${JAVA_HOME:-}}
  [[ -n "$JAVA_HOME" && -x "$JAVA_HOME/bin/java" && -x "$JAVA_HOME/bin/javac" ]] ||
    planloom_toolchain_fail '需要 JDK 25。请安装 JDK 25 或设置 PLANLOOM_VERIFY_JAVA_HOME。'
  jdk_version=$("$JAVA_HOME/bin/javac" -version 2>&1) ||
    planloom_toolchain_fail "无法运行 javac：$jdk_version"
  [[ "$jdk_version" =~ $jdk_pattern ]] ||
    planloom_toolchain_fail "需要 JDK 25，当前为 $jdk_version。请检查 PLANLOOM_VERIFY_JAVA_HOME。"
  export PATH="$JAVA_HOME/bin:$PATH"

  PLANLOOM_MAVEN=$(command -v mvn) || planloom_toolchain_fail '当前 PATH 找不到 Maven。'
  if command -v jenv >/dev/null && [[ "$PLANLOOM_MAVEN" = "$(jenv root)/shims/mvn" ]]; then
    PLANLOOM_MAVEN=$(jenv which mvn) || planloom_toolchain_fail '无法解析 jenv 的 Maven 入口。'
  fi
  maven_version=$("$PLANLOOM_MAVEN" --version) ||
    planloom_toolchain_fail "无法运行 Maven：$PLANLOOM_MAVEN"
  [[ "$maven_version" =~ $maven_jdk_pattern ]] ||
    planloom_toolchain_fail "Maven 需要使用 JDK 25，当前环境：$maven_version"
  printf '%s (%s)\nMaven (%s)\n%s\n' "$jdk_version" "$JAVA_HOME" "$PLANLOOM_MAVEN" "$maven_version"
}
