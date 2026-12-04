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

准备 JDK 25、Node 24、Maven、Python 3.12 和 Chromium。macOS 账户应有可用的 `launchd` GUI 会话。Node 由 NVM 管理时，先在当前 shell 加载对应版本。

首次准备：

```bash
swift scripts/verify-visual-font.swift --download
bash scripts/verify.sh --preflight
npm ci --engine-strict
npm exec -w web -- playwright install chromium
```

完整验证：

```bash
npm run verify
```

预检打印实际的 Node、npm、JDK 和 Maven 版本与路径，并检查视觉基线使用的 PingFang SC。Node 补丁版本以根 `package.json` 的 `engines` 为准。需要指定 JDK 时使用 `PLANLOOM_VERIFY_JAVA_HOME`。`npm run verify` 运行后端、Web、MCP、Chromium 和工作区升级恢复验证。其中正式视觉用例使用该轮构建的 JAR。 [验证脚本](../../scripts/verify.sh)

在 #55 规划机制改造中，产品 Skill 按规格直接交付。默认验证覆盖 MCP 协议、安装与业务入口。记录候选提交、实际命令、退出结果和证据。写入结果待核实的调用方和业务证据见 [写入结果的业务读回](write-recovery.md)。 [规格 #55](https://github.com/coco2listen/planloom/issues/55)

仓库不运行 GitHub Actions，也没有远端检查。每个 PR 不要求运行完整套件；按实际变更范围选择下列检查，发布前再运行完整验证。

| 变更范围 | 检查 |
| --- | --- |
| 后端 | `source scripts/toolchain.sh`、`planloom_prepare_toolchain`，再运行 `"$PLANLOOM_MAVEN" -f server/pom.xml test` |
| Web 单元测试 | `npm test -w web` |
| Web 浏览器用例 | `npm run test:e2e -w web -- <spec> --update-snapshots=none` |
| 本地 MCP、CLI 与安装器 | `npm run build -w local`，再运行 `npm exec -w local -- vitest run <test>` |
| 全部本地检查 | `npm run verify` |

## 独立验证 API 契约

API 契约与构建、运行时保持独立。安装 Python 3.12 后执行：

```bash
npm run verify:contracts
```

脚本安装 `docs/contracts` 的 Node 和 Python 依赖，运行 lint、负例、结构、变更和属性检查。Python 依赖安装在临时虚拟环境，结束后删除；默认使用官方 PyPI，可通过 `PIP_INDEX_URL` 指定镜像。检查脚本和依赖版本见 [契约工具](../contracts/package.json)。需要核对与已发布版本的兼容性时，安装 `oasdiff 1.38.0` 后运行 `bash docs/contracts/check-breaking.sh v<版本>`，差异写入发行说明。

## 从 `dev` 发布到 `main`

日常开发集成到 `dev`。发布前在 `dev` 更新 `server/pom.xml` 的 `revision` 和发行说明，按实际变更范围完成本地检查；发布提交合并前运行 `npm run verify` 和 `npm run verify:contracts`。合并到 `main` 时使用保留祖先关系的 merge commit。

## 构建并校验发行制品

在 `main` 的发布提交上运行：

```bash
./local/release/release.sh <revision>
```

脚本调用 `local/release/build.sh`，在 `dist/Planloom-<revision>/` 生成发行目录，并在 `dist/release/Planloom-<revision>/` 写入：

- `Planloom-<revision>.tar.gz`
- `SHA256SUMS`
- `source.txt`，记录 `version`、`commit`、`tree` 和 `dirty`

脚本已执行一次 `shasum -a 256 -c SHA256SUMS`。发布前独立核对：

```bash
cat dist/release/Planloom-<revision>/source.txt
git rev-parse 'HEAD^{tree}'
(cd dist/release/Planloom-<revision> && shasum -a 256 -c SHA256SUMS)
```

`source.txt` 的 `tree` 应与发布提交的 tree 一致，`dirty` 应为 `false`。`dirty=true` 表示工作树有未提交的跟踪文件改动，不能作为正式发行。 [发行脚本](../../local/release/release.sh) · [打包入口](../../local/release/build.sh)

## 正式安装冒烟

正式安装测试把发行包安装到当前用户，验证自动建库、真实 `launchd` 启停、MCP、浏览器新建任务、重启后读回和 SQLite 完整性。它必须在没有 Planloom 数据和配置的干净 macOS 账户或 VM 中运行；脚本会拒绝已有 Planloom 目录、配置或 launchd 作业的账户。不要使用个人账户 `silas`，也不要停止或清理个人实例。

```bash
npm ci --engine-strict
npm exec -w web -- playwright install chromium
extracted=$(mktemp -d)
tar -xzf dist/release/Planloom-<revision>.tar.gz -C "$extracted"
PLANLOOM_RELEASE_PORT=18089 node scripts/verify-release.mjs "$extracted/Planloom-<revision>"
```

`PLANLOOM_RELEASE_PORT` 默认 18080；正式冒烟使用 18089，避免与个人实例的 18080 冲突。安装器和验证脚本读取同一变量。也可以在干净账户中运行 `./local/release/release.sh <revision> --install-smoke`，打包后直接使用 18089 执行冒烟。脚本结束后只停止服务，不删除安装产物；重复使用同一专用账户前，先确认其中没有需要保留的数据，再清理该账户的 Planloom 安装、规划空间、日志、命令行入口和 launchd plist，不要在其他账户执行清理。 [安装验证脚本](../../scripts/verify-release.mjs)

## 发布

在发布提交创建 `v<revision>` 的 GitHub Release，附上经过校验的 `Planloom-<revision>.tar.gz`、`SHA256SUMS` 和对应版本的发行说明。发布后把 `main` 合入 `dev`，使两条分支保留相同的发布历史。 [发行说明](../../local/release/RELEASE-NOTES.md)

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
