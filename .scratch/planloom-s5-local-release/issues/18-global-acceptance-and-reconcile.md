# 18: 全局验收与对账

Status: claimed
Blocked by: 01, 02, 03, 04, 05, 06, 07, 08, 09, 10, 11, 12, 13, 14, 15, 16, 17

## What to build

从实际安装、真实服务和前四片的业务入口完成整个产品的联合验收，并对每一项验收清单给出结果和证据。

## 验收条件

- [x] 用 `planloom stop` 停止服务后，直接从实际文件打开快照，核验没有外部请求、窗口日期的等宽锚点和隐私提示。
- [x] 复跑主题令牌逐字节一致性和各片的浏览器视觉门禁（包括 S4 遗留的严格视觉门禁 Failed 项），保留环境、差异图和结果。
- [x] 全量回归：后端 `mvn verify`（含 Spotless、p3c-pmd、`-Xlint:all`），前端类型检查、Vitest 和 Playwright，以及 `local/` 的构建和测试。
- [x] 契约独立性：临时移走 `docs/contracts/openapi.yaml`，运行上述全量构建和测试，通过后恢复文件。这是一次性验收，不设常驻测试。
- [x] 新建 `verification.md`，按[实现阶段验收清单](../../planloom-clarify/assets/implementation-acceptance.md)逐项登记 S5 项和跨片联验项的主入口、Verified / Failed / Unverified 结果与证据，探针和用户入口的实测证据分开保留。发现的契约缺陷登记为 `needs-triage`。
- [x] 审阅全部期望快照的变化、最终集成 diff，以及代码结构文档和相关索引的同步情况。

## 验收追踪

- 用户故事 1–27 的整体联验。
- [S5 spec](../spec.md)「测试决定」 · [切片决策](../../planloom-clarify/issues/22-afk-rules-and-slices.md)。

## Comments

- 2026-11-21 · 自主决定：先独立复跑固定 S4 基点，为最终集成验收识别已有差异。保持 DPR 1、现有阈值和正式画板。严格视觉基线仍为 115 通过、21 失败，基点为 `0ed9fbdf`。证据在 `/tmp/planloom-s5/evidence/s4-visual/`。
- Verified · OpenPencil `0.16.0` 从正式 `planloom.fig` 重新导出 Tailwind 主题令牌，与 `theme.css` 直接 `cmp` 一致。该输入与输出未写入仓库。
- Verified · 复用 10 正式安装版的真实停服及打开实际文件证据。文件请求数、七日和八日等宽锚点、隐私提示见 [10 的验收](10-start-stop-snapshot-triggers.md#comments) 与 [离线期望](../../../web/tests/expected/snapshot-stopped-offline.json)。
- 2026-11-21 · 按既定里程碑顺序、七日执行历史和永久删除隐私规则核对正式画板。子任务旧新增记录、四日历史样例和旧目标排序的差异已记录到 [验收报告](../verification.md#正式画板与已定规则的差异)。保持既有严格阈值和正式设计源，继续其它功能与契约独立性验收。
- Failed · `4db97876` 严格全量 150 通过、24 失败。逐用例对账重现 S4 的全部 21 项，新增两个执行删除残留视口及目标与任务同数据正式画板对照。各失败均为视觉期望差异。见 `/tmp/planloom-s5/evidence/release-strict/playwright.log` 及旁边的 `playwright/` 差异图和 trace。
- Verified · 在独立工作树临时移走 OpenAPI 后，全部构建和 Java 41 条测试通过，常规 Chromium 173 条通过、一条严格专用用例跳过。恢复契约文件后的 diff 为空。见 `/tmp/planloom-s5/evidence/release-without/status.log`，被测提交 `4db97876`。
- Verified · 保留 OpenAPI 的 `4db97876` 复跑通过构建、Maven 41 条、类型检查、Vitest 1 条、本地常规 17 条及正式 launchd 用例。常规 Chromium 173 条通过、一条严格专用用例跳过。浏览器日志 `/tmp/planloom-s5/evidence/release-ordinary/playwright.log`。合并门禁因严格视觉及 04 的 Finder 取证仍未满足，本票保持开放。
- Verified · 审阅正式设计导出、HTTP 期望、浏览器布局及离线快照的改动。确认受影响的既有期望只记录已核实的行为变化。实现覆盖按实际 OpenPencil 节点登记于 [API 对账](../../planloom-clarify/assets/api-coverage/)。`git diff --check` 通过，固定 S4 基点与集成分支的 `planloom.fig` 对象摘要一致。
