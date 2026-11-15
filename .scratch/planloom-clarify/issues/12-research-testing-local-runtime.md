# 12: 测试与本地运行检索

Type: research
Status: resolved
Blocked by: None

## Question

按一手资料检索：Playwright 截图比对（toHaveScreenshot）的阈值配置与跨机器稳定性；Spring Boot 测试连接真实数据库的方式（Testcontainers 或嵌入式库，取决于数据库选项）；macOS 上用 launchd 实现开机自启的方式；Spring Boot 同时托管前端静态资源的常见做法。

## Answer

详情见分支 `research/testing-local-runtime` 上的 `.scratch/planloom-clarify/research/testing-local-runtime.md`（提交 `b524eb5`）。推荐（待技术选型确认 ticket 决定）：

- 设计比对：只读加载 OpenPencil 导出的 PNG，测试中直接用 `pixelmatch@8.0.0` 比较，不用 `toHaveScreenshot` 指向设计目录（`-u` 会覆盖已确认的参考图）；容差用第一个页面实测标定后写入配置；溢出断言用 `scrollWidth - clientWidth`。
- Playwright 1.65.1 源码事实：只把 `threshold` 传给 pixelmatch，默认允许 0 个差异像素，尺寸不一致直接失败。
- 数据库测试：SQLite/H2 用 `@TempDir` 文件库 + `@DynamicPropertySource` 跑同一套 Flyway 迁移，不需要 Docker；注意 `@AutoConfigureTestDatabase` 默认会替换数据源，需 `Replace.NONE`。PostgreSQL 需 Testcontainers 2.0.5 与容器运行时。
- 本地运行：`~/Library/LaunchAgents` 下的 LaunchAgent，`ProgramArguments` 写 JDK 绝对路径；前端由 Spring Boot 单端口托管，SPA 回退为社区做法。
- 未验证：OpenPencil 与 Chromium 渲染的实际差异与合理容差；Testcontainers 配 OrbStack；`--font-policy=strict` 行为。
