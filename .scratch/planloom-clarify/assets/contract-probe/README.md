# 契约生成探针

[契约生成探针](../../issues/47-contract-codegen-probe.md) 的一次性工程。结论见该 ticket 的 `## Answer`，本文只说明结构与复现方式。

- `openapi.yaml`：正式契约骨架 + 探针样例 operation（`listGoals`、`updateGoal`、`pauseGoal`、`archiveGoal`、`getNullableProbe`），`DraftVOResult.data` 改为可空引用。不写回正式契约。
- `server/`：Spring Boot 4.1.2 + Java 25 + `openapi-generator-maven-plugin` 7.27.0；`settings.xml` 直连 Maven Central（本机全局 aliyun 镜像取不到插件）。
- `node/`：Orval 8.48.0（Web `react-query` + fetch mutator、MCP `fetch` + `zod`）、TypeScript 6.0.3、MCP 适配探针 `src/mcp-server.ts`。
- `redocly/`：Redocly 2.78.0 自定义规则 `plugin.mjs` 与反向对照 `bad-fixture.yaml`。2026-11-18 由 [契约草案：dayplan、execution 与 dayreview](../../issues/48-contract-dayplan-execution.md) 第一轮 Q10 增加 `planloom/security-responses`（每个 operation 声明 401 与 403）及对应反向用例 `/api/d`，`redocly-bad-fixture.log` 已按新夹具重新生成。
- `tools/result-mappings.py`：由契约推导 `*Result` 的 `schemaMappings` 并与 `pom.xml` 比对（探针专用）。
- 证据：`probe-java-baseline.log`（未调整序列化时）、`probe-java.log`、`web-runtime.log`、`redocly-bad-fixture.log`、`codex.jsonl` 与 `mcp-tool.log`。

## 复现

本机 `mvn` 被 jenv shim 固定为 JDK 21，须直接调用 Homebrew 的 Maven。

```bash
export JAVA_HOME=$(/usr/libexec/java_home -v 25)
cd server && /opt/homebrew/bin/mvn -s ../settings.xml clean test        # 输出 PROBE| 行
/opt/homebrew/bin/mvn -s ../settings.xml package -DskipTests
$JAVA_HOME/bin/java -jar target/contract-probe-0.0.1.jar --server.port=18080 --server.address=127.0.0.1 &

cd ../node && npm ci --registry https://registry.npmjs.org
npx orval --config orval.config.mjs && npx tsc -p .
node_modules/.bin/esbuild src/web-runtime.ts --bundle --platform=node --format=esm --outfile=dist/web-runtime.mjs && node dist/web-runtime.mjs
node_modules/.bin/esbuild src/mcp-server.ts --bundle --platform=node --format=esm --outfile=dist/mcp-server.mjs

cd .. && REDOCLY_TELEMETRY=off node/node_modules/.bin/redocly lint openapi.yaml --config redocly/redocly.yaml
python3 tools/result-mappings.py openapi.yaml --check server/pom.xml
```

Codex 验证（stdin 必须关闭，否则 `codex exec` 一直等待输入）：

```bash
codex exec --json --skip-git-repo-check -s read-only -c approval_policy='"never"' \
  -c 'mcp_servers.planloom.command="node"' -c "mcp_servers.planloom.args=[\"$PWD/node/dist/mcp-server.mjs\"]" \
  -c 'mcp_servers.planloom.default_tools_approval_mode="approve"' "<提示词>" < /dev/null
```
