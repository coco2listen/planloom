# 02: 复现并处理 `INVALID_SERVICE_RESPONSE`

**What to build:** 定位本轮 Goal Planning 遇到的 `INVALID_SERVICE_RESPONSE`。让用户能根据准确的错误与恢复条件继续。

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] 尽可能取得失败工具、脱敏响应、实际 MCP 入口及服务版本，在隔离实例建立可重复的复现。
- [x] 根据证据区分通用响应校验失败、作息字段兼容性和写入响应不明。对已确认的根因修复后复跑原场景及相应回归。
- [x] MCP stdio 和服务端证据表明，失败读取不会被解释为对象不存在或已核实。涉及写入时按能确认的结果准确反馈。
- [x] 若原始证据不足，记录缺失项、影响及恢复条件。将原始事件的根因标为未验证，并分别记录可复现的同名错误及其回归结果。

原始需求 10。 [规格](../spec.md)

## Comments

### 2026-11-25 · 原始事件与隔离重放

- 原始会话 `01a21179-fe3c-77c0-b379-c4fca5fb7fb8` 的工具轨迹记录当前 Codex 入口的 `get_health` 多次失败。MCP 返回 `isError: true`、`status: 502`、`code: INVALID_SERVICE_RESPONSE`，`detail` 原文为「服务返回 HTTP 200，响应不符合 Planloom API 约定。」同一轨迹中该工具的描述仍是 `Check whether the local Planloom service is healthy and the planning space is initialized.`。仓库历史显示，`898a70ad^` 的该工具要求 `initialized: boolean`，`898a70ad` 随规划空间自动建库移除了此要求与服务字段。
- 原会话记录当时项目注册为 Node `v24.22.3` 和 Planloom 安装目录中的 `local/dist/planloom-mcp.js`，无 MCP 专用环境变量覆写。直接读取同一项目配置、用同一命令和参数新启动的 MCP 返回 `{"pid":32229,"service":"planloom","status":"UP"}`。本机随后记录到同项目的 Codex MCP 进程于 22:06:54 启动，当前安装构件与 PID 32229 的 Java 服务于 23:50 更新和启动。该安装的 JAR manifest 版本为 `0.0.1-local.3b9d1cca`。旧 MCP 构件字节与失败请求对应的原始 HTTP 响应体没有留存，无法补做这两项历史比对。失败工具描述、已知契约差异、同入口成功对照和历史构件重放共同定位到升级后仍运行的旧 MCP。
- 用 `898a70ad^` 构建的历史 MCP 从固定入口接入 stdio，保持进程运行，将入口切换为新 MCP，再启动独立规划空间中的同版 JAR。服务实际返回 HTTP 200，`data` 仅有 `pid`、`service`、`status`。保留的旧进程返回与原事件逐字段相同的 MCP 错误，结束旧进程后由同一入口启动的新进程返回 `UP`，PID 与服务直接读回一致。[历史重放快照](../../../local/evals/expected/MCP-response-health-reload.snap)
- 正式安装器替换已有版本完成后提示重启仍打开的 Codex，并在原项目重新调用 `get_health`。首次安装不显示这条升级提示。通过临时 HOME、独立环回端口和临时发行目录执行正式 `安装 Planloom.command` 两次，改动前输出 `fresh: no-reload-hint` 和 `upgrade: no-reload-hint`，改动后输出 `fresh: no-reload-hint` 和 `upgrade: reload-hint`。当前真实安装与打开的 Codex 会话均未被修改。接续规划需要先用新的 MCP 取得 `UP`，然后重新成功读取当前规划所依赖的目标、路线和规则。若重启后仍报错，留存失败工具名、脱敏 MCP 错误及对应 HTTP 状态和响应体、项目注册入口与服务构件版本，用于隔离复验。

### 验收

| 项目 | 结果与证据 |
| --- | --- |
| 原始工具、入口、版本及隔离复现 | 通过。原始 HTTP 响应体与旧构件字节缺失，使用历史源码构件与同版本 JAR 恢复行为对照。 |
| 根因与不同响应路径 | 通过。原始事件与升级后旧 `get_health` 对新响应的校验失败一致。独立注入下，通用读取异常为 `invalid-service-response`，作息兼容问题为 `schedule-settings-unavailable` 并给出三个缺失字段，提交后持续无法校验的写入为 `RESULT_UNVERIFIED`。[同名响应回归快照](../../../local/evals/expected/MCP-response-known-failures.snap) |
| MCP 失败读取和不明写入 | 通过。被注入异常的目标详情返回 `isError: true`，实际对象仍由服务读回。两次写入 HTTP 201，使用相同请求体与同一个幂等键。客户端只报告待核实，服务读回仅有一条目标和一次创建历史。[同名响应回归快照](../../../local/evals/expected/MCP-response-known-failures.snap) |
| 真实 Codex 的故障反馈 | 通过。健康响应无法校验时，Codex 保留错误与证据缺口，提示重启 Codex 后在原项目复查。Java 直接读回为 `UP` 且已有目标，该轮 Codex 没有读取下游业务对象或写入。独立停服用例仍说明 `SERVICE_UNAVAILABLE` 和 `planloom start`。[响应异常](../../../local/evals/expected/GP-workflow-service-response.snap) · [实际停服](../../../local/evals/expected/GP-workflow-service-down.snap) |
| 原始缺失项及恢复条件 | 已记录。用原会话的真实错误和历史构件定位根因，原始 HTTP 响应体与旧安装字节未核实。故障代理的作息、业务读取与写入快照记录独立回归。 |

从仓库根目录运行以下命令前，安装 Node 24、Java 25 和仓库依赖，并将 `PLANLOOM_TEST_JAR` 配置为打包 JAR 的绝对路径。复验原版本可读取留存的 `0.0.1-local.3b9d1cca` JAR，常规复验可以使用当前打包 JAR。

```bash
npm run build --workspace @planloom/local
legacy_dir=$(mktemp -d)
git archive 898a70ad^ local/src local/tsconfig.json local/package.json | tar -x -C "$legacy_dir"
ln -s "$PWD/node_modules" "$legacy_dir/node_modules"
node node_modules/typescript/bin/tsc -p "$legacy_dir/local/tsconfig.json"
PLANLOOM_EVAL_LEGACY_MCP="$legacy_dir/local/dist/planloom-mcp.js" \
  node local/evals/service-response.ts health-reload known-failures
node local/evals/goal-workflow.ts service-response service-down
```

### 集成复验

合入五阶段流程后，真实响应异常用例捕获到故障答复漏报进度。明确五阶段流程在读取失败时也报告进度与阶段状态后，`service-response` 和 `service-down` 均重新通过版本化快照与语义评分。本机复验投影和脱敏工具轨迹在 `/private/tmp/planloom-goal-planning-evidence.6KZ2oR/02/integration/goal-workflow-yzE16t/`。
