# macOS 本地开发与验证

## 在 dev 启动开发页面

Planloom 现阶段直接通过源码运行，正式运行环境固定使用 `~/Planloom/planloom.db`、默认端口 `18080`，不再维护应用目录 `config.json`、正式发行打包与安装器。

在仓库根目录执行 `git switch dev` 和 `npm ci --engine-strict`。Web 使用 Vite 热更新，通过同源代理访问后端。开发调试时请确保测试或临时后端与正式业务数据库 `~/Planloom/planloom.db` 严格隔离，使用独立端口与隔离数据库路径；两处前台进程均可用 Ctrl+C 结束。

## 在开发环境验证

准备 JDK 25、Node 24、Maven 和 Chromium。Node 由 NVM 管理时，先在当前 shell 加载对应版本。

首次准备：

```bash
bash scripts/verify.sh --preflight
npm ci --engine-strict
npm exec -w web -- playwright install chromium
```

完整验证：

```bash
npm run verify
```

预检打印实际的 Node、npm、JDK 和 Maven 版本与路径。Node 补丁版本以根 `package.json` 的 `engines` 为准。需要指定 JDK 时使用 `PLANLOOM_VERIFY_JAVA_HOME`。 [验证脚本](../../scripts/verify.sh)

仓库不运行 GitHub Actions，也没有远端检查。不要求每个变更都运行完整套件；按实际变更范围选择下列检查，大范围改造或合并前再运行完整验证。

| 变更范围 | 检查 |
| --- | --- |
| 后端测试与静态检查 | `npm run verify -- server` |
| Web 构建、类型检查和单元测试 | `npm run verify -- web` |
| Playwright 浏览器及 REST/MCP 联测 | `npm run verify -- e2e`，可追加 Playwright 参数，如 `npm run verify -- e2e core-loop.spec.ts` |
| 本地 MCP 构建和单元测试 | `npm run verify -- mcp` |
| 全部本地检查 | `npm run verify` |

浏览器用例使用临时用户目录和系统分配的环回端口。用例结束后关闭服务并清理数据库，每例保留独立服务日志。业务时钟的固定时刻与推进检查在 Java 测试中执行。浏览器用例从 HTTP 读取业务日，使用真实计时与确定时长的补录事实。

### Skill 评估

评估使用真实 Codex，每个用例启动一个独立的本地服务。先运行 `npm run verify -- e2e` 构建服务和 MCP，再在仓库根目录执行：

```bash
source scripts/toolchain.sh
planloom_prepare_toolchain
PLANLOOM_TEST_JAR="$PWD/server/target/planloom-0.1.0.jar" node local/evals/run.ts goal-planning
```

支持 `goal-planning`、`plan-tomorrow`、`routine-setup`，可追加用例编号。使用已登录的 Codex，可用 `PLANLOOM_EVAL_AUTH_FILE` 指定认证文件。脚本校验工具轨迹、评估指定日期的作息读取，并通过 REST 读回已保存的目标路线。回答按各用例的 `expected_output` 核对。轨迹位于 `local/evals/.runs/`。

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

启动时检查固定路径 `~/Planloom/planloom.db`，数据库损坏、版本较新或升级失败都会停止启动。验证升级时通过 JVM 的 `-Duser.home=<临时目录>` 隔离数据库。 [启动与升级实现](../../server/src/main/java/com/planloom/config/DatabaseStartup.java)

如果规格要求旧程序直接打开升级后的数据库，先核对回退目标支持的迁移版本、迁移历史校验与依赖的表和字段，再用隔离副本验证旧程序可以启动并读回业务数据。验证备份回退时，在隔离目录使用与旧版兼容的 `planloom.db.pre-upgrade`。应用在升级现有库前生成这份一致性备份，升级成功或失败后均保留。
