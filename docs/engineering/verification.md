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

`npm run verify` 是全量验证入口，其中「任务永久删除弹窗双视口严格视觉」阶段使用同一份打包 JAR 单独执行该画板用例。

`local/release/build.sh <version>` 在打包前复用同一套工具检查，并使用预检所解析的 Maven 和 JDK。
