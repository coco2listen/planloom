# macOS 验证与发行预检

`verify-macos` 使用带 `planloom-visual-macos` 标签的自管运行器。准备运行器时，从启动运行器的同一用户和 shell 环境执行以下预检。Node 由 NVM 管理时，在该环境加载对应版本，并将 `PATH` 传给运行器进程。

```bash
bash scripts/verify.sh --preflight
```

预检打印实际的 Node、npm、JDK 和 Maven 版本与路径，并检查视觉基线使用的 PingFang SC。Node 补丁版本以根 `package.json` 的 `engines` 为准，CI 在 `npm ci --engine-strict` 执行完整检查。需要指定 JDK 时使用 `PLANLOOM_VERIFY_JAVA_HOME`。

一次性运行器用 `--ephemeral --no-default-labels --labels planloom-visual-macos` 注册。启动后、有权限查询仓库 Actions runners 的会话可在加 PR 标签前确认目标运行器为 `online` 且 `busy` 为 `false`。

```bash
gh api --paginate repos/{owner}/{repo}/actions/runners \
  --jq '.runners[] | select(any(.labels[]; .name == "planloom-visual-macos")) | {name, status, busy}'
```

`local/release/build.sh <version>` 在打包前复用同一套工具检查，并使用预检所解析的 Maven 和 JDK。

## 集成验证和专项评估

`npm run verify` 是仓库集成验证入口。其中「任务永久删除弹窗双视口严格视觉」阶段使用同一份打包 JAR 单独执行该画板用例。 [验证脚本](../../scripts/verify.sh)

涉及真实 Codex 或本地评估场景的改动，按场景说明单独运行受影响的入口。验收记录分别列出 `npm run verify` 和各专项评估的候选提交、实际命令、退出结果与证据，未运行的场景标为未验证。 [评估场景](../../local/evals/scenarios/) · [ADR 0009](../adr/0009-skill-and-mcp-distribution.md)

## 数据结构升级与版本回退

启动时比较数据库最新 Flyway 迁移版本与程序支持的最高迁移版本。数据库版本较高时判定为 `NEWER_THAN_APP`，即使旧程序依赖的字段还在。 [版本检查](../../server/src/main/java/com/planloom/setup/service/impl/WorkspaceDatabase.java)

如果规格要求旧程序直接打开升级后的数据库，先核对回退目标支持的迁移版本、迁移历史校验与依赖的表和字段，再用隔离副本验证旧程序可以启动并读回业务数据。采用备份回退时，使用升级前单独保留的兼容备份验证恢复。自动升级成功后会清理本次迁移的临时备份。 [ADR 0015](../adr/0015-planning-space-auto-provisioning.md#consequences)
