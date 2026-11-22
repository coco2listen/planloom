# 04: 单页引导页与「完成首次引导」

**What to build:** 第一次打开时看到的是单页引导页：logo、标题、焦点卡和固定顺序的任务列表，各项状态从真实数据推导；作息有基础模板后焦点卡变为「开始规划」，点击后记录 `aiSkipped` 与 `completedAt` 并进入目标列表，之后不再出现引导页。见 [spec](../spec.md)「前端状态推导」「前端模块」「视觉规格」与定稿设计 `docs/design/frontend/features/welcome.figcraft`（工单 01 归档前见 `.scratch/welcome-redesign/planloom-welcome-v3.figcraft`「21 A3 · 定稿」）。

**Blocked by:** 02, 03

**Status:** ready-for-agent

- [ ] 后端实现「完成首次引导」：无基础模板 422 `WELCOME_STEP_INVALID`；成功写入 `aiSkipped` 与 `completedAt`；已完成时幂等不改写；删除按步推进接口、`WelcomeStep` 与 `lastCompletedStep`
- [ ] 新增迁移删除 `welcome_step` 列，保留 `welcome_ai_skipped` 与 `welcome_completed_at`；已完成引导的规划空间升级后仍为已完成
- [ ] 引导页重写为 `TaskRow`（Done、Todo、Optional、Error）与 `FocusSlot`（Task、Start）两个组件，不再引用作息编辑器、业务日期字段与 AI 集成面板；遵守 `docs/engineering/code-structure.md`
- [ ] 状态推导：业务日期读到即完成，值为「时区 · 日界 换日」；作息有基础模板即完成，值为时段数；AI 任一客户端 `INSTALLED` 即完成，异常只取接口可持久读到的状态；焦点卡取第一个未完成必做项，否则为「开始规划」；必做项未完成时不渲染「开始规划」
- [ ] 无标语、说明句、提示文字和次要标签；整页只有一个实色主按钮；AI 行通过可访问描述读出「可选」；每行状态可被读屏读出；按钮可访问名称为「去设置」「修改」「去安装」「去处理」「开始规划」
- [ ] 颜色按定稿的职责映射到现有 token 链（ADR 0003），不写死色值
- [ ] 后端契约测试重写：读取的新形状、无模板时 422、完成后的记录、重复完成幂等、旧路径不存在
- [ ] Web 端到端测试重写：未完成访问业务页被送到引导页；初始 aria 快照；通过接口保存作息后焦点卡为「开始规划」；点击后进入目标列表、再访问 `/welcome` 被送回；横向溢出快照为 `0`
- [ ] 1440×900 实际渲染与定稿设计比对，差异修正或记录原因；仓库级验证通过
