# 测试基线：真实 SQLite、仅 Chromium、契约验证

测试要验证业务约束、事务一致性、状态转换、幂等与用户可见行为，不为覆盖率写没有业务价值的测试。决定见 [技术选型确认](../../.scratch/planloom-clarify/issues/13-tech-selection.md) Q13、Q28、Q30、Q31 与 [测试与本地运行检索](../../.scratch/planloom-clarify/issues/12-research-testing-local-runtime.md)。

- **后端**：JUnit（Boot BOM），`@TempDir` 下真实 SQLite 文件库加同一套 Flyway 迁移，不需要 Docker；MockMvc 经 `openapi-request-validator-mockmvc` 校验响应符合契约。
- **前端单元与组件**：Vitest + Testing Library + MSW，测试文件放在被测源码旁（`*.test.ts(x)`，收集范围限定为 `src/**/*.test.{ts,tsx}`）。
- **浏览器**：`@playwright/test` 精确锁版本，仅 Chromium，放在 `web/tests/`；只读加载 OpenPencil 导出的 PNG，用 `pixelmatch` 比对页面截图，容差经实测标定；同一测试断言 `scrollWidth - clientWidth === 0`；E2E 启动打包后的 jar，规划空间用临时目录。
- **MCP**：Vitest + MCP Inspector `--cli` 冒烟；Skill 与 MCP 的真实评估见 [ADR 0009](0009-skill-and-mcp-distribution.md)。

## Consequences

- 不写 Fake Model TDD，不用虚假数据库、虚假 Repository 替代真实验证。
- 不做 Safari、WebKit 测试，也不宣称兼容；浏览器基线只有 macOS Chrome 与 Playwright Chromium。
- 像素比对要求设计 PNG 与 Web 截图使用同一字体族（PingFang SC）与已验证字重，见 [ADR 0003](0003-ui-component-layer-and-token-chain.md)。
- 所有测试使用独立的 `PLANLOOM_HOME`、规划空间、SQLite、端口与令牌，启动前验证配置路径与服务身份，防止误连真实实例。
- MSW 优先 `3.0.6`；orval 对 MSW 3 的兼容性为 **Unconfirmed**，须先生成 mock 并通过类型检查与实际调用验证，失败则回退 `2.15.0`，不自行开发兼容层。
- 测试 seam 在 `/to-spec` 确认，持久层的必测项（并发写、`SQLITE_BUSY` 驱逐、读池只读）见 [ADR 0005](0005-backend-runtime-and-persistence.md)。

## Considered Options

- Testcontainers 或 Docker 化数据库：SQLite 是单文件库，临时文件库与生产同一驱动、同一迁移，Docker 只增加成本。
- Safari/WebKit 兼容性测试：应用仅给本机自己用、浏览器基线明确为 Chromium，用户已取消。
- 截图服务或第三方视觉回归平台：`pixelmatch` 直接比对设计 PNG 已满足需求。
