# 打包 Chromium 基线与证据

盘点日期为 2026-11-26。源基线为 `main@94a5f253f599697163be4d1829959e9121fe52f1`。验收范围对应[全站覆盖表](../../coverage.md)。

## 运行环境

| 项目 | 实测值 |
| --- | --- |
| 系统与工具 | macOS 27.2.1 arm64，Node 24.22.3，npm 11.19.1，Microsoft OpenJDK 25.0.4.1，Maven 3.10.0 |
| 浏览器 | Playwright 1.65.1，Chromium 159.0.8154.6，revision 1255，headless，`zh-CN`、`Asia/Shanghai`、DPR 1 |
| JAR | Web `vite build`、`tsc --noEmit` 后用 Maven 打包 `server/target/planloom-0.0.1.jar`。本次 JAR SHA-256 为 `a6baa4bdc2e4b143a56a01af9e5b29e033472db942a9751463d2b6d2dcf57db7` |
| 实际加载资源 | `assets/index-DpcIumEm.js`、`assets/index-KlhWwlgH.css`；CSS SHA-256 为 `05b33dd7c051df3d007c373357c35b4de3644f7c69ae6607290f76e63fdeb1a1` |
| 隔离 | 每个浏览器用例使用仓库 `isolated-server.ts`，临时 `HOME`、`PLANLOOM_HOME`、SQLite、Codex/Claude 配置、环回动态端口与独立令牌；检查 `/api/health` 的产品、PID 和就绪状态。固定服务器时钟起点 `2026-11-19T04:00:00Z`；既有用例可按场景调整 |
| 视口 | 1440×900、1366×768、1366×900、735×900、390×900、390×844、390×768、390×740、375×800、360×800；桌面 Chromium 上重设视口 |
| 媒体偏好 | B01 仿真系统浅色、深色；B02 以浅色分别仿真 `no-preference` 与 `reduce`。产品唯一完整主题是浅色，深色仿真用于识别组件局部差别 |

浏览器按 [ADR 0010](../../../../docs/adr/0010-test-baseline.md)、[仓库 Playwright 配置](../../../../web/playwright.config.ts)和[夹具](../../../../web/tests/isolated-server.ts)执行。B01 的溢出快照记录实际 `scrollWidth - clientWidth`，含现存非零值。发布时的零溢出门禁仍按 ADR 0010。截图是盘点视口的视觉证据，正式图像比对由仓库既有用例执行。

## 本步实测

| 证据 | 方法与结果 | 已知缺口 |
| --- | --- | --- |
| [B01 · 入口、视口、错误与主题](entry-layout-theme.json) | 实际点主导航和设置，详情及特殊路由用直达。1440×900 和 1366×768 全部抽样入口溢出为 0。390×844 的日计划、草稿、复盘、规则与决策、统计为 152 px，375×800 为 167 px，360×800 为 182 px；抽样欢迎、目标、任务、作息、设置为 0。两种系统主题下壳层画布与正文颜色相同，目标关联任务 ReUI「待办」徽标的文字、背景、边框随系统深色变化。抽样普通 Dialog 与删除 AlertDialog 均为 `animation-name: none`。 | 静态布局用了有限数据，草稿为未有待审草稿，目标详情为简单目标。长文本、长路线、真实移动设备、浮层全组合及减动态全站扫测仍待验。 |
| [B02 · 取消手势、背景重读、焦点与提示](interrupt-refresh-focus.json) | 鼠标进入拖动后发送 DOM `pointercancel`。两种动态偏好下矩阵清掉两格预览并可重开，滚轮都保留 `09:30` 并回中，键盘可转到 `09:31`，Enter 后关内层并回时间输入；减动态移除邻档 3D 旋转。使用 `visibilitychange` 路径触发活跃目标详情 GET 200，保留名称、说明与说明字段焦点；放弃后回编辑按钮。删除隔离任务时，提示先留在详情，自动返回保留搜索词，稳定后焦点落在 `BODY`。四秒为源码定时值。 | 独立的真实丢捕获、触屏、系统窗口切换、到期中按键、主动返回及屏幕阅读器还需验证。 |
| [B03 · 输入保护边界](draft-preservation.json) | 实际停止再启动隔离 JAR。断线时矩阵留屏、格子禁用、浮层关闭；重新读回后仍有 1 处已应用草稿，但格子尚未应用的 `09:20` 复位为 `09:00`。使用合法的第二个请求保存同一计划外活动备注，日计划后台读回后，本地未提交备注被替换、焦点移走、保存按钮消失。 | 这两个样本分别属于作息单格与日计划计划外活动。复盘入口、数据库降级和重复断线仍要跟进。 |

390×844 实景：[日计划](日计划-390.png) · [规则与决策](规则与决策-390.png) · [统计](统计-390.png) · [作息](作息-390.png)。

B01 还记录了根 URL 首次打开到 `/welcome`、已完成引导到 `/day/2026-11-19`、旧 `/setup` 和设置旧别名到 `/settings?category=data`。完全未知地址得到 JAR HTTP 404 Problem JSON；匹配 JAR 转发的未知日计划子路径得到 HTTP 200 和 SPA 的 `Not Found`。坏日期进入业务读取失败，统计保留无效的未知参数 `date=nonsense` 但读默认周期；目标详情和任务详情各自给出找不到的反馈。详见 B01 的 `routeSamples`。

## 已运行的回归

- B01–B03 检视采集快照后，以 `--update-snapshots=none` 重跑，3 项通过。
- 仓库现有 Playwright 套件分三组运行。默认门禁为 163 通过、0 失败、1 跳过。另开 `PLANLOOM_ENFORCE_FORMAL_VISUAL=1` 重跑唯一跳过项，任务永久删除画板用例失败。1440、1366 两个视口的弹窗均为 520×268 px，快照预期 520×284 px，图像差异超出容差。产品代码和仓库原快照未修改。逐套件计数和差异见[默认运行记录](regression-results.json)、[严格视觉差异](strict-visual-result.json)与[既有用例](../../../../web/tests/permanent-goal-task.spec.ts#L298-L337)。
- 日计划常规核心旅程通过，包括正式发布、十分钟计时读回与版本历史关闭后的焦点。目标归档四个用例通过，包括直接操作、撤销、丢失撤销响应、版本竞争与旧版本撤销限制。作息既有矩阵拖选、滚轮、标签并发和保存读回样本通过。
- 本次也通过 [workspace_startup.py](../../../../server/src/test/runtime/workspace_startup.py)。该用例以生产 profile 加载临时 launchd 作业和临时规划空间，打包 JAR 的建库、升级中断及接续、搬迁、受管和非受管重启均与[既有快照](../../../../server/src/test/runtime/workspace-startup.expected.json)一致。首个健康响应单次观测 2.43–2.96 秒。
- 本地包 TypeScript 构建通过，Vitest 12 文件、42 用例通过。执行范围包括 CLI/隔离 launchd、安装器、MCP 回执和 Goal Planning 辅助模块。真实外部 AI 会话、MCP Inspector、Finder 双击时的实际 PATH、正式 launchd→Web 安装→真实 Codex、真实 Claude 项目加载本次仍未核实。ADR 0009 中的既有真实 Codex 记录可以继续作为历史证据。[ADR 0009](../../../../docs/adr/0009-skill-and-mcp-distribution.md)

## 复现

在同一基线的仓库根目录使用现有锁文件安装依赖、准备 JDK 25 和仓库 Playwright 版本的 Chromium。以下命令使用新的隔离默认目录，测试夹具为各进程进一步创建工作目录。Maven 可通过 `jenv which mvn` 选定实际执行文件。

```sh
export JAVA_HOME="$(/usr/libexec/java_home -v 25)"
export PATH="$JAVA_HOME/bin:$PATH"
npm run build -w web
mvn -f server/pom.xml -DskipTests package
export PLANLOOM_TEST_JAR="$PWD/server/target/planloom-0.0.1.jar"
PLANLOOM_AUDIT_RUN="$(mktemp -d "${TMPDIR:-/tmp}/planloom-audit.XXXXXXXX")"
export PLANLOOM_HOME="$PLANLOOM_AUDIT_RUN/app"
mkdir "$PLANLOOM_HOME"

node_modules/.bin/playwright test \
  --config=.scratch/site-experience-motion/assets/chromium/playwright.config.ts \
  --output="$PLANLOOM_AUDIT_RUN/observation" --update-snapshots=none
```

重跑本步选择的仓库用例，可按 [regression-results.json](regression-results.json) 的三个组别，将套件文件名作为 Playwright 文件过滤参数。指定每个文件时可以加末尾 `$`，避免顺带匹配名称后缀相同的其它用例；如需复现本次每组实际范围，以 JSON 记录中的文件为准。

```sh
node_modules/.bin/playwright test --config=web/playwright.config.ts \
  --output="$PLANLOOM_AUDIT_RUN/core" --update-snapshots=none \
  'packaged-smoke.spec.ts$' 'core-loop.spec.ts$' 'goal-archive-browser.spec.ts$' \
  'settings-schedule.spec.ts$' 'schedule-public-states.spec.ts$' 'goal-edit-browser.spec.ts$'

PLANLOOM_ENFORCE_FORMAL_VISUAL=1 node_modules/.bin/playwright test \
  --config=web/playwright.config.ts --output="$PLANLOOM_AUDIT_RUN/formal" \
  --update-snapshots=none 'permanent-goal-task.spec.ts$' --grep '任务删除弹窗对照双视口正式画板'

python3 server/src/test/runtime/workspace_startup.py "$JAVA_HOME/bin/java" "$PLANLOOM_TEST_JAR"
npm run build -w local
npm exec -w local -- vitest run --maxWorkers=3 test/planloom-cli.test.mjs \
  test/planloom-cli-launchd.test.mjs test/install-planloom.test.mjs \
  test/planloom-integrations.test.mjs src/planloom-mcp.test.ts src/mcp/write.test.ts \
  test/goal-planning-journey.test.mjs test/goal-planning-progress.test.mjs
```
