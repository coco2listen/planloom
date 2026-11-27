#!/bin/bash
set -euo pipefail
umask 077

release=$1
fallback=$2
merge=$3
evidence=$4
mode=${5:-install}
app="$HOME/Library/Application Support/Planloom"
previous=/Users/silas/workspace/planloom/dist/Planloom-0.0.1-local.3b9d1cca
target="gui/$(id -u)/com.planloom.local"
env_clean=(/usr/bin/env -i "HOME=$HOME" 'PATH=/usr/bin:/bin:/usr/sbin:/sbin')
cli="$app/local/bin/planloom"

hash() { /usr/bin/shasum -a 256 "$1" | awk '{print $1}'; }
version_of() {
  /usr/bin/unzip -p "$1" META-INF/MANIFEST.MF | awk '/^Implementation-Version:/{ sub("\r$", "", $2); print $2 }'
}
stopped() {
  local job
  if job=$(/bin/launchctl print "$target" 2>&1); then
    printf '%s\n' "$job" | awk -F ' = ' -v manual="$app/com.planloom.local.plist" '
      !path && $1 ~ /^[[:space:]]+path$/ { path=$2 }
      !state && $1 ~ /^[[:space:]]+state$/ { state=$2 }
      !pid && $1 ~ /^[[:space:]]+pid$/ { pid=$2 }
      END { exit path != manual || pid != "" || (state != "not running" && state != "exited") }
    '
  else
    [[ "$job" == *'Could not find service'* ]]
  fi
}
sqlite_uri() {
  python3 - "$1" "${2:-stopped}" <<'PY'
from pathlib import Path
import sys
p = Path(sys.argv[1])
wal = Path(str(p) + '-wal')
immutable = sys.argv[2] == 'stopped' and (not wal.is_file() or wal.stat().st_size == 0)
print(p.as_uri() + ('?mode=ro&immutable=1' if immutable else '?mode=ro&readonly_shm=1'))
PY
}
sqlite_read() { /usr/bin/sqlite3 -readonly "$(sqlite_uri "$1" "${3:-stopped}")" "$2"; }
schema_of() { sqlite_read "$1" 'SELECT version FROM flyway_schema_history WHERE success ORDER BY installed_rank DESC LIMIT 1;'; }
integrity() {
  [[ $(sqlite_read "$1" 'PRAGMA integrity_check;') == ok ]]
  [[ -z $(sqlite_read "$1" 'PRAGMA foreign_key_check;') ]]
}

[[ "$merge" =~ ^[0-9a-f]{40}$ ]]
new_version=$(version_of "$release/server.jar")
[[ "$new_version" == "0.0.1-local.${merge:0:8}" ]]
[[ $(version_of "$fallback/server.jar") == '0.0.1-local.94a5f253' ]]
[[ $(hash "$fallback/server.jar") == e8ac418b2e84c886a47497d45e0ce1aa16dc0ce45f392d7277dd04a1a449b699 ]]
[[ "$mode" == install || "$mode" == verify-installed ]]
[[ ! -e "$HOME/Library/LaunchAgents/com.planloom.local.plist" ]]
stopped
jq -e '.pendingRelocation == null and .cleanup == null' "$app/config.json" >/dev/null
port=$(jq -er '.port | select(type == "number" and . >= 1 and . <= 65535 and floor == .)' "$app/config.json")
workspace=$(jq -r --arg fallback "$HOME/Planloom" '.workspace // $fallback' "$app/config.json")
[[ "$workspace" == /* ]]
workspace=$(cd "$workspace" && pwd -P)
db="$workspace/planloom.db"
[[ -f "$db" && ! -L "$db" && ! -L "$db-wal" && ! -L "$db-shm" ]]
preflight="$(dirname "$0")/production-preflight.json"
jq -e --arg path "$db" --argjson port "$port" '.database == $path and .port == $port' "$preflight" >/dev/null
node_program=$(jq -er .node "$app/integration-programs.json")
[[ "$node_program" == /* && -x "$node_program" ]]

release_sha=$(hash "$release/server.jar")
if [[ "$mode" == install ]]; then
  [[ $(hash "$app/server.jar") == "$(hash "$previous/server.jar")" ]]
  backup=$(mktemp -d "${app%/*}/.planloom-release-backup.XXXXXXXX")
  /usr/bin/ditto "$app" "$backup/application-before"
  (cd "$backup" && sqlite_read "$db" '.backup database-before.db')
  integrity "$backup/database-before.db"
  [[ $(schema_of "$backup/database-before.db") == 9 ]]
  for kind in task goal; do
    /usr/bin/sqlite3 -readonly -json "$(sqlite_uri "$backup/database-before.db")" \
      "SELECT CAST(id AS TEXT) AS id, name, description FROM $kind WHERE deleted_at IS NULL ORDER BY id LIMIT 1;" >"$backup/$kind-probe.json"
  done
  jq -n --arg app "$app" --arg db "$db" --arg backup "$backup" --argjson port "$port" \
    --arg merge "$merge" --arg version "$new_version" --arg release "$release" --arg sha "$release_sha" \
    --arg fallback "$fallback" --arg fallbackSha "$(hash "$fallback/server.jar")" \
    '{app:$app,database:$db,backup:$backup,port:$port,merge:$merge,version:$version,release:$release,jarSHA256:$sha,fallback:$fallback,fallbackJarSHA256:$fallbackSha,schemaBefore:9}' \
    >"$evidence/pre-install.json"
  stopped
  cmp "$app/config.json" "$backup/application-before/config.json"
  "${env_clean[@]}" "$release/安装 Planloom.command" "$node_program" </dev/null
else
  backup=$(jq -er --arg db "$db" --arg sha "$release_sha" '
    select(.database == $db and .jarSHA256 == $sha and .schemaBefore == 9) | .backup
  ' "$evidence/pre-install.json")
  integrity "$backup/database-before.db"
  [[ $(schema_of "$backup/database-before.db") == 9 ]]
fi
[[ $(hash "$app/server.jar") == "$(hash "$release/server.jar")" ]]
cmp "$app/config.json" "$backup/application-before/config.json"
cmp <(jq -S . "$app/integration-programs.json") <(jq -S . "$backup/application-before/integration-programs.json")
"${env_clean[@]}" "$cli" start
trap '"${env_clean[@]}" "$cli" stop >/dev/null 2>&1 || true' EXIT
base="http://127.0.0.1:$port"
web_get() {
  /usr/bin/curl --noproxy '*' --fail --silent --show-error --max-time 15 \
    -H 'Sec-Fetch-Site: same-origin' -H "Origin: $base" "$base/api/$1"
}
launch_pid=$(/bin/launchctl print "$target" | awk -F ' = ' '$1 ~ /^[[:space:]]+pid$/ { print $2 }')
[[ "$launch_pid" =~ ^[0-9]+$ ]]
cli_status=$("${env_clean[@]}" "$cli" status)
[[ "$cli_status" == *"Planloom 运行中（受管进程），PID ${launch_pid}。"* ]]
web_get health | jq -e --argjson pid "$launch_pid" '.data | .status == "UP" and .service == "planloom" and .pid == $pid' >/dev/null
runtime=$(web_get settings/runtime | jq -e --argjson pid "$launch_pid" '.data | select(.processKind == "MANAGED" and .pid == $pid and .launchMode == "MANUAL") | {processKind,pid,launchMode}')
web_get settings/planning-space | jq -e --arg path "$db" '.data | .status == "AVAILABLE" and .database.path == $path' >/dev/null
web_get integrations | jq -e --arg version "$new_version" '.data.releaseVersion == $version' >/dev/null
(cd "$backup" && sqlite_read "$db" '.backup database-after.db' running)
integrity "$backup/database-after.db"
[[ $(schema_of "$backup/database-after.db") == 9 ]]
for kind in task goal; do
  if [[ -s "$backup/$kind-probe.json" ]]; then
    sample_id=$(jq -er '.[0].id | select(test("^[0-9]{1,19}$"))' "$backup/$kind-probe.json")
    web_get "${kind}s/$sample_id" | jq -e --arg kind "$kind" --slurpfile expected "$backup/$kind-probe.json" \
      '(.data[$kind] | {id: .[$kind + "Id"], name, description}) == $expected[0][0]' >/dev/null
    printf '%s 真实详情与安装前一致\n' "$kind"
  else
    printf '%s 安装前无可抽读记录\n' "$kind"
  fi
done
if [[ -n "${PLANLOOM_RELEASE_BROWSER_CHECK:-}" ]]; then
  "$node_program" "$PLANLOOM_RELEASE_BROWSER_CHECK" "$base" "$evidence"
fi
"${env_clean[@]}" "$cli" stop
trap - EXIT
stopped
if /bin/launchctl print "$target" >/dev/null 2>&1; then
  /bin/launchctl bootout "$target"
fi
stopped
jq --argjson runtime "$runtime" --argjson cliPid "$launch_pid" '. + {runtime:$runtime, cliPid:$cliPid, health:"UP", schemaAfter:9, integrity:"ok", restoredManualStopped:true}' \
  "$evidence/pre-install.json" >"$evidence/production.json"
