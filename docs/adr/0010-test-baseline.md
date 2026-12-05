# 测试基线：真实 SQLite、仅 Chromium、验证外部行为

测试要验证业务约束、事务一致性、状态转换与用户可见行为，不为覆盖率写没有业务价值的测试。决定见 [技术选型确认](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/13-tech-selection.md) Q13、Q28、Q30、Q31 与 [测试与本地运行检索](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/12-research-testing-local-runtime.md)。

- **后端**：JUnit（Boot BOM），`@TempDir` 下真实 SQLite 文件库加同一套 Flyway 迁移，不需要 Docker；使用真实 Spring 容器中的 MockMvc 发起请求，以 Expect Test 比对可观察的 HTTP 状态码、响应头和响应体。
- **前端单元与组件**：Vitest + Testing Library + MSW（优先 `3.0.6`），测试文件放在被测源码旁（`*.test.ts(x)`，收集范围限定为 `src/**/*.test.{ts,tsx}`）。
- **浏览器**：`@playwright/test` 精确锁版本，仅 Chromium，放在 `web/tests/`。浏览器回归验证核心业务交互、页面直达和横向溢出。E2E 按用例启动包含 Web 资源的本地服务 JAR。
- **MCP**：Vitest 核对协议与输入契约，Playwright 使用真实 stdio 客户端联验 MCP、REST 与浏览器。三项 Skill 使用真实 Codex 独立评估。 [T27](https://github.com/coco2listen/planloom/issues/115)

## Consequences

- 不写 Fake Model TDD，不用虚假数据库、虚假 Repository 替代真实验证。
- 不做 Safari、WebKit 测试，也不宣称兼容；浏览器基线只有 macOS Chrome 与 Playwright Chromium。
- E2E 与 Skill 评估使用临时用户目录、SQLite 和系统分配的环回端口。启动后先核对服务身份、进程 ID 与健康状态，再发出业务请求。
- 测试 seam 在 `/to-spec` 确认，持久层的必测项（并发写、外部竞争、回滚及下一笔业务操作）见 [ADR 0005](0005-backend-runtime-and-persistence.md)。

## Considered Options

- Testcontainers 或 Docker 化数据库：SQLite 是单文件库，临时文件库与生产同一驱动、同一迁移，Docker 只增加成本。
- Safari/WebKit 兼容性测试：应用仅给本机自己用、浏览器基线明确为 Chromium，用户已取消。
