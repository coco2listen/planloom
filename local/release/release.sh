#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")/../.."
root=$PWD

fail() {
  printf 'release: %s\n' "$*" >&2
  exit 1
}

usage() {
  cat <<'EOF'
用法：local/release/release.sh [--install-smoke] [版本]

不传版本时使用 server/pom.xml 的 revision。脚本在 dist/ 生成发行目录，
并在 dist/release/Planloom-<版本>/ 写入压缩包、SHA256SUMS 和 source.txt。

--install-smoke  打包后运行正式安装冒烟。只能在无 Planloom 数据的干净
                 macOS 账户或 VM 中运行，默认端口 18089。
EOF
}

install_smoke=false
version=
for argument in "$@"; do
  case "$argument" in
    --install-smoke) install_smoke=true ;;
    -h|--help) usage; exit 0 ;;
    -*) fail "未知参数：$argument" ;;
    *)
      [[ -z "$version" ]] || fail '只能指定一个版本。'
      version=$argument
      ;;
  esac
done

# shellcheck source=scripts/toolchain.sh
source scripts/toolchain.sh
version=${version:-$(planloom_project_version)}
[[ -n "$version" ]] || fail '无法从 server/pom.xml 读取版本。'
if [[ ! "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+([.-][a-zA-Z0-9.-]+)?$ ]]; then
  fail '请指定有效的发行版本。'
fi

name="Planloom-$version"
release_dir="$root/dist/$name"
artifact_dir="$root/dist/release/$name"
archive="$artifact_dir/$name.tar.gz"
[[ ! -e "$release_dir" ]] || fail "发行目录已存在：$release_dir。请移除后重试或换一个版本。"
[[ ! -e "$artifact_dir" ]] || fail "发行制品目录已存在：$artifact_dir。请移除后重试或换一个版本。"

./local/release/build.sh "$version"
[[ -d "$release_dir" ]] || fail "打包未生成发行目录：$release_dir"

mkdir -p "$artifact_dir"
COPYFILE_DISABLE=1 tar -C "$root/dist" -czf "$archive" "$name"
(
  cd -- "$artifact_dir"
  shasum -a 256 "$name.tar.gz" > SHA256SUMS
  shasum -a 256 -c SHA256SUMS
)

dirty=false
if [[ -n "$(git status --porcelain --untracked-files=no)" ]]; then
  dirty=true
fi
{
  printf 'version=%s\n' "$version"
  printf 'commit=%s\n' "$(git rev-parse HEAD)"
  printf 'tree=%s\n' "$(git rev-parse 'HEAD^{tree}')"
  printf 'dirty=%s\n' "$dirty"
} > "$artifact_dir/source.txt"

if $install_smoke; then
  extracted=$(mktemp -d "${TMPDIR:-/tmp}/planloom-install.XXXXXXXX")
  trap 'rm -rf -- "$extracted"' EXIT
  tar -xzf "$archive" -C "$extracted"
  PLANLOOM_RELEASE_PORT="${PLANLOOM_RELEASE_PORT:-18089}" \
    node "$root/scripts/verify-release.mjs" "$extracted/$name"
fi

printf '\n发行目录：%s\n' "$release_dir"
printf '发行制品：%s\n' "$archive"
printf '校验文件：%s\n' "$artifact_dir/SHA256SUMS"
printf '来源记录：%s\n' "$artifact_dir/source.txt"
if ! $install_smoke; then
  printf '%s\n' \
    '' \
    '未运行正式安装冒烟。请在无 Planloom 数据的干净 macOS 账户或 VM 中执行：' \
    "  PLANLOOM_RELEASE_PORT=18089 node scripts/verify-release.mjs <解包目录>"
fi
