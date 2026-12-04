# 测试基线：真实 SQLite、仅 Chromium、验证外部行为

测试要验证业务约束、事务一致性、状态转换、写入结果核实与用户可见行为，不为覆盖率写没有业务价值的测试。决定见 [技术选型确认](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/13-tech-selection.md) Q13、Q28、Q30、Q31 与 [测试与本地运行检索](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/12-research-testing-local-runtime.md)。

- **后端**：JUnit（Boot BOM），`@TempDir` 下真实 SQLite 文件库加同一套 Flyway 迁移，不需要 Docker；使用真实 Spring 容器中的 MockMvc 发起请求，以 Expect Test 比对可观察的 HTTP 状态码、响应头和响应体。
- **前端单元与组件**：Vitest + Testing Library + MSW（优先 `3.0.6`），测试文件放在被测源码旁（`*.test.ts(x)`，收集范围限定为 `src/**/*.test.{ts,tsx}`）。
- **浏览器**：`@playwright/test` 精确锁版本，仅 Chromium，放在 `web/tests/`。视觉回归用 `pixelmatch` 对照仓库中的 PNG 基线，容差经实测标定。同一测试将 `scrollWidth - clientWidth` 记录为预期值为 `0` 的快照。E2E 启动打包后的 JAR，规划空间用临时目录。
- **MCP**：Vitest + MCP Inspector `--cli` 冒烟；在 #55 中核对安装文件、运行时配置及真实 stdio 的 MCP 协议与业务行为。三项 Skill 按规格直接交付。早期 Skill 评估流程见 [ADR 0009](0009-skill-and-mcp-distribution.md)，保留为历史。

## Consequences

- 不写 Fake Model TDD，不用虚假数据库、虚假 Repository 替代真实验证。
- 不做 Safari、WebKit 测试，也不宣称兼容；浏览器基线只有 macOS Chrome 与 Playwright Chromium。
- 像素比对要求基线 PNG 与 Web 截图使用同一字体族（PingFang SC）与已验证字重，见 [ADR 0003](0003-ui-component-layer-and-token-chain.md)。
- 所有测试使用独立的 `PLANLOOM_HOME`、规划空间、SQLite、端口与令牌，启动前验证配置路径与服务身份，防止误连真实实例。
- 测试 seam 在 `/to-spec` 确认，持久层的必测项（并发写、外部竞争、回滚及下一笔业务操作）见 [ADR 0005](0005-backend-runtime-and-persistence.md)。

## Considered Options

- Testcontainers 或 Docker 化数据库：SQLite 是单文件库，临时文件库与生产同一驱动、同一迁移，Docker 只增加成本。
- Safari/WebKit 兼容性测试：应用仅给本机自己用、浏览器基线明确为 Chromium，用户已取消。
- 截图服务或第三方视觉回归平台：`pixelmatch` 直接比对设计 PNG 已满足需求。
