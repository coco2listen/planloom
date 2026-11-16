# 17: OpenPencil 复现核心页面并提取设计规范

Type: task
Status: open
Blocked by: 16

## Question

AFK 复现：用 openpencil CLI 在 docs/design/frontend/planloom.fig 中复现已确认的先行页面 `goal-detail`（1440×900 与 1366×768），提取 Components 页与第一版设计变量（openpencil tokens 导出到 docs/design/frontend/tokens/），用 lint/analyze 检查一致性；用组件搭建 [goal-detail 提示词](../../../docs/design/frontend/prompts/goal-detail.md) 状态覆盖清单中的补充 A、B 与变体（补充说明里的左侧导航按已确认的顶部导航改画）；导出图存为 `docs/design/frontend/exports/goal-detail-<宽度>.png`，与效果图并排交用户确认（HITL）。`day-plan`、`day-draft` 不在本 ticket 范围，见 [day-plan 设计](26-day-plan-design.md)、[day-draft 设计](27-day-draft-design.md)。

## 验收条件：依据与优先级

复现依据为 [goal-detail-v1.png](../../../docs/design/frontend/reference/goal-detail-v1.png)（[核心页面效果图](16-core-page-visuals.md) Answer）与 [goal-detail 复现提示词](../../../docs/design/frontend/prompts/goal-detail-replica.md)。冲突时按以下顺序取舍：

1. 已确认的业务规则与状态：以 [goal-detail 提示词](../../../docs/design/frontend/prompts/goal-detail.md) 的状态覆盖清单为准。复现提示词中待确认变更的「Conflict」改为「已失效」与「提议可能已失效」提示（[用户确认渠道与 MCP 确认依据](02-confirmation-channels.md) Q12）；覆盖清单中复现提示词未列的状态（连接状态三态、「结果待核实」、已暂停目标的恢复、目标完成确认、已取消只读、删除预览、成果证明记录表单、证明已失效等）照样补齐。
2. 本 ticket 的字体、画板（含 1366×768）、文件路径与导出命名要求：复现提示词中的「无法使用 PingFang SC 时采用最接近字体」、`Planloom_Goal_Detail.fig` 等文件名不适用。
3. 效果图图片：布局与视觉以图片为准。复现提示词第 1 节「待确认变更跨两栏」作废，待确认变更只占左栏。
4. 复现提示词中的色值、尺寸、组件与变体清单：先对照图片采样核对再固化为令牌；与图片不一致时以图片为准。
5. Behaviours 与 Preview：本机 headless CLI 未验证（Unverified），只作可选项，不作验收条件。

## 验收条件：字体

来自 [前端组件库与 UI 相关选型确认](24-ui-stack-selection.md) Q12 与 [ADR 0003](../../../docs/adr/0003-ui-component-layer-and-token-chain.md)，探针记录见 [font-probe](../assets/font-probe/README.md)。

1. 界面唯一字体族为 PingFang SC；OpenPencil CLI 锁定 `0.16.0`，用预加载脚本经内部 API `fontManager.markLoaded` 注册本机 PingFang SC，并在脚本或文档中写明该兼容性风险。
2. 预加载脚本可以入库，但不提交 PingFang 字体文件，不写死个人电脑绝对路径（`@open-pencil/core` 位置与系统字体位置在运行时解析）。
3. Components 页用到的每个字重（至少 Regular 400、Medium 500、Semibold 600）都要实际导出 PNG，逐项确认中文、英文和数字渲染完整。目前只有 Regular 已验证，其余为 **Unverified**，未渲染核对的字重不得记为已验证。
4. HTML 导入前正确解析字体族名：剥离错误保留在字体名数据中的外围引号（OpenPencil 0.16.0 只去掉双引号，`'Inter'` 会把单引号留在名字里），合法 CSS 中 `font-family: "PingFang SC"` 的引号不得误删。
5. 每次导出后检查文字完整性（缺字体时整行不画且可能无警告，CLI 成功退出不等于文字已渲染）；`openpencil fonts` 的报告不代表导出结果，不能单独作为依据。
6. Components 页统一规定字号、字重、行高与间距。
7. 不使用在线下载 `Noto Sans SC` 作为正式导出链路；OpenPencil 升级导致内部 API 失效时先重新验证字体加载，不自动升级，不静默替换字体。
