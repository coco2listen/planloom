# 工单 15 发行演练

## 合并与正式构建

[PR #19](https://github.com/coco2listen/planloom/pull/19) 已合并至 `main`，合并提交为 `e3504f038c6c8be505078d2a2d91fd2a9237e627`。第三次尝试的 macOS 验证通过，验证分支头为 `199a3c44a16c9d48ccdb74fbe1fb57b84a968c84`。CI 检出树与正式合并树均为 `f0f77aecef005b0704b89f063a545afe8b033ad3`。首次 runner 领取任务连接超时，第二次 runner 的 `PATH` 缺少 NVM 的 Node 24，重新配置后通过。 [GitHub 作业](https://github.com/coco2listen/planloom/actions/runs/45850877904/job/140021076111) · [验证作业信息](github-verified-job.json) · [检出树](github-checkout.txt) · [合并树](github-merged-tree.txt)

正式发行目录为 `/Users/silas/workspace/planloom-release-e3504f03/dist/Planloom-0.0.1-local.e3504f03`。用该合并树的原发行脚本和 JDK 25 构建。JAR SHA-256 为 `0eab861668b87b9bcfba7b83152e21f3e9884ca24206f0f7503c87ba14712893`。同一正式包与兼容回退包的 V9 安装、升级和回退已在隔离环境通过，三段启动产生独立受管 PID，SQLite 始终 V9。 [发行信息](formal-release.json) · [摘要](formal-release.sha256) · [正式包隔离升级](final-v9-upgrade-e3504f03/isolated-upgrade.json)

正式包已安装到 `/Users/silas/Library/Application Support/Planloom`。升级前独立备份在 `/Users/silas/Library/Application Support/.planloom-release-backup.qzDz3nH0`。以同一规划空间启动后，`launchd`、CLI 和 Web 健康 PID 均为 80148，健康为 `UP`，安装前与安装后 SQLite 均为 V9 且完整性通过。真实任务的 ID、名称和描述与备份一致，旧库无可抽读的有效目标。真实 Chrome 158 的日计划、目标、任务和统计均已渲染，页面根无横向溢出。验证后恢复原手动停止且卸载的状态。 [安装及真实健康](production-e3504f03/production.json) · [浏览器](production-e3504f03/production-browser.json) · [读回日志](production-e3504f03/verify-final.log)

正式读取脚本的首次尝试在安装后误解析 CLI 的 PID；续验又发现命令使用的页面选择器漏掉日计划的页头。补验改用明确的变量边界、`launchctl` 顶层状态和浏览器可访问标题，复用了已有备份和已核对摘要的同一安装，成功读完并卸载作业。 [首次安装日志](production-e3504f03/install.log) · [浏览器探针修订前](production-e3504f03/verify-resume.log) · [补验脚本](install-current-v9.sh)

正式包的真实 Chrome 项目安装、Codex 项目信任变化、原生批准／拒绝和 Inspector 同 PID 均复验通过。Claude Code 项目安装及原生 CLI 注册读回通过，隔离会话仍未登录。Finder 有打开包装脚本的替代证据。VoiceOver 实际播报和实体触点保持待验证。 [正式包原生证据](final-native-e3504f03/release-chain.json) · [实机覆盖](../13/native.md)

## 隔离安装、升级和回退

`isolated-upgrade.mjs` 使用旧发行包、新发行包和独立临时 HOME。依次从 V8 版通过真实 HTTP 写入任务，以原安装脚本切换到 V9 版，再通过同一规划空间读回。演练同时核对两个包的 JAR 摘要、实际运行版本、CLI 与 launchd 和健康回执的 PID、SQLite 版本和完整性。回退把升级后的数据库保存在独立副本，以 V8 包和升级前快照恢复，核对原任务仍可读，升级后新增任务仍保存在 V9 副本中。

在主工作树运行，传入冻结旧包、待测新包和一个尚未存在的目录。脚本需要 macOS GUI launchd、Node 24、JDK 25 和系统 `sqlite3`。正式安装器要求 `com.planloom.local` 不存在于已加载作业，避免在同一 GUI 域对现有应用产生影响。当前正式应用若在使用中，等它结束后再执行演练。

```sh
assets="$PWD/.scratch/site-experience-motion/assets/acceptance/15"
old_release="$PWD/dist/Planloom-0.0.1-local.3b9d1cca"
new_release=/实际待测发行目录
node "$assets/isolated-upgrade.mjs" "$old_release" "$new_release" "$assets/upgrade-evidence"
```

证据目录保留 `isolated-upgrade.json` 和隔离服务日志。演练数据、应用和 launchd 作业在结束后清理。`isolated-upgrade.expected.json` 记录 V8、V9 和回退 V8 的可重复观察。旧版发布目录和已安装程序 JAR 的 SHA-256 均为 `4cdd6f578c043c6e3eda62b6a1c15a6c931672dee7af03070759ae9698b45ac0`。最终验收应使用合并提交生成的发行目录。

隔离预演 `0.0.1-local.3b9d1cca → 0.0.1-step15.rehearsal → 0.0.1-local.3b9d1cca` 已通过。三次健康 PID 为 46034、46141、46247，分别与真实 `launchd`、CLI 和 Web 运行状态相符。原任务 ID、名称和说明三次均一致，SQLite V8→V9→V8 的完整性检查为 `ok`。V9 阶段新写的任务保留在 V9 副本。首轮记录显示探针误读 `TaskVO` 的标识字段。次轮在停服快照报 `unable to open database file`。最终轮以 `mode=ro` URI 读取，确认没有待重放 WAL 时加 `immutable=1`。[预演结果](step15-upgrade-rehearsal-r3/isolated-upgrade.json) · [首次日志](step15-upgrade-rehearsal.log) · [停服快照日志](step15-upgrade-rehearsal-r2.log)

正式路径的预检确认现存数据库已为 V9，完整性为 `ok`，当前无搬迁和清理安排。正式回退包来自精确主线基点 `94a5f253f599697163be4d1829959e9121fe52f1`。以下 `--same-v9` 演练依次安装基点、过渡版、基点，在同一 V9 数据库中核对基点和过渡版写入的两条记录，保留当前数据库文件及升级后的写入。

```sh
assets="$PWD/.scratch/site-experience-motion/assets/acceptance/15"
fallback=/Users/silas/workspace/planloom-release-fallback-94a5f253/dist/Planloom-0.0.1-local.94a5f253
next=/Users/silas/workspace/planloom-site-experience-integration/dist/Planloom-0.0.1-step15.rehearsal
node "$assets/isolated-upgrade.mjs" "$fallback" "$next" "$assets/rollback-v9-evidence" --same-v9
```

主线基点的分离工作树保持干净。正式脚本 `local/release/build.sh 0.0.1-local.94a5f253` 在 JDK 25 环境成功。首次尝试受 `jenv` 的 Maven shim 影响，实际用了 JDK 21，清理目标目录并改用 Homebrew Maven 和明确的 JDK 25 后修复。发行目录中 `server.jar` 的 SHA-256 为 `e8ac418b2e84c886a47497d45e0ce1aa16dc0ce45f392d7277dd04a1a449b699`。[构建通过日志](rollback-94a5f253-build-r2.log) · [首次失败日志](rollback-94a5f253-build.log)

基点、过渡版、基点回退的隔离演练通过。三次受管 PID 为 59886、60005、60119。SQLite 始终为 V9，完整性检查均为 `ok`，回退保持同一数据库文件的设备号和 inode。两版分别写入的任务在回退后都可按原 ID 读回原内容。[V9 隔离证据](rollback-v9-main-rehearsal/isolated-upgrade.json)

## 正式发行预检与读回

以下片段供正式放行后在同一个 Bash 会话执行。使用当前应用记录的 Node，保留既有启动模式和客户端配置。最后一次只读预检观察到 `com.planloom.local` 为手动、已停止，端口为 `18080`，已安装 JAR 与上一次发行目录哈希一致。启动前重新核对，因为程序、监听和规划空间可能已改变。若存在待执行搬迁、待清理旧目录或无有效数据库，停止发行操作，先确认规划空间。真实数据库为 V9，回退使用支持 V9 的主线基点发行目录。保留经核验的独立数据库备份后再升级。

```bash
set -euo pipefail
umask 077
app="$HOME/Library/Application Support/Planloom"
installed_release=/Users/silas/workspace/planloom/dist/Planloom-0.0.1-local.3b9d1cca
fallback_release=/Users/silas/workspace/planloom-release-fallback-94a5f253/dist/Planloom-0.0.1-local.94a5f253
new_release=/实际合并提交的发行目录
launch_target="gui/$(id -u)/com.planloom.local"
release_env=(/usr/bin/env -i "HOME=$HOME" 'PATH=/usr/bin:/bin:/usr/sbin:/sbin')
cli="$app/local/bin/planloom"

assert_stopped() {
  local job
  if job=$(/bin/launchctl print "$launch_target" 2>&1); then
    printf '%s\n' "$job" | awk -F ' = ' -v manual="$app/com.planloom.local.plist" \
      -v automatic="$HOME/Library/LaunchAgents/com.planloom.local.plist" '
        $1 ~ /^[[:space:]]+path$/ { path=$2 }
        $1 ~ /^[[:space:]]+state$/ { state=$2 }
        $1 ~ /^[[:space:]]+pid$/ { pid=$2 }
        END { exit (path != manual && path != automatic) || pid != "" || (state != "not running" && state != "exited") }
      '
  else
    [[ "$job" == *'Could not find service'* ]]
  fi
}

jar_hash() { /usr/bin/shasum -a 256 "$1" | awk '{print $1}'; }
jar_version() {
  /usr/bin/unzip -p "$1" META-INF/MANIFEST.MF | awk '/^Implementation-Version:/{ sub("\r$", "", $2); print $2 }'
}
sqlite_uri() {
  python3 - "$1" "${2:-stopped}" <<'PY'
import pathlib
import sys
path = pathlib.Path(sys.argv[1])
wal = path.with_name(path.name + '-wal')
closed = sys.argv[2] == 'stopped'
immutable = closed and (not wal.is_file() or wal.stat().st_size == 0)
print(path.as_uri() + '?mode=ro' + ('&immutable=1' if immutable else '&readonly_shm=1'))
PY
}
sqlite_read() {
  /usr/bin/sqlite3 -readonly "$(sqlite_uri "$1")" "$2"
}
schema_version() {
  sqlite_read "$1" 'SELECT version FROM flyway_schema_history WHERE success ORDER BY installed_rank DESC LIMIT 1;'
}
assert_integrity() {
  [[ $(sqlite_read "$1" 'PRAGMA integrity_check;') == ok ]]
  [[ -z $(sqlite_read "$1" 'PRAGMA foreign_key_check;') ]]
}

assert_stopped
jq -e '.pendingRelocation == null and .cleanup == null' "$app/config.json" >/dev/null
port=$(jq -er '.port | select(type == "number" and . >= 1 and . <= 65535 and floor == .)' "$app/config.json")
workspace=$(jq -r --arg fallback "$HOME/Planloom" '.workspace // $fallback' "$app/config.json")
[[ "$workspace" == /* ]]
workspace=$(cd "$workspace" && pwd -P)
db="$workspace/planloom.db"
[[ -f "$db" && ! -L "$db" ]]
[[ ! -L "$db-wal" && ! -L "$db-shm" ]]
node_program=$(jq -er '.node' "$app/integration-programs.json")
[[ "$node_program" == /* && -x "$node_program" ]]
[[ $(jar_hash "$app/server.jar") == "$(jar_hash "$installed_release/server.jar")" ]]
[[ $(jar_hash "$fallback_release/server.jar") == e8ac418b2e84c886a47497d45e0ce1aa16dc0ce45f392d7277dd04a1a449b699 ]]
version=$(jar_version "$new_release/server.jar")
[[ -n "$version" && "$version" != "$(jar_version "$fallback_release/server.jar")" ]]

backup=$(mktemp -d "${app%/*}/.planloom-release-backup.XXXXXXXX")
/usr/bin/ditto "$app" "$backup/application-before"
(cd "$backup" && sqlite_read "$db" '.backup database-before.db')
assert_integrity "$backup/database-before.db"
[[ $(schema_version "$backup/database-before.db") == 9 ]]

# 样本仅保存在权限 0700 的备份目录。终端只输出校验结果。
for kind in task goal; do
  /usr/bin/sqlite3 -readonly -json "$(sqlite_uri "$backup/database-before.db")" \
    "SELECT CAST(id AS TEXT) AS id, name, description FROM $kind ORDER BY id LIMIT 1;" > "$backup/$kind-probe.json"
done
printf '独立备份 %s\n待安装 %s %s\n' "$backup" "$version" "$(jar_hash "$new_release/server.jar")"
```

核对备份成功后执行安装，记录同一端口、经环境核实的启动模式、受管进程和规划空间。SQLite V9 的独立读回使用备份 API，不需要在已升级的真实业务中写入样本。真实业务详情读取只输出匹配结果，现有任务或目标为空时如实记载。

```bash
assert_stopped
cmp "$app/config.json" "$backup/application-before/config.json"
"${release_env[@]}" "$new_release/安装 Planloom.command" "$node_program" </dev/null
[[ $(jar_hash "$app/server.jar") == "$(jar_hash "$new_release/server.jar")" ]]
"${release_env[@]}" "$cli" start
base="http://127.0.0.1:$port"

web_get() {
  /usr/bin/curl --noproxy '*' --fail --silent --show-error --max-time 15 \
    -H 'Sec-Fetch-Site: same-origin' -H "Origin: $base" "$base/api/$1"
}

launch_pid=$(/bin/launchctl print "$launch_target" | awk -F ' = ' '$1 ~ /^[[:space:]]+pid$/ { print $2 }')
[[ "$launch_pid" =~ ^[0-9]+$ ]]
web_get health | jq -e --argjson pid "$launch_pid" '.data | .status == "UP" and .service == "planloom" and .pid == $pid' >/dev/null
runtime=$(web_get settings/runtime | jq -e --argjson pid "$launch_pid" \
  '.data | select(.processKind == "MANAGED" and .pid == $pid) | {processKind, pid, launchMode}')
web_get settings/planning-space | jq -e --arg path "$db" '.data | .status == "AVAILABLE" and .database.path == $path' >/dev/null
web_get integrations | jq -e --arg version "$version" '.data.releaseVersion == $version' >/dev/null
(cd "$backup" && /usr/bin/sqlite3 -readonly "$(sqlite_uri "$db" running)" '.backup database-after.db')
assert_integrity "$backup/database-after.db"
[[ $(schema_version "$backup/database-after.db") == 9 ]]
for kind in task goal; do
  if [[ -s "$backup/$kind-probe.json" ]]; then
    sample_id=$(jq -er '.[0].id | select(test("^[0-9]{1,19}$"))' "$backup/$kind-probe.json")
    web_get "${kind}s/$sample_id" | jq -e --arg kind "$kind" --slurpfile expected "$backup/$kind-probe.json" \
      '(.data[$kind] | {id: .[$kind + "Id"], name, description}) == $expected[0][0]' >/dev/null
    printf '%s 真实详情与升级前一致\n' "$kind"
  else
    printf '%s 升级前无可抽读记录\n' "$kind"
  fi
done
printf '%s\n版本 %s，SQLite V%s\n' "$runtime" "$version" "$(schema_version "$backup/database-after.db")"
```

## 正式回退路径

仅在决定回退时执行。停止已确认的受管进程，重新核对规划空间和 V9 数据库，再用发布前主线基点的安装器切回程序。先独立备份 V9 最新数据，继续使用同一数据库，保留正式发行后写入的内容。若数据库版本、路径或搬迁安排已变化，按现场证据判断回退路径。

```bash
"${release_env[@]}" "$cli" stop
assert_stopped
jq -e '.pendingRelocation == null and .cleanup == null' "$app/config.json" >/dev/null
active_workspace=$(jq -r --arg fallback "$HOME/Planloom" '.workspace // $fallback' "$app/config.json")
[[ $(cd "$active_workspace" && pwd -P) == "$workspace" ]]
[[ -f "$db" && ! -L "$db" && ! -L "$db-wal" && ! -L "$db-shm" ]]
before_file=$(/usr/bin/stat -f '%d:%i' "$db")
(cd "$backup" && sqlite_read "$db" '.backup database-before-rollback.db')
assert_integrity "$backup/database-before-rollback.db"
[[ $(schema_version "$backup/database-before-rollback.db") == 9 ]]
[[ $(jar_hash "$fallback_release/server.jar") == e8ac418b2e84c886a47497d45e0ce1aa16dc0ce45f392d7277dd04a1a449b699 ]]
"${release_env[@]}" "$fallback_release/安装 Planloom.command" "$node_program" </dev/null
[[ $(jar_hash "$app/server.jar") == "$(jar_hash "$fallback_release/server.jar")" ]]
"${release_env[@]}" "$cli" start
launch_pid=$(/bin/launchctl print "$launch_target" | awk -F ' = ' '$1 ~ /^[[:space:]]+pid$/ { print $2 }')
[[ "$launch_pid" =~ ^[0-9]+$ ]]
web_get health | jq -e --argjson pid "$launch_pid" '.data | .status == "UP" and .service == "planloom" and .pid == $pid' >/dev/null
web_get settings/runtime | jq -e --argjson pid "$launch_pid" '.data | .processKind == "MANAGED" and .pid == $pid' >/dev/null
web_get settings/planning-space | jq -e --arg path "$db" '.data | .status == "AVAILABLE" and .database.path == $path' >/dev/null
fallback_version=$(jar_version "$fallback_release/server.jar")
web_get integrations | jq -e --arg version "$fallback_version" '.data.releaseVersion == $version' >/dev/null
[[ $(/usr/bin/stat -f '%d:%i' "$db") == "$before_file" ]]
printf '已回退程序至 %s，使用原 V9 数据库，PID %s\n' "$fallback_version" "$launch_pid"
```
