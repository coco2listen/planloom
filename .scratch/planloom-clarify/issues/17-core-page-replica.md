# 17: OpenPencil 复现核心页面并提取设计规范

Type: task
Status: open
Blocked by: 16

## Question

AFK 复现：用 openpencil CLI 在 docs/design/frontend/planloom.fig 中复现已确认的先行页面 `goal-detail`（1440×900 与 1366×768），提取 Components 页与第一版设计变量（openpencil tokens 导出到 docs/design/frontend/tokens/），用 lint/analyze 检查一致性；用组件搭建 [goal-detail 提示词](../../../docs/design/frontend/prompts/goal-detail.md) 状态覆盖清单中的补充 A、B 与变体；导出图存为 `docs/design/frontend/exports/goal-detail-<宽度>.png`，与效果图并排交用户确认（HITL）。`day-plan`、`day-draft` 不在本 ticket 范围，见 [day-plan 设计](26-day-plan-design.md)、[day-draft 设计](27-day-draft-design.md)。

## 验收条件：字体

来自 [前端组件库与 UI 相关选型确认](24-ui-stack-selection.md) Q12 与 [ADR 0003](../../../docs/adr/0003-ui-component-layer-and-token-chain.md)，探针记录见 [font-probe](../assets/font-probe/README.md)。

1. 界面唯一字体族为 PingFang SC；OpenPencil CLI 锁定 `0.16.0`，用预加载脚本经内部 API `fontManager.markLoaded` 注册本机 PingFang SC，并在脚本或文档中写明该兼容性风险。
2. 预加载脚本可以入库，但不提交 PingFang 字体文件，不写死个人电脑绝对路径（`@open-pencil/core` 位置与系统字体位置在运行时解析）。
3. Components 页用到的每个字重（至少 Regular 400、Medium 500、Semibold 600）都要实际导出 PNG，逐项确认中文、英文和数字渲染完整。目前只有 Regular 已验证，其余为 **Unverified**，未渲染核对的字重不得记为已验证。
4. HTML 导入前正确解析字体族名：剥离错误保留在字体名数据中的外围引号（OpenPencil 0.16.0 只去掉双引号，`'Inter'` 会把单引号留在名字里），合法 CSS 中 `font-family: "PingFang SC"` 的引号不得误删。
5. 每次导出后检查文字完整性（缺字体时整行不画且可能无警告，CLI 成功退出不等于文字已渲染）；`openpencil fonts` 的报告不代表导出结果，不能单独作为依据。
6. Components 页统一规定字号、字重、行高与间距。
7. 不使用在线下载 `Noto Sans SC` 作为正式导出链路；OpenPencil 升级导致内部 API 失效时先重新验证字体加载，不自动升级，不静默替换字体。
