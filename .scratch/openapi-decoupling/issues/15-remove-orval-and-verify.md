# 15: 移除 Orval，验证代码不再依赖契约

**What to build:** 前端删除 Orval 依赖、配置与生成目录，`dev` 与 `build` 不再先执行代码生成。随后做一次整体验证：临时移走契约文件，前后端全量构建与测试都通过，证明代码与契约完全解耦；验证后恢复契约文件。

**Blocked by:** 08, 13, 14

**Status:** resolved

- [x] web 依赖与脚本中不再出现 Orval
- [x] 契约文件移走状态下，后端 `mvn verify` 与前端构建、类型检查、Vitest、Playwright 全部通过，命令输出记录在本工单 `## Comments` 中
- [x] 契约文件已恢复

## Comments

2026-11-20 在工单工作树验收通过。

- 已移除 web 的 Orval 依赖、配置、生成脚本、生成目录忽略规则和 HTTP 过渡适配器。检查源码、测试及锁文件均无引用。TanStack Router 路由树继续生成。
- 移走 `docs/contracts/openapi.yaml` 后，改动前的构建在 Orval 阶段报 `ENOENT: no such file or directory`。改动后用 Node 24.22.3 运行 `npm ci --offline --no-audit --no-fund`（`added 423 packages`）、`npm run build -w web`（`✓ built in 144ms`）、`npm run typecheck -w web`（退出码 `0`）、`npm test -w web`（`Tests  1 passed (1)`），均通过。独立启动 `npm run dev -w web`，本机首页返回 HTTP `200` 后结束测试进程。
- 契约仍缺席时，用 JDK 25 运行 `mvn -B -o clean verify`，输出 `Tests run: 13, Failures: 0, Errors: 0, Skipped: 0` 和 `BUILD SUCCESS`。工单 11 启用阻断门禁前，Spotless 仍报告存量格式问题，p3c 报告 `424 PMD violations`。启用门禁后的整体验收在集成分支重跑。
- 打包 JAR 内无 `openapi.yaml`。用该 JAR 运行 `npm run test:e2e -w web -- --workers=4`，输出 `31 passed (51.9s)`，快照基线无改动。初始化中断用例输出与基线相同的 `VMDisconnectedException: connection is closed`，该用例通过。
- 验证结束后恢复契约文件，`git diff --exit-code HEAD -- docs/contracts/openapi.yaml` 退出码为 `0`。

2026-11-20 集成分支 `2ee3207` 在转为就绪前完成严格门禁复验。移走契约后，`npm ci --offline --no-audit --no-fund` 安装 423 个包，Web 构建、类型检查与 Vitest（1/1）通过。Java 25 的 `mvn -B -o clean verify` 输出 `BUILD SUCCESS`，13 个测试、Spotless 与 p3c 阻断检查通过。打包 JAR 不包含契约文件。以该 JAR 运行的 Playwright 31/31 通过，预期文件无改动。验证后恢复契约。

审查修复后在独立工作树再移走契约。Java 25 严格 `clean verify`、Web 构建、类型检查、Vitest（1/1）及打包版 Playwright（31/31）通过。JAR 不包含契约，验证后恢复了工作树中的契约。
