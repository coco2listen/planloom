# macOS 本地开发与验证

## 在 dev 启动开发页面

Planloom 现阶段直接通过源码运行，正式运行环境固定使用 `~/Planloom/planloom.db`、默认端口 `18080`，不再维护应用目录 `config.json`、正式发行打包与安装器。

在仓库根目录执行 `git switch dev` 和 `npm ci --engine-strict`。Web 使用 Vite 热更新，通过同源代理访问后端。开发调试时请确保测试或临时后端与正式业务数据库 `~/Planloom/planloom.db` 严格隔离，使用独立端口与隔离数据库路径；两处前台进程均可用 Ctrl+C 结束。

## 在开发环境验证

准备 JDK 25、Node 24、Maven 和 Chromium。Node 由 NVM 管理时，先在当前 shell 加载对应版本。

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

预检打印实际的 Node、npm、JDK 和 Maven 版本与路径，并检查视觉基线使用的 PingFang SC。Node 补丁版本以根 `package.json` 的 `engines` 为准。需要指定 JDK 时使用 `PLANLOOM_VERIFY_JAVA_HOME`。 [验证脚本](../../scripts/verify.sh)

仓库不运行 GitHub Actions，也没有远端检查。不要求每个变更都运行完整套件；按实际变更范围选择下列检查，大范围改造或合并前再运行完整验证。

| 变更范围 | 检查 |
| --- | --- |
| 后端 | `source scripts/toolchain.sh`、`planloom_prepare_toolchain`，再运行 `"$PLANLOOM_MAVEN" -f server/pom.xml test` |
| 后端静态检查（Spotless + p3c） | `source scripts/toolchain.sh`、`planloom_prepare_toolchain`，再运行 `"$PLANLOOM_MAVEN" -f server/pom.xml spotless:check pmd:check` |
| Web 单元测试 | `npm test -w web` |
| Web 浏览器用例 | `npm run test:e2e -w web -- <spec> --update-snapshots=none` |
| 本地 MCP | `npm run build -w local`，再运行 `npm exec -w local -- vitest run <test>` |
| 全部本地检查 | `npm run verify` |

## 测试规范

- 不将 TDD（Red-Green-Refactor）作为强制开发流程：允许先实现业务代码，再根据实际复杂度、变更范围与风险补充必要测试；在确有价值的场景中仍可主动采用 TDD。
- 优先验证真实业务行为及外部可观察结果，而非内部实现细节。
- 普通 CRUD、简单组件及框架原生能力不要求逐方法编写测试；不设强制覆盖率指标，不为提高覆盖率编写低价值测试。
- 不为方便测试引入不必要的接口、抽象层、依赖注入点或测试专用生产代码。
- 测试预期必须依据已确认的业务需求，不得仅根据现有实现反向生成断言，不得通过修改预期结果、放宽断言或删除有效测试掩盖业务缺陷。

## API 契约文档

`docs/contracts/openapi.yaml` 作为静态接口设计文档，独立于编译、构建、运行及测试，不再将自定义契约检查器或破坏性变更检查作为构建或合并前置门禁。需要检查文档格式时，可按需手动运行 Redocly 原生 lint。

## 个人数据保护

现阶段已取消正式发行包构建、应用安装器、`launchd` 托管与正式安装冒烟流程。所有本地开发与测试均须使用隔离目录，严禁清理、停止或覆盖个人正式实例及其数据库 `~/Planloom/planloom.db`。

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
