# macOS 验证与发行

## 在开发环境验证

准备 JDK 25、Node 24、Maven、Python 3 和 Chromium。macOS 账户应有可用的 `launchd` GUI 会话。Node 由 NVM 管理时，先在当前 shell 加载对应版本。

```bash
swift .github/scripts/ci-visual-font.swift --download
bash scripts/verify.sh --preflight
npm ci --engine-strict
npm exec -w web -- playwright install chromium
npm run verify
```

预检打印实际的 Node、npm、JDK 和 Maven 版本与路径，并检查视觉基线使用的 PingFang SC。Node 补丁版本以根 `package.json` 的 `engines` 为准。需要指定 JDK 时使用 `PLANLOOM_VERIFY_JAVA_HOME`。`npm run verify` 运行后端、Web、MCP、Chromium 和工作区升级恢复验证。其中正式视觉用例使用该轮构建的 JAR。 [验证脚本](../../scripts/verify.sh)

API 契约独立验证。在 Python 3.12 虚拟环境安装 `docs/contracts/requirements.txt`，再执行 `npm --prefix docs/contracts ci` 与 `npm --prefix docs/contracts run verify`。 [契约工具](../contracts/package.json)

涉及真实 Codex 或本地评估场景的改动，按场景说明单独运行受影响的入口。验收记录包含候选提交、实际命令、退出结果与证据。 [评估场景](../../local/evals/scenarios/) · [ADR 0009](../adr/0009-skill-and-mcp-distribution.md)

直接提交到 `dev` 的改动可先在本地验证。若需要核验远端环境，在 GitHub Actions 的「仓库验证」手动运行 `dev`。该入口运行工程和 API 契约检查。面向 `main` 的发布 PR 自动运行完整发布门禁。

## 从 `dev` 发布到 `main`

日常开发集成到 `dev`。发布前在 `dev` 更新 `server/pom.xml` 的 `revision` 和发行说明，再从同仓 `dev` 向 `main` 创建 PR。GitHub 托管的 macOS 运行器验证 PR 的合并候选树。合并前确认该提交的「macOS 仓库与发布门禁」完成且通过，然后使用保留祖先关系的 merge commit。保护功能可用时，在 `main` 要求通过 PR 合并、要求该检查并禁止绕过。 [工作流](../../.github/workflows/verify.yml) · [发行说明](../../local/release/RELEASE-NOTES.md)

面向 `main` 的候选包从归档重新解压，在独立 macOS 用户内执行正式安装、自动建库、真实 `launchd` 启停以及浏览器新建任务。重启服务后验证新进程仍能读到该任务，并检查 SQLite 完整性。为避免接触已有数据，请在无 Planloom 安装的专用用户或 VM 运行安装冒烟。 [安装验证脚本](../../.github/scripts/verify-release.mjs)

从通过的 PR 运行下载 `planloom-release-<候选提交>`，将 `source.txt` 中的 `tree` 与 `git rev-parse '<main 合并提交>^{tree}'` 对照，并在归档所在目录执行 `shasum -a 256 -c SHA256SUMS`。两项一致后，在合并提交创建 `v<revision>` 的 GitHub Release，附上经过验证的 `Planloom-<revision>.tar.gz`、`SHA256SUMS` 和对应版本的发行说明。发布后把 `main` 合入 `dev`，使两条分支保留相同的发布历史。

本机可用 `./local/release/build.sh` 构建当前 POM 版本，也可显式传入本地打包版本。打包在 `dist/` 创建全新的发行目录，运行与验证使用的 JDK 和 Maven 版本由同一预检选择。 [打包入口](../../local/release/build.sh)

## 数据结构升级与版本回退

启动时比较数据库最新 Flyway 迁移版本与程序支持的最高迁移版本。数据库版本较高时判定为 `NEWER_THAN_APP`，即使旧程序依赖的字段还在。 [版本检查](../../server/src/main/java/com/planloom/setup/service/impl/WorkspaceDatabase.java)

如果规格要求旧程序直接打开升级后的数据库，先核对回退目标支持的迁移版本、迁移历史校验与依赖的表和字段，再用隔离副本验证旧程序可以启动并读回业务数据。采用备份回退时，使用升级前单独保留的兼容备份验证恢复。自动升级成功后会清理本次迁移的临时备份。 [ADR 0015](../adr/0015-planning-space-auto-provisioning.md#consequences)
