# macOS 验证与发行

## 在 dev 启动开发页面

在仓库根目录执行 `git switch dev` 和 `npm ci --engine-strict`。Web 使用 Vite 热更新，通过同源代理访问后端。先启动使用独立规划空间的开发后端；下面的例子把所有业务数据写入新建的临时目录。需要保留数据时，保存终端打印的目录。

```bash
./local/release/build.sh 0.1.0-dev
dev_space=$(mktemp -d)
mkdir -p "$dev_space/app" "$dev_space/profile"
node -e 'const fs = require("node:fs"); const root = process.argv[1]; fs.writeFileSync(root + "/app/config.json", JSON.stringify({port: 18081, workspace: root + "/workspace"}))' "$dev_space"
echo "$dev_space"
PLANLOOM_HOME="$dev_space/app" "$(/usr/libexec/java_home -v 25)/bin/java" \
  --enable-native-access=ALL-UNNAMED "-Duser.home=$dev_space/profile" -jar dist/Planloom-0.1.0-dev/server.jar
```

在另一个终端的仓库根目录运行 `PLANLOOM_DEV_API=http://127.0.0.1:18081 npm run dev -w web`，打开 Vite 输出的地址。浏览器中的写入会发往上述隔离后端。两处前台进程均可用 Ctrl+C 结束。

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

在 #55 规划机制改造中，产品 Skill 按规格直接交付。默认验证覆盖 MCP 协议、安装与业务入口。记录候选提交、实际命令、退出结果和证据。 [规格 #55](https://github.com/coco2listen/planloom/issues/55)

写入结果待核实的调用方和业务证据见 [写入结果的业务读回](write-recovery.md)。

直接提交到 `dev` 的改动可先在本地验证。若需要核验远端环境，在 GitHub Actions 的「仓库验证」手动运行 `dev`。托管任务执行 `npm run verify -- --hosted` 和 API 契约检查。托管模式运行后端、Web/MCP 单元测试、打包路由、HTTP、请求保护、核心业务流程和真实启动恢复。在参考字体环境中，第二项检查用默认模式运行整个 Chromium 套件，包括可访问性、布局快照和正式任务删除严格视觉。两项检查均是发布条件。

## 从 `dev` 发布到 `main`

日常开发集成到 `dev`。发布前在 `dev` 更新 `server/pom.xml` 的 `revision` 和发行说明，再从同仓 `dev` 向 `main` 创建 PR。合并前确认同一合并候选的「macOS 托管工程与安装验证」和「macOS 完整视觉与仓库验证」均明确成功，再使用保留祖先关系的 merge commit。私有仓库计划支持分支保护时，在 `main` 启用 PR 合并、要求两项检查并禁止绕过。分支保护不可用时，由合并者核对两项结果。 [工作流](../../.github/workflows/verify.yml) · [发行说明](../../local/release/RELEASE-NOTES.md)

面向 `main` 的候选包从归档重新解压，在独立 macOS 用户内执行正式安装、自动建库、真实 `launchd` 启停以及浏览器新建任务。重启服务后验证新进程仍能读到该任务，并检查 SQLite 完整性。为避免接触已有数据，请在无 Planloom 安装的专用用户或 VM 运行安装冒烟。 [安装验证脚本](../../.github/scripts/verify-release.mjs)

### 准备一次性视觉运行器

1. 在有 GUI 会话的受信 macOS 用户或 VM 准备 JDK 25、Node 24、Maven、Python 3、Swift 和下载版 PingFang SC。先运行 `bash scripts/verify.sh --preflight`。从 GitHub 的官方发布下载对应架构的运行器并校验摘要，在仓库外的临时目录解包。 [GitHub Actions runner 发布](https://github.com/actions/runner/releases)
2. 确认已审阅同仓 `dev` PR 和确切的合并候选 SHA，且「macOS 完整视觉与仓库验证」已排队。查看该作业的 `planloom-candidate-<SHA>` 标签。只有要执行该候选时，才获取该仓库的一次性注册令牌并注册两个标签。将 `<SHA>` 替换为合并候选 SHA。

   ```bash
   ./config.sh --url https://github.com/coco2listen/planloom \
     --ephemeral --no-default-labels \
     --labels "planloom-visual-macos,planloom-candidate-<SHA>"
   ./run.sh
   ```

3. 前台运行器处理一次任务后退出并解除注册。完整验证使用隔离的工作区、数据库和 `launchd` 作业标签。该运行器专用于已核实候选，注册窗口内保持候选不变，禁止接收 fork 和未经审阅的分支。正式安装由托管运行器完成。

### 发布制品

从通过的 PR 运行下载 `planloom-release-<候选提交>`，将 `source.txt` 中的 `tree` 与 `git rev-parse '<main 合并提交>^{tree}'` 对照，并在归档所在目录执行 `shasum -a 256 -c SHA256SUMS`。两项一致后，在合并提交创建 `v<revision>` 的 GitHub Release，附上经过验证的 `Planloom-<revision>.tar.gz`、`SHA256SUMS` 和对应版本的发行说明。发布后把 `main` 合入 `dev`，使两条分支保留相同的发布历史。

本机可用 `./local/release/build.sh` 构建当前 POM 版本，也可显式传入本地打包版本。打包在 `dist/` 创建全新的发行目录，运行与验证使用的 JDK 和 Maven 版本由同一预检选择。 [打包入口](../../local/release/build.sh)

## 数据结构升级与版本回退

启动时比较数据库最新 Flyway 迁移版本与程序支持的最高迁移版本。数据库版本较高时判定为 `NEWER_THAN_APP`，即使旧程序依赖的字段还在。 [版本检查](../../server/src/main/java/com/planloom/setup/service/impl/WorkspaceDatabase.java)

如果规格要求旧程序直接打开升级后的数据库，先核对回退目标支持的迁移版本、迁移历史校验与依赖的表和字段，再用隔离副本验证旧程序可以启动并读回业务数据。采用备份回退时，使用升级前单独保留的兼容备份验证恢复。自动升级成功后会清理本次迁移的临时备份。 [ADR 0015](../adr/0015-planning-space-auto-provisioning.md#consequences)

### 验证备注迁移

发布验证用包含 V1–V25 迁移的旧包启动隔离工作区，写入存量任务和执行备注，再用本轮候选包启动，读回旧数据并写入新备注。该测试先核对旧包的备注接口返回 404。缺少旧包路径时显式跳过升级测试。

```bash
PLANLOOM_TEST_PRE_NOTES_JAR=/absolute/path/to/planloom-v25.jar \
PLANLOOM_TEST_JAR=/absolute/path/to/planloom-candidate.jar \
  npm run test:e2e -w web -- planning-notes.spec.ts -g 备注迁移 --workers=1 --update-snapshots=none
```

### 重建 #56 的旧库基线

用包含 V1–V19 的打包 JAR 和 JDK 25 重建 V19 SQLite 母本。脚本复用启动恢复测试的 Flyway 工具和旧正式计划夹具，补齐测试任务的当前归属和历史归属。母本含正式计划两版、已完成的执行与复习记录，以及未发布草稿。用于验证升级保留的数据来自合成夹具。

```bash
(
  set -e
  legacy_test_root=$(mktemp -d)
  legacy_java="$(/usr/libexec/java_home -v 25)/bin/java"
  legacy_jar="$PWD/server/target/planloom-0.1.0.jar"
  baseline="$legacy_test_root/baseline-v19.db"
  python3 server/src/test/runtime/prepare_legacy_baseline.py "$legacy_java" "$legacy_jar" "$baseline"
  echo "$baseline"
  python3 server/src/test/runtime/prepare_legacy_baseline.py --serve-copy "$legacy_java" "$legacy_jar" "$baseline"
)
```

启动器在临时规划空间复制母本，选择空闲端口并核对健康接口返回的进程 ID。打开终端打印的日视图链接，查看该日版本列表及同一实例的 `/tasks/10`。按回车关闭服务后，可用保留的母本路径再次执行 `--serve-copy`。 [基线 #56](https://github.com/coco2listen/planloom/issues/56) · [迁移夹具](../../server/src/test/resources/legacy-formal-plan-v19.sql)
