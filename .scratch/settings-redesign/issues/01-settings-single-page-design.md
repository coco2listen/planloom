# 01: 设置页单页设计稿

**What to build:** 用 FigCraft MCP 新建 `settings.figcraft`，用单页表达设置页的全部功能和状态。同时修订 `welcome.figcraft` 中合并后的「设置」任务，在 `components.figcraft` 新增公共组件，并更新设计索引。设计依据见 [spec](../spec.md)「设计文件」「各区块的交互」「首次引导」。

**Blocked by:** 无

**Status:** resolved

- [x] `components.figcraft` 新增 `Field Row`、`Inline Notice`、`Detail List`；缺 `Segmented` 就一起补上，规格按 spec 中的说明
- [x] `settings.figcraft` 包含：01 设置页（P1 默认态、P2 引导模式、P1@1366）、02 区块状态（约 25 张裁切小画板，按区块分组）、03 弹窗（更换规划空间位置、启动配置恢复确认）、07 行为说明与旧画板对照、90 本地组件副本
- [x] 加载中、首次读取失败、断连三种状态直接引用 S1–S3，不重画
- [x] AI 集成区块与 [对照页](https://claude.ai/artifact/VLcLFAFLJGfmwP9R99Ekrj) 的改后效果一致
- [x] 不出现任何 HTML 只读快照的界面，也不出现业务日期的预览步骤
- [x] 旧画板对照覆盖 `planloom.fig` settings 页的全部 111 张画板，以及截图包的 43 个状态，每一项都映射到新画板或标注「已删除」及原因
- [x] `welcome.figcraft` 把两个任务合并成「设置」任务，删除返回引导条
- [x] `docs/design/frontend/README.md` 新增 Settings 条目，并修订 Welcome 条目
- [x] 每张画板截图检查一遍，确认没有溢出、重叠或文字被截断

## Comments

### 2026-11-23 · 实施记录（agent）

**交付**

- `components.figcraft`：基础组件页新增 `Segmented`（已选、未选中、不可用、切换中）、`Field Row`（带「值插槽」）、`Detail List`（展开、收起）；反馈页新增 `Inline Notice`（错误、警告、信息）。`Shell / 主导航` 的约束改为导航居中、右侧靠右，1366 宽下不再截断。
- `features/settings.figcraft`：
  - 01 设置页：P1、P2（设置 3/4）、P1@1366（1366×768 首屏）、K1（「设置完成，返回引导」）。
  - 02 区块状态：34 张裁切画板，即业务日期 B1–B11、AI 集成 A1–A10、本地服务 L1–L7、数据 D1–D6，另有公共状态引用说明。
  - 03 弹窗：R1 搬迁、R2 新建并删除旧目录（弹窗内输入完整路径确认）、R3 恢复启动配置确认。
  - 07：行为说明 8 条；`planloom.fig` settings 页 111 张画板的对照（3 张主画板，加 54 个变体 × 1440 / 1366）；截图包 54 张逐张对照，覆盖 43 个状态。
  - 90：本地组件副本和来源说明。
- `features/welcome.figcraft`：两个任务合并为一行「设置」，删除 `Onboarding/ReturnBar` 及其说明，改写行为说明。
- `README.md`：新增 Settings 条目，修订 Welcome 条目和 Schedule 中提到返回引导条的段落。

**验证**

- 每张画板都用 FigCraft MCP 截图检查过，修正了发现的截断和重叠：1366 导航右端截断、历史键列换行、B5 和 B7 残留的子项、Tooltip 压住胶囊。修正后的截图中没有发现溢出、重叠或截断。只做了视觉检查，没有像素级比对。
- `code-review` 两轴评审已处理以下问题：
  - L2 补上切换中的 `Inline Notice`；
  - 行内提示的补充文字改为短语；
  - 截图包 04/04 的映射改正；
  - README 补全依赖，并删掉与行为说明重复的规则。

**待 02 确认**

- welcome 的任务顺序。本稿假设为「作息 → 设置」，所以焦点卡仍是作息。
- `Onboarding/TaskRow` 的 `Trailing=BusinessDay / Clients` 两个变体已停用，是否删除。
- P2 左侧目录显示各项检查结果。spec 只要求进度胶囊，这是本稿新增的。
- B7「结果不确定」需要两个动作（读回当前配置、按原请求重试），与 `Inline Notice`「最多带一个动作」冲突。本稿把第二个动作放在提示框外。
- 02 页画了 34 张，比 spec 说的「约 25 张」多，主要多在业务日期的拒绝分支。
- L4 只画了「无法核实 launchd 配置」一种原因，其余三种只换文字，见 07 规则 5。
- 截图包 04/04「目录待检查」没有单独画板。
- 组件命名沿用 spec 写法（`Field Row` 等带空格），与库里已有的 `StatusPill` 等 PascalCase 写法不一致。

**已知遗留**

- `docs/design/frontend/page-layout.md` 中关于设置页分类和快照的描述已过时，本票未改。
- 样例中的服务地址 `http://127.0.0.1:8080`、应用目录 `…/Planloom/app`、升级备份路径都是占位值，没有核对代码。

## 结案核对

初版设计已由 `40b0bedb` 提交。工单 02 第 6 轮完成最终评审并获得用户确认，设计覆盖、剩余实现验证和最终稿哈希见 [工单 02](02-user-review-and-confirm-design.md) 的 `## Answer`。工作区三份设计稿的 SHA-256 均与确认记录相符，定稿已由 `f4ec5fff` 保全。
