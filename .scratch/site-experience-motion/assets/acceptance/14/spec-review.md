# 工单 14 独立 Spec 审查

固定范围 `git diff 94a5f253f599697163be4d1829959e9121fe52f1...4ab726a1d7c24c95b06411631a94852a5bfa1afa`。[提交清单](review-commits.txt)

## 主报告

- **P1 · SH04、SE06、SE07（10）**。旧设置页的搬迁／取消可发往新规划空间。客户端跳过进程校验，服务按当前数据库安排搬迁或清除安排。用两份隔离 SQLite 和暂扣旧页健康读回复验。旧目录删除仍受完整路径校验。
- **P2 · SE02（10）**。本地日界 06:00 与另一端 07:00 冲突后，读回静默使用新版本并保留 06:00。既有快照证明无需裁决即可保存覆盖。应逐字段呈现两值和选择。
- **P2 · RU03、SH05（09、12）**。确认唯一新规则提议时，结果跨父节点重挂，原卡的返焦信息丢失。源码路径已确认，实际焦点和后续 Tab 待 Chromium 复现。

## 证据与复现

### SH04、SE06、SE07 · 旧规划空间的搬迁确认可作用于新空间

- 规格「规划空间切换明确区分上下文，草稿不能跨空间提交。」工单 10「换规划空间不提交旧草稿」。[全站规格](../../../spec.md#全站交互约定) · [工单 10](../../../issues/10-settings-and-recovery.md#验收条件)
- 设置页以缓存健康与状态启用数据区。提交只包含方式、目标目录和可选旧路径确认。客户端把整组 `/api/settings/planning-space` 视为本地服务，因此搬迁 POST 和取消 DELETE 都跳过 PID。服务过滤器允许缺少该请求头，搬迁使用收到请求时的 `configuredPath()`，取消直接清除当前安排。[SettingsPage.tsx](/Users/silas/workspace/planloom-site-experience-integration/web/src/features/settings/pages/SettingsPage.tsx:183) · [PlanningSpacePanel.tsx](/Users/silas/workspace/planloom-site-experience-integration/web/src/features/settings/components/PlanningSpacePanel.tsx:168) · [http.ts](/Users/silas/workspace/planloom-site-experience-integration/web/src/lib/http.ts:44) · [SecurityConfig.java](/Users/silas/workspace/planloom-site-experience-integration/server/src/main/java/com/planloom/config/SecurityConfig.java:143) · [PlanningSpaceServiceImpl.java](/Users/silas/workspace/planloom-site-experience-integration/server/src/main/java/com/planloom/setup/service/impl/PlanningSpaceServiceImpl.java:206)
- 在已引导的隔离空间 A 打开「更换位置」，保留「搬迁当前数据」，输入未占用目标。暂扣旧页后台 GET，在同源切换到已可用的隔离空间 B，于旧页点「确认更换」。核对请求头、HTTP 状态和 B 的 `pendingRelocation`。应拒绝旧确认且 B 无新增安排。取消变体可比较旧显示的目标与 B 本来独立安排的目标。旧目录删除在服务端比较当前完整路径。此前隔离 Chromium 已证明相同进程窗口的普通旧任务请求可达服务器并得到 PID 冲突，本轮搬迁路径为静态确认，仍待独立浏览器或 HTTP 复跑。[旧任务跨空间试验](/Users/silas/workspace/planloom-site-experience-integration/web/tests/workspace-recovery.spec.ts:112) · [原快照](/Users/silas/workspace/planloom-site-experience-integration/web/tests/expected/new-workspace-stale-health.json:1)

### SE02 · 业务日界冲突缺少逐字段裁决

- 规格「用领域名称让用户逐字段选『使用当前值』或『保留我的修改』」。交付覆盖 P0-4 明列 SE02。[全站规格](../../../spec.md#全站交互约定) · [覆盖表](../../../coverage.md#后续优先审查的旅程)
- 现有用例已经复现，A 选 06:00，B 先保存 07:00；A 提交得到 409，点「读回当前配置」。现行代码把基础版本和干净字段改成 B 的版本，保留 A 的日界并关闭告警。快照记载 06:00 仍可保存，后半段同键重试最终在服务端保存 06:00。期望同时显示当前 07:00 和本地 06:00，允许逐字段取舍，保留其它脏输入，并在用户明确取舍后方可基于新版本提交。[BusinessDayPanel.tsx](/Users/silas/workspace/planloom-site-experience-integration/web/src/features/settings/components/BusinessDayPanel.tsx:77) · [测试](/Users/silas/workspace/planloom-site-experience-integration/web/tests/business-day-settings.spec.ts:66) · [确定性快照](/Users/silas/workspace/planloom-site-experience-integration/web/tests/expected/business-day-settings-recovery.json:1)

### RU03、SH05 · 最后一条新规则提议确认后缺焦点落点

- 规格「触发器被替换时，同行等价控件 → 邻近可操作项 → 相关区域标题或空态」，且「用户刚转移焦点或在其他位置编辑时，后台结果不移动焦点」。[全站规格](../../../spec.md#全站交互约定)
- 仅有一条新规则提议时按 Enter 确认，保持焦点在原操作处。结果使 `pendingCount` 降至 0，`showProposals` 变假，原卡从 `<section>` 内换成直接子项。`PendingChangeCard` 的旧 ref 随卸载丢失。预期焦点落到成功状态、新规则或区域标题，当前异步请求结束前已主动移开的焦点继续保留。普通单提议测试只检查后续正文编辑的关闭焦点。窄屏测试保留拒绝结果，提议容器不会卸载，并只测拒绝后焦点。候选的实际 `activeElement` 和下一 Tab 待普通与减少动态 Chromium 快照。[RulesPage.tsx](/Users/silas/workspace/planloom-site-experience-integration/web/src/features/rule/pages/RulesPage.tsx:43) · [PendingChangeCard.tsx](/Users/silas/workspace/planloom-site-experience-integration/web/src/features/pendingchange/components/PendingChangeCard.tsx:52) · [规则浏览器测试](/Users/silas/workspace/planloom-site-experience-integration/web/tests/rules-browser.spec.ts:6) · [窄屏证据](/Users/silas/workspace/planloom-site-experience-integration/web/tests/expected/rules-narrow-review-result.json:1)

## 验收边界

- 复用 12 的 62 行对账及票级复审。工单 13 性能和同包门禁复测仍在进行，本审查未运行浏览器、构建或测试。13 已有真实 Chrome 窗口往返及 Codex 工具拒绝／授权分别写入 0／1 条的记录。作息随实际窗口中断子测试记为 HTTP 403，VoiceOver 未启动，实体触点待设备，Finder 无退出码，Claude 待批准且未登录，Codex Skill 未发现。发行任务中的全链业务与 Web 读回仅按各自已有证据计。[13 真实发行链](../13/release-chain.json) · [13 逐行候选](../13/coverage-draft.md) · [12 集成证据](../../implementation/12/coverage.md)
- 历史严格画板四项为 HI01 规则历史、HI01 删除对象历史、TA07 执行历史、TA01 任务列表。TA06 任务删除弹窗独立记录，12 集成两视口均为 520×268、0／139,360 像素差异，最新包结果由 13 同包门禁确认。[历史画板与 TA06 对账](../13/coverage-draft.md#历史严格画板)
