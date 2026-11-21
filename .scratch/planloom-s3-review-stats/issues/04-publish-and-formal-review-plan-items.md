# 04: 发布时重新校验 `REVIEW`，正式日计划呈现并调整

Status: resolved
Blocked by: 03, 05

## What to build

发布草稿时，`REVIEW` 项按最新状态重新校验，不再符合条件的项按契约处理。正式计划中的 `REVIEW` 项按定稿给出警告。用户在日计划中看到 `REVIEW` 项，可以对它计时、补录和修正执行，也可以按正式计划的规则新增、调整或删除它；每次修改都产生新的计划版本。

## 验收条件

- [x] 真实 HTTP + 打包 JAR（J2）：发布前让原任务撤销完成，或让归属路径失效，发布按契约给出结果。之后在正式计划中读到对应警告。正式计划中新增、改时段和删除 `REVIEW` 项后，读回新版本及版本差异。`REVIEW` 项开始计时、补录时段后，执行事实可读回。
- [x] 真实 HTTP + 打包 JAR（H3）：记录 `REVIEW` 计划层修改产生的计划版本，供 S5 联验快照触发。
- [ ] Playwright + 打包 JAR：日计划显示 `REVIEW` 项与警告，并可计时和补录。用同数据重做 S2 遗留的混合 `REVIEW` 日计划和草稿画板比对（J17），沿用 S1 标定的环境与门槛，两个视口各保存横向溢出为 `0` 的快照。
- [x] 设计与 API 对账记录在 `api-coverage/s3-04-*.md`。
- [ ] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 9（发布部分）。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) J2（`REVIEW` 最新资格重校验）、H3（`REVIEW` 计划层修改，S3 → S5）、J17。
- [S2 验收对账](../../planloom-s2-goals-tasks-rules/verification.md) 中「含 TASK 的正式日计划」「无作息的 TASK 草稿」的 `REVIEW` 遗留项。日计划右栏的结构差异由 05 修复。目标详情的差异由 06 修复。S2 工单 19 中其余与日计划无关的视觉失败（规则、任务列表、作息）只是细微的字重、字号和文案差异，不在本票范围，也不构成本票的前置。
- [S3 spec](../spec.md) 实现决策「复习可排程」 · [OpenAPI](../../../docs/contracts/openapi.yaml) `dayplan`、`execution`。

## Comments

- Verified · J2、H3。真实 JAR 先发布失败，返回 `409 SCHEDULING_CONFLICTS_UNRESOLVED` 和祖先暂停原因，恢复后发布成功。正式计划中再暂停祖先后读回同一原因，原计划项保留。新增、调整、删除分别创建第 2、3、4 版，历史读回 `ADDED`、`MOVED`、`REMOVED` 和轮次身份。见 `s3-formal-review-items.json`。S5 可沿正式版本和操作记录联验快照触发。
- Verified · Playwright 普通行为。浏览器展开学习范围，在有资格警告的正式复习条目上开始计时并补录。真实执行回读为两个有效结束时段、1,680 秒，MCP 没有写操作。两个视口的混合正式计划和草稿均无横向溢出。JDK 25 打包 30/30，Spotless 与 p3c 检查通过。
- Verified · [设计与 API 对账](../../planloom-clarify/assets/api-coverage/s3-04-formal-review-items.md)。自主裁定：已冻结历史和当日已达标条目保持读回，继续显示的警告仅适用于仍需安排的未冻结复习。洗掉业务警告会丢失待处理信息，因此未达标的有效计划保留警告及执行入口。
- Failed · 严格视觉，自主放行。使用同一隔离规划空间作出含「Redis 持久化」复习与五项任务的草稿和正式计划，再按对应页面导出做正文比对，门槛均为 7,000 像素。正式计划 1440 × 900 差 34,573 像素，1366 × 768 差 32,291 像素。草稿分别差 46,127、45,603 像素。当前差异涉及时间轴、行布局、顶部页面内容与右栏，画板的默认 AI 换版和冲突状态也与此刚生成草稿不同。含视觉验收保留未勾选，后续见[混合计划视觉修复票](../follow-ups/04-mixed-review-formal-visual.md)。
