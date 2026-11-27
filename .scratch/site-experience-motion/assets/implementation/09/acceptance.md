# 工单 09 · 规则、决策与统计

环境为 macOS、JDK 25、仓库锁定 Chromium、打包 JAR、每例独立服务／SQLite／凭据、Asia/Shanghai 业务时钟。读回中断用 Chromium 调度 HTTP 请求，目标删除、规则冲突、审核及统计事实来自实际隔离服务。窄屏触点用 Playwright Chromium 模拟。仓库原画板和基线快照未修改。

| 验收 | 结果及证据 |
| --- | --- |
| RU01 规则筛选 | `rules-browser` 独立验证业务日翻页保留「显示已停用」。多项规则提议按键拒绝、确认和正文跨版本更新后也保留该选项。 |
| RU02 规则正文、适用范围、停用、恢复 | `rules-narrow-text-conflict.json` 在 390×844、减少动态下记录两次真实 409。两个正文值同时显示，选区 `[1,4]` 保留，显示 MCP 审计来源与时间；冲突后默认到「使用当前值」，采用当前值返回编辑触发器；选择保留本地用 v2 基准写入并实际读回 v3。原弹层内部溢出 1868 px，修后弹层及页面根均 0。原有 `rules-http`、`rules-browser`、`rule-history` 验证实际范围、Web 确认与 MCP 提议的权限和后果。 |
| RU03 规则审核 | `rules-narrow-review-result.json` 在 390×844、减少动态验证先拒绝后确认，规则与决策导航计数 `2 → 1 → 0`，保留拒绝理由和「知道了」焦点。确认前显示预览影响。HTTP 最终只有确认的全局规则生效；既有用例覆盖提议失效及重新校验。 |
| RU04 决策 | `decisions-narrow-read-recovery.json` 验证单独读失败后可重读，焦点回「决策」标题；实际删除原关联目标后，从旧链接收到 404 与「未找到目标」并可重读；浏览器后退回原决策分组，服务端读回保留已确认结论和依赖、清理已删目标引用。既有画板检查确认、跳过、待处理的分组与只读说明。 |
| ST01 筛选、周期、错误 | `stats-core` 验证日周月边界、锚点、维度、范围、未归属、零、无正式计划和非法参数。`stats-read-retry.json` 分别让统计和时区读失败，保留旧图并反馈原因；重读后焦点回所选的周／日。390 宽下实际选中 160 字符目标作为范围，修前根溢出 756 px，修后 0 并给辅助技术完整名称。 |
| ST02 归属、图表、窄屏及不完整周期 | `stats-analysis` 与 `stats-core` 验证日界与跨日、计划内外、进行中未计入、共享、停用标签、历史归属、将来与不完整周期、执行更正和作废。`stats-narrow-chart-input.json` 在 390 用 Tab 读 11/1、模拟一次触点读 11/2，记录可访问名称、状态和四个数值；390→375 容器宽 326→311 px，根溢出 0、活跃动画 0。无另建明细表，适用数据由现有图表和分类行呈现。 |
| B09 统计双段读回 | `stats-pending-period.json` 的真实读回以 11/19 日口径请求前一天 11/18。月图 30 桶、主图顶 318 px 高 302 px、分析区顶 636 px；第一次统计和业务日时区分别暂扣时均保留这组几何并标明仍展示旧月数据。时区齐备后日图 6 桶，分析区仍 636 px、焦点仍在「上一个周期」。基线错误请求 10/01，暂扣时区时主图卸下，分析区移到 318 px。 |
| SH02、GO07、EX05 关联 | 04 壳层五页 × 八宽度、目标待确认以及活动删除/统计读回均列入候选联合命令。360 统计追加实际宽度从 1440 缩窄的回归，通过暂扣绘图尺寸回调，可稳定复现与原 04 并行回归相同的首帧 1016 px 根溢出。修后在两图仍保持旧宽期间根溢出也是 0。 |

真实手指、VoiceOver、正式客户端及环境由工单 13 负责。工单 09 的改动仅在 Web 业务组件和浏览器测试，采用现有接口与产品控制，未新增或修改规则及统计 API 契约。规划结论的「已确认」语义与真实业务审批按原业务流程核验。

## 最终联合取证

- 09 实现 `a05c65a2`，含 10 集成 `35ec08fb`，集合提交 `6d7b58e9`。Web 构建和 TypeScript、后端 JDK 25 `mvn -q -f server/pom.xml -DskipTests clean package`、Web 单测 1/1 通过。打包 SHA-256 为 `e846b3cc49af9f4436a2deb3d2e216e83b10e5d95b5131500ebfb48a6fc6e9ec`。
- `delivery-test.log` 记录最终包 Chromium 46/46，包含同包 B09、04 五页 × 八宽度、360 的暂存旧尺寸、规则与决策及 EX05。`integrated-focus.log` 记录 10 完整布局下 8 个重点交叉用例，包含 04 五页 × 八宽度和尺寸暂扣。`strict-before.log`、`strict-delivery.log`、`formal-comparison.json` 记录三组严格图像前后结果。最终七张实测裁切 PNG 与 `26c63212` 的实际画面逐字节一致，统计主图差异 6,718／6,728 像素，分析区差异 3,733／757／6,622 像素，决策双宽差异各 6,779 像素，沿用 7,000 像素的正式阈值。
- `red/` 留存延迟或失败的统计读回、旧宽、长范围、规则 409、决策重读和图表语义的实际输出。`stats-390-touch.png` 是 390×844 的模拟触点画面。

```sh
export JAVA_HOME="$(/usr/libexec/java_home -v 25)"
export PATH="$JAVA_HOME/bin:$PATH"
npm run build -w web
mvn -q -f server/pom.xml -DskipTests clean package
export PLANLOOM_TEST_JAR="$PWD/server/target/planloom-0.0.1.jar"
node_modules/.bin/playwright test --config=web/playwright.config.ts --workers=4 --update-snapshots=none \
  'stats-core.spec.ts|stats-analysis.spec.ts|rules-browser.spec.ts|rules-http.spec.ts|rule-history.spec.ts|decisions.spec.ts|pending-change-browser.spec.ts|goal-pending-review.spec.ts|unplanned-deletion.spec.ts|shell-narrow-layout.spec.ts|rules-visual.spec.ts|request-protection.spec.ts'
PLANLOOM_ENFORCE_FORMAL_VISUAL=1 node_modules/.bin/playwright test --config=web/playwright.config.ts --workers=2 --update-snapshots=none \
  'stats-core.spec.ts|stats-analysis.spec.ts|decisions.spec.ts' --grep '统计页面按目标|统计趋势、构成|规则页按实际画板'
```
