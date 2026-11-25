# 07: 清理 `.scratch/welcome-redesign/`

**What to build:** 引导页重构的临时设计目录在其内容都已进入正式位置后删除，工作区只留下正式设计、文档与代码。

**Blocked by:** 01, 04, 05, 06

**Status:** resolved

用户已在拆票时授权。下列条件全部满足后，可直接删除标题所列目录。授权仅涵盖该目录。

- [x] 核对：`docs/design/frontend/features/welcome.figcraft` 存在且能用 FigCraft 打开渲染；设计索引条目存在
- [x] 核对：前端静态资源中已有新 logo 与 favicon，且全仓搜索确认代码、文档及测试中的相关引用均指向正式位置
- [x] 删除前把目录的完整文件清单追加到本文件 `## Comments`，然后删除整个目录
- [x] 删除后再次全仓搜索该路径，确认没有失效引用

## Comments

- 在独立工作树从集成提交 `ba674379` 核对。工单 01、04、05、06 均已解决。
- 正式设计文件与 FigCraft MCP 打开的文件逐字节一致。重新打开后核对了「21 A3 · 定稿」「10 Components (local)」「30 Behavior notes」三页和 16 个变量，A3 画板 462 渲染为 1440 × 900，目视确认画板和 logo。见[正式设计](https://github.com/coco2listen/planloom/blob/8cbcc330ddc9849bd13824de8f023289d8174bac/docs/design/frontend/features/welcome.figcraft)、[设计索引](../../../docs/design/frontend/README.md#welcome)。
- 逐一比对 `logo-source.png`、4 张 `logo-mark-*.png` 与 2 张 `favicon-*.png`，7 张文件与设计稿原件逐字节一致。已核对 `Brand` 的图标地址及 HTML 的 favicon 地址。见[前端静态资源](../../../web/public/)。
- 删除前已把 spec、设计与 logo 工单、API 覆盖记录中的定位切换到正式设计或静态资源。全仓搜索仅命中本工单的清理范围记录。

### 删除前完整文件清单

以下 45 条路径相对于标题所列目录。工作树的文件与 Git 跟踪清单完全一致，目录树与提交 `a35bf7c4` 一致，所有原件可从该提交查阅。

```text
assets-prev/favicon-32.png
assets-prev/favicon-48.png
assets-prev/logo-mark-128.png
assets-prev/logo-mark-256.png
assets-prev/logo-mark-512.png
assets-prev/logo-mark-64.png
assets-prev/logo-mark.png
assets/favicon-32.png
assets/favicon-48.png
assets/logo-compare.png
assets/logo-mark-128.png
assets/logo-mark-256.png
assets/logo-mark-512.png
assets/logo-mark-64.png
assets/logo-mark.png
assets/logo-source.png
assets/logo.png
assets/logo.svg
compare.png
direction-previews/a-overview.png
direction-previews/a1-business-day.png
direction-previews/a2-schedule.png
direction-previews/a3-ai.png
direction-previews/b-overview.png
direction-previews/b1-business-day.png
direction-previews/b2-schedule.png
direction-previews/b3-ai.png
direction-previews/c-overview.png
direction-previews/c1-business-day.png
direction-previews/c2-schedule.png
direction-previews/c3-ai.png
direction-previews/current-ai-details.png
direction-previews/current-schedule-expanded.png
page-layout-revision.md
planloom-welcome-directions.figcraft
planloom-welcome-v3.figcraft
planloom-welcome.figcraft
scheme-a.png
scheme-b.png
scheme-c.png
v3-previews/00-directions-lofi.png
v3-previews/a1.png
v3-previews/a2.png
v3-previews/a3-final.png
v3-previews/a3.png
```

### 删除后复核

- 已删除整个目录，`git diff --cached --diff-filter=D` 与上述 45 项逐条一致。`git grep` 与 `rg` 再次搜索全仓，原路径只出现在本工单标题。相关 Markdown 相对链接均可解析。
- `npm ci` 与完整的 `npm run verify` 均通过。构建、打包、运行及测试在临时移出 `docs/contracts/openapi.yaml` 时执行。验证结束后已恢复文件，内容与集成基线一致。
- Maven 63 项、Web 单元测试 1 项、本地 MCP 16 项、打包冒烟 3 项、Chromium 回归 160 项及隔离 `launchd` 2 项通过。打包版业务测试时钟和工作区启动恢复通过。既有的目标与任务删除弹窗严格视觉用例按默认配置跳过。
