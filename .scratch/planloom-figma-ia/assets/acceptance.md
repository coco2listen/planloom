# Planloom 全站设计定稿与验收

[打开双视口前后对照](review.html) · [正式 Figma](../../../docs/design/frontend/planloom.fig) · [正式导出](../../../docs/design/frontend/exports/) · [逐页审查](coverage.md) · [主 Agent 裁决及操作路径](decisions.md)

## 代表性任务对照

| 任务 | 原默认视图 | 本轮候选与操作代价 |
|---|---|---|
| 今天开始执行，晚上修正反馈 | 记录计划外活动在清单末尾，选中项先出现计划管理，复盘展示可写反馈表单。 | 记录活动与新建计划项在清单顶部。执行时先见状态、实耗和时段；复盘直接读事实。修正反馈多一次点击，对象、失败输入和冲突选项仍在原处。[日计划](review.html#page=day-plan&size=1366×768) · [复盘](review.html#page=day-review&size=1366×768) |
| 判断明天草稿能否发布 | 每项都有 AI 理由，右栏重复 AI 更新时间、容量说明，未安排任务及原因全部展开。 | 清单保留有效安排、差异与阻断。点击「逐项安排理由」或「未安排的任务」才展示相应明细；修复冲突、重新审核和发布依然直接可见。[草稿](review.html#page=day-draft&size=1366×768) |
| 决定是否接受目标延期 | 两个日期底块与三个进度底块占据较多空间，实际证明在阶段路线后。 | 同行对照对象和两个日期，证明列表提前。确认、拒绝、重验仍在影响说明下方。[目标详情](review.html#page=goal-detail&size=1366×768) |
| 看作息还有多少可分配时间 | 默认同时展示 11 行时段编辑器、标签表、多组偏好字段及预算。 | 默认看选中星期的色带、覆盖结果、日期预算和接下来例外。编辑周模板、标签和偏好各增加一次明确进入；缺口、冲突、部分保存和重试均有相应状态。[作息](review.html#page=schedule&size=1366×768) |

其余页面包括规则待确认与失效、任务与目标搜索零结果、统计真实零值和无计划、设置隐私旧文件清理、初始化位置冲突和历史快照。通过[分组取舍](decisions.md)可定位原画板、保留理由和按需内容的入口。评审器可在「改版前正式设计」和「第 57 票候选」之间切换；新增状态若没有同名基线，会明确标出。点击图像可查看原像素。

## 需要对照状态的三个决定

- **设置中关闭备注与反馈。** 已更新、旧文件已移除、文件待核实和旧文件残留分别出图；即使关闭备注，任务名仍可能包含私人信息。残留时给已知路径、复制和重试清理。[旧文件残留](review.html#page=settings&size=1366×768&board=备注关闭与永久删除)
- **无执行记录的统计。** 没有正式计划时预计为「—」。已有正式计划但尚无执行时，示例预计 4 小时、实际 0 小时。选择 Java 后端后，KPI、主图和趋势随范围变化，分类卡仍保留全量分布。[有计划尚无执行](review.html#page=stats&size=1366×768&board=有计划尚无执行) · [目标范围已选](review.html#page=stats&size=1366×768&board=目标范围已选)
- **结果待核实时的重试。** 依已确认规则，保留输入及人工重试，使用原幂等标识；改掉「有未保存的修改」这一无法确定的断言。快照无计划日则沿用第 41 票规定的正文，删去头部重复状态。[草稿待核实](review.html#page=day-draft&size=1440×900&board=结果待核实) · [人工重试规则](../../planloom-clarify/issues/07-snapshot-and-service.md) · [快照定稿约定](../../planloom-clarify/issues/41-snapshot-design.md)

## 验证口径

每份原始设计都以 OpenPencil 展开实际 Page。对正式与 57 基线分别留存源快照，本轮只由主 Agent 串行改共享源。文字检查用锁定的 OpenPencil 0.16.0 和 PingFang SC；原图局部被弹窗遮挡和滚动范围外的文字另计。布局测量包含菜单定位、版本浮层、窄宽长路径和顶层画板边界。筛选、焦点归还、剪贴板、服务提交、清理文件、离线 HTML 锚点、滚动及状态转换只有静态设计证据，仍需实现阶段验证。

## 正式定稿与复验

用户集中评审后回复「确认」。以该候选的构建源完整重建[正式 Figma](../../../docs/design/frontend/planloom.fig)，SHA-256 为 `f08af2a4138db4999b2c1d03201652558beb77e59f991b8c8ae161f65fcae256`。评审器右列保留确认时的图像，左列可切换改版前正式设计与第 57 票候选。[归档候选](candidate.fig) · [基线与逐页覆盖](coverage.md)

| 验收项 | 正式重建结果 |
|---|---|
| 构建与结构 | 16 个 Page（含内部空画布）、419 张业务画板及 1 张 Components 整板。41 个组件分区、419 张业务画板的 JSX、坐标及输入摘要与确认候选相同。正式文件已重新展开，页序、画板名、尺寸、顶层区域相同。[构建](gates/release-build.log) · [结构清单](gates/release-inventory.json) · [JSX](gates/release-jsx-diff.log) |
| 画板与正式导出 | 确认候选与正式文件 420/420 张画板逐像素一致。14 个页面及覆盖层的 28 张双视口默认 PNG 全部由正式文件重新导出，与对应评审图逐字节一致。[全量像素](gates/release-compare-boards.log) · [导出文件及哈希](gates/release-exports.log) |
| 文字与布局 | 41,192 个文字节点字体不合规 0，420 张画板可见文字缺失 0。15 个非空 Page 重新运行重叠检查，420 张画板的告警与确认候选逐板一致。[文字](gates/release-check-text.log) · [重叠](gates/release-overlaps.log) |
| 样式与已知问题 | 颜色分布、文字样式及 Tailwind 主题令牌均与确认候选一致，导出的 CSS 与仓库主题逐字节相同。lint 保留 71 条对比度错误，正式重建与确认候选的全部错误及提示逐项相同。[样式及令牌](gates/release-structure.log) · [lint](gates/release-lint-diff.log) |
| 实现验收 | [布局与滚动](../../../docs/design/frontend/page-layout.md)、[页面清单](../../planloom-clarify/assets/sitemap.md)及[实现验收 H、J 组](../../planloom-clarify/assets/implementation-acceptance.md)已同步。S1–S5 使用同状态、同数据的最终画板；真实键盘、滚动、文件、安装及网络行为按各切片保留 Unverified。 |

设置详情里的「已安装 3 个」是画板示例。实现时由安装器读回 `installedCount`、`expectedCount`，当前分发两个主 Skill。「批量安装」的四项结果对应 Codex 和 Claude Code 各自的 MCP、Skill。[S4 安装与验收](../../planloom-s4-mcp-skills/spec.md) · [冻结契约](../../../docs/contracts/openapi.yaml)

## 首屏位置实测

下列数值是文字节点顶边到画板顶部的像素距离，从第 57 票候选到本轮候选。1366×768 视口底边为 768 px。

| 控件或事实 | 1440×900（px） | 1366×768（px） |
|---|---:|---:|
| 日计划的计划外入口 | 751 → 197 | 775 → 197 |
| 目标的缺证条件 | 753 → 542 | 753 → 542 |
| 作息的新建例外 | 1055 → 465 | 1055 → 465 |
| 统计的分类投入 | 756 → 732 | 756 → 732 |
| 快照的首项任务 | 514 → 447 | 514 → 447 |

## 全量验证

[全量逐 Page 双项验收](coverage.md#最终候选逐页对账)覆盖 3 份原始设计、22 个 Page，分别登记两项结论。当前文件共 420 张顶层画板，含一张 Components 整板。宽高组合、每张 ID 和主要区域见[候选清单](gates/candidate-inventory.json)。

| 检查 | 结果与依据 |
|---|---|
| 完整重建 | 从源构建 41 个组件分区和 419 张业务画板，执行原有布局断言。确认对话框的插槽填充后再测量。[构建日志](gates/rebuild.log) |
| 字体与像素文字 | 共检查 420/420 张画板，文字缺失 0；用时 276.8s。断连、长路径与表单错误另有两视口实际渲染。被遮挡与视口外内容按工具口径单列。[整站文字结果](gates/text.log) |
| 真实双视口 | 原生双尺寸默认页与设置状态随整站出图。改版前正式基线另渲 266 张窄板、28 张宽板，本轮另渲 262 张窄板、29 张宽板。宽板用于原本全高的状态，两份历史 Components 和内部空页按原用途保留。[视口复现](tools/render-viewport.py) |
| 边界和信息层级 | 两处正式窄屏排序菜单越界已修正。候选测得水平文字越界 0 张，顶层画板相交 0 对。实际缺口区间无时段色块覆盖；零执行和无正式计划使用不同预计值。[边界](gates/visible-bounds.json) · [区域实测](gates/regions.json) |
| 冗余删除与默认密度 | 14 个业务页逐页比对原默认节点、候选默认节点与对应展开或恢复态，每页抽核两种尺寸。[原文与位置数据](gates/rendered-observations.json) · [全部逐区决定](decisions.md) |
| 源与像素 | 比较 316 张画板：一致 16，不一致或缺失 300，新文件多出 104 张（未比较）；用时 399.1s。逐板对齐同名画板，另外比较第 57 票像素。工具返回差异退出码与业务改版相符。[正式像素](gates/pixel-formal.log) · [两套基线逐板清单](gates/pixel-reconciliation.json) · [正式 JSX](gates/jsx-formal.log) · [57 JSX](gates/jsx-ticket57.log) |

- 对正式的 315 张业务画板，16 张像素一致，299 张变化。相同 JSX 出现像素差异 0 张。新增 104 张，移除 0 张。组件目录另计。
- 对第 57 票的 388 张业务画板，48 张像素一致，340 张变化。相同 JSX 出现像素差异 0 张。新增 31 张，移除 0 张。组件目录另计。

### 告警与复验

- **布局重叠**。正式文件的 316 张和候选的 420 张画板均有原始分析。逐张比较同名画板的节点对；新增画板与同页已有状态比较。工具会同时报告弹窗与背景、层层嵌套的容器及图标与自身路径。新增的 critical 类型集中在 ellipsis、clock 和 chevron-down 的矢量路径。设置页中两个非图标父级告警来自分类及取消按钮向外绘制的 2 px 焦点环。另按已渲染文字比较第 57 票，新增相交一处，为作废备注菜单「永久删除」覆盖后方「位置、问题与处置意愿」文字边界的 4×20 px；前景菜单有独立底色，文字清晰。[逐板差异](gates/overlap-reconciliation.json) · [文字边界](gates/foreground-intersections.json) · [作废备注实际画面](review/candidate/day-plan_变体_执行备注_已作废.png)
- **窄屏返工**。草稿的展开入口一度挤占「新增计划项」空间。调整触发器宽度后，重新生成并检查受影响的 21 张窄板，文字缺失 0。[首次检查](gates/iterations/day-draft-initial-narrow.log) · [修正后检查](gates/narrow-candidate/day-draft.log)
- **组件回查**。41 个分区 Body 的源定义及尺寸一致。单独对齐裁切后，35 个分区的正文逐像素一致，其余 6 个分区在轮廓上有少量像素色阶差异。组件整板的分区顺序及 7 处使用说明已有预期变化。[分区裁切结果](gates/component-body-pixels.json) · [组件和引用面决定](decisions.md)
- **lint**。正式文件有 95 条错误，候选有 71 条，全部属于原有的 color-contrast；按规则、消息和图层路径比对，新增错误为 0。71 条对比度问题仍存在，包含禁用按钮和字段。info 从 45,400 条变为 45,596 条，均为工具的提示级结果。[逐条对比](gates/lint-formal.log) · [候选的 71 条错误](gates/lint-errors.json)

集中评审对应的 candidate.fig SHA-256 为 `067d498d9aa563efce44cafa68e672dbaa1bcd1b5609118bdf9e67c07eea18f3`。
