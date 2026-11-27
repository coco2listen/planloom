# 实施顺序、依赖与覆盖

[共用规格](spec.md) · [原覆盖表](coverage.md) · [顾问与新证据](advisor-findings.md)

优先启动 01–03 三个可独立演示的样板。04 也可独立实施，负责已实测的窄屏缺陷。后续票使用同一集成分支，边表示依赖已验收的用户行为或共用实现，多个无阻塞工单可并行。全部 Web 行继承 12 的跨页状态验收，全部行由 13–14 汇总正式验收与复审，15 完成交付。以下逐行列主要责任，用来保证原覆盖表中的可用/失败/中断/恢复/撤销及适用输入都有验收归属。

```mermaid
flowchart LR
  T01["01 从草稿发布到计时及复盘"]
  T02["02 从目标归档到列表撤销"]
  T03["03 直接编辑作息与断线续作"]
  T04["04 页面入口、首次引导和窄屏导航"]
  T05["05 保护执行备注、补录及计划外活动"]
  T06["06 日计划、草稿和复盘的日期与位置"]
  T07["07 删除预览、正式画板与稳定返回"]
  T08["08 目标、任务、待确认及变更历史"]
  T09["09 从规则与决策筛查到统计复核"]
  T10["10 从设置调整或服务恢复继续原操作"]
  T11["11 从本地启动与安装到 AI 写入和 Web 交接"]
  T12["12 跨页状态、焦点、文案与动效一致性"]
  T13["13 真实输入、发行组合与前后性能验收"]
  T14["14 独立复审规格、代码与验收证据"]
  T15["15 提交、PR 与本地正式发行"]
  T01 --> T05
  T01 --> T06
  T04 --> T06
  T02 --> T07
  T04 --> T07
  T02 --> T08
  T04 --> T09
  T06 --> T09
  T03 --> T10
  T04 --> T10
  T05 --> T10
  T01 --> T11
  T10 --> T11
  T05 --> T12
  T06 --> T12
  T07 --> T12
  T08 --> T12
  T09 --> T12
  T10 --> T12
  T11 --> T12
  T12 --> T13
  T13 --> T14
  T14 --> T15
```

| 工单 | 交付 | 依赖 |
| --- | --- | --- |
| [01](issues/01-publish-and-time.md) | 从草稿发布到计时及复盘 | 无 |
| [02](issues/02-goal-archive-undo.md) | 从目标归档到列表撤销 | 无 |
| [03](issues/03-schedule-direct-edit.md) | 直接编辑作息与断线续作 | 无 |
| [04](issues/04-shell-and-narrow-layout.md) | 页面入口、首次引导和窄屏导航 | 无 |
| [05](issues/05-protect-in-progress-execution.md) | 保护执行备注、补录及计划外活动 | [01](issues/01-publish-and-time.md) |
| [06](issues/06-day-views-and-history.md) | 日计划、草稿和复盘的日期与位置 | [01](issues/01-publish-and-time.md), [04](issues/04-shell-and-narrow-layout.md) |
| [07](issues/07-delete-and-return.md) | 删除预览、正式画板与稳定返回 | [02](issues/02-goal-archive-undo.md), [04](issues/04-shell-and-narrow-layout.md) |
| [08](issues/08-goals-tasks-and-review.md) | 目标、任务、待确认及变更历史 | [02](issues/02-goal-archive-undo.md) |
| [09](issues/09-rules-and-statistics.md) | 从规则与决策筛查到统计复核 | [04](issues/04-shell-and-narrow-layout.md), [06](issues/06-day-views-and-history.md) |
| [10](issues/10-settings-and-recovery.md) | 从设置调整或服务恢复继续原操作 | [03](issues/03-schedule-direct-edit.md), [04](issues/04-shell-and-narrow-layout.md), [05](issues/05-protect-in-progress-execution.md) |
| [11](issues/11-local-and-ai-handoff.md) | 从本地启动与安装到 AI 写入和 Web 交接 | [01](issues/01-publish-and-time.md), [10](issues/10-settings-and-recovery.md) |
| [12](issues/12-cross-site-consistency.md) | 跨页状态、焦点、文案与动效一致性 | [05](issues/05-protect-in-progress-execution.md), [06](issues/06-day-views-and-history.md), [07](issues/07-delete-and-return.md), [08](issues/08-goals-tasks-and-review.md), [09](issues/09-rules-and-statistics.md), [10](issues/10-settings-and-recovery.md), [11](issues/11-local-and-ai-handoff.md) |
| [13](issues/13-browser-and-performance.md) | 真实输入、发行组合与前后性能验收 | [12](issues/12-cross-site-consistency.md) |
| [14](issues/14-independent-review.md) | 独立复审规格、代码与验收证据 | [13](issues/13-browser-and-performance.md) |
| [15](issues/15-pr-and-local-release.md) | 提交、PR 与本地正式发行 | [14](issues/14-independent-review.md) |


## 依赖依据

- 01 的日计划真实写入与读回、02 的逆操作与列表恢复、03 的格内编辑恢复各自成套实施。04 的入口与导航无须等待样板，使用同一组件和路由约定。
- 05、06、11 复用 01 已验收的写入核实、目标业务日期和 Web 交接。05 将写入恢复扩到在编字段；06 复用 04 的窄屏壳。11 依赖 10 的设置安装与启动状态。
- 07、08 复用 02 验过的目标离屏、列表返回与焦点回退。07 同时依赖 04 的窄屏布局。09 依赖 04 的窄屏布局与 06 的业务日期、复盘及计划外定位口径。
- 10 复用 03 和 05 的中断保稿机制，并经 04 的设置入口及窄屏验收。12 等旅程切片完成后复核其交汇处；13、14、15 依次成链，先留正式验证证据，再复审，再交付正式候选。

## 逐行验收索引

每行以原覆盖表同一 ID 的前态、稳定态、异常和末列缺口为清单。这里给出显式的落点和责任工单。正式验收须对所有适用状态按「通过」「失败」「待验证」登记环境、证据和影响。第四步在工单 13 的逐行记录登记隔离浏览器、历史差异与实机缺口。 [工单 13 逐行结果](assets/acceptance/13/coverage.md) · [工单 14 独立复审](assets/acceptance/14/README.md)。WE01 的跳过描述由补测与现行 [设置工单](../settings-redesign/issues/08-welcome-settings-task.md)订正。真实触屏、VoiceOver、系统窗口、Finder 与真实客户端环境均单独登记。

| 行 | 验收范围 | 负责 | 关联 |
| --- | --- | --- | --- |
| SH01 | 首次、已引导、旧链接、降级及历史返回的路由与落点 | [04](issues/04-shell-and-narrow-layout.md) | — |
| SH02 | 窄屏导航、状态和长徽标、桌面及键盘顺序与触点 | [04](issues/04-shell-and-narrow-layout.md) | [09](issues/09-rules-and-statistics.md) |
| SH03 | 坏路径、坏参数、未来复盘、无对象的 HTTP 或 SPA 落点、返焦 | [04](issues/04-shell-and-narrow-layout.md) | — |
| SH04 | 有无缓存、同/新 PID、异常/不可用或降级并保当前编辑 | [10](issues/10-settings-and-recovery.md) | [03](issues/03-schedule-direct-edit.md), [05](issues/05-protect-in-progress-execution.md) |
| SH05 | 浮层入退、确认、错误/忙/待核实/撤销，焦点与提示到期 | [12](issues/12-cross-site-consistency.md) | [02](issues/02-goal-archive-undo.md), [04](issues/04-shell-and-narrow-layout.md), [07](issues/07-delete-and-return.md) |
| WE01 | 四项、焦点卡、待信任与等待读回；新空间同一客户端双项、旧引导记录 | [04](issues/04-shell-and-narrow-layout.md) | [10](issues/10-settings-and-recovery.md), [11](issues/11-local-and-ai-handoff.md) |
| WE02 | 配置/未配置或失败，作息保存后返回引导、开始使用和重进 | [04](issues/04-shell-and-narrow-layout.md) | [03](issues/03-schedule-direct-edit.md) |
| DY01 | 日期有效性、前后日/今天、时间轴与日期控件、任务返回 | [06](issues/06-day-views-and-history.md) | [04](issues/04-shell-and-narrow-layout.md) |
| DY02 | 新增/修改/移除、空时段、冲突/版本/待核实和列表留位 | [06](issues/06-day-views-and-history.md) | — |
| DY03 | 当日例外加入、移除/继承、历史只读、断线保稿和 DST | [06](issues/06-day-views-and-history.md) | [03](issues/03-schedule-direct-edit.md) |
| DY04 | 有/无草稿、差异、理由、修订、草稿更新和行内冲突 | [06](issues/06-day-views-and-history.md) | [04](issues/04-shell-and-narrow-layout.md) |
| DY05 | 发布/拒绝、真实确认、阻断、丢回执、版本和目的地焦点 | [01](issues/01-publish-and-time.md) | [06](issues/06-day-views-and-history.md) |
| DY06 | 打开、版本切换、失败重读及关闭返回原触发器 | [06](issues/06-day-views-and-history.md) | [01](issues/01-publish-and-time.md) |
| DY07 | 轴与两侧栏、仅计划外、过去/当日/未来、待核对与读回锚定 | [06](issues/06-day-views-and-history.md) | [01](issues/01-publish-and-time.md), [04](issues/04-shell-and-narrow-layout.md), [05](issues/05-protect-in-progress-execution.md) |
| DY08 | 复盘确认写一次、计时继续、后续可补录、状态只播一次 | [01](issues/01-publish-and-time.md) | [06](issues/06-day-views-and-history.md) |
| EX01 | 开始/切换/停止/跨日/修正、重锁、丢回执和唯一时段 | [01](issues/01-publish-and-time.md) | — |
| EX02 | 状态、进度、快捷反馈、任务完成的作用范围和可撤销性 | [05](issues/05-protect-in-progress-execution.md) | — |
| EX03 | 备注并发保稿、冲突裁决、处置意愿、补录时段与重叠 | [05](issues/05-protect-in-progress-execution.md) | — |
| EX04 | 记录/关联/跳转计划外活动、未保存与中断恢复 | [05](issues/05-protect-in-progress-execution.md) | [06](issues/06-day-views-and-history.md) |
| EX05 | 作废/恢复、危险预览/阻断及永久删除、统计和焦点 | [07](issues/07-delete-and-return.md) | [05](issues/05-protect-in-progress-execution.md), [09](issues/09-rules-and-statistics.md) |
| EX06 | 轮次安排/达标、跨入口定位、无资格与终态 | [06](issues/06-day-views-and-history.md) | [01](issues/01-publish-and-time.md), [08](issues/08-goals-tasks-and-review.md) |
| GO01 | 首个空态、筛选排序、非零滚动、快速筛选和返回视图 | [08](issues/08-goals-tasks-and-review.md) | [02](issues/02-goal-archive-undo.md) |
| GO02 | 详情属性、阶段里程碑定位、保稿及同字段/409/404 | [08](issues/08-goals-tasks-and-review.md) | — |
| GO03 | 成果证明增改撤回、达成/切换、依赖和长路线连续性 | [08](issues/08-goals-tasks-and-review.md) | — |
| GO04 | 关联任务分组/筛选、归属与依赖锁、返回与重锁 | [08](issues/08-goals-tasks-and-review.md) | — |
| GO05 | 状态、影响预览、真实确认、过期更新与取消后落点 | [08](issues/08-goals-tasks-and-review.md) | — |
| GO06 | 归档/取消及逆操作、离开详情、版本竞争与丢回执 | [02](issues/02-goal-archive-undo.md) | [08](issues/08-goals-tasks-and-review.md) |
| GO07 | 确认拒绝、效果及审核计数、过期与读回恢复 | [08](issues/08-goals-tasks-and-review.md) | [07](issues/07-delete-and-return.md), [09](issues/09-rules-and-statistics.md) |
| GO08 | 目标软删除、路线删除、跨窗口查询、预览过期与回落 | [07](issues/07-delete-and-return.md) | [08](issues/08-goals-tasks-and-review.md) |
| TA01 | 任务列表筛选/空态、开始状态变化、原条件与焦点 | [08](issues/08-goals-tasks-and-review.md) | [07](issues/07-delete-and-return.md) |
| TA02 | 新建、表单错误、成功查看及提示处理 | [08](issues/08-goals-tasks-and-review.md) | — |
| TA03 | 任务/子任务、编辑保稿、同字段与跨路由位置 | [08](issues/08-goals-tasks-and-review.md) | — |
| TA04 | 锁与重锁、任务状态/完成及归档恢复，区别执行状态 | [08](issues/08-goals-tasks-and-review.md) | [02](issues/02-goal-archive-undo.md) |
| TA05 | 当前归属、历史更正、待确认与统计读回、冻结事实 | [08](issues/08-goals-tasks-and-review.md) | — |
| TA06 | 阻断/预览/残留、危险焦点、真实成功返回、双视口严格图像 | [07](issues/07-delete-and-return.md) | [08](issues/08-goals-tasks-and-review.md) |
| TA07 | 执行历史/活动/复习跳转、缺数据/读取失败和位置 | [08](issues/08-goals-tasks-and-review.md) | — |
| HI01 | 历史分页、删除引用/长正文/失败、回原位置 | [08](issues/08-goals-tasks-and-review.md) | [07](issues/07-delete-and-return.md) |
| SC01 | 建议、基础模板、覆盖、草稿撤销和保存生效 | [03](issues/03-schedule-direct-edit.md) | [06](issues/06-day-views-and-history.md) |
| SC02 | 点拖/Shift/拆合/恢复整点、跨边界、取消和局部尺寸 | [03](issues/03-schedule-direct-edit.md) | — |
| SC03 | 拖放、滚轮与键盘混输、焦点、原生失捕获及减动态 | [03](issues/03-schedule-direct-edit.md) | — |
| SC04 | 已应用/格内值、真实断线/换 PID/新空间及待核实 | [03](issues/03-schedule-direct-edit.md) | — |
| SC05 | 标签颜色/状态、引用定位与并发及返回 | [10](issues/10-settings-and-recovery.md) | — |
| SC06 | 偏好、Switch、复习间隔、部分成功归并及冲突 | [10](issues/10-settings-and-recovery.md) | — |
| RU01 | 筛选/切换、窄屏及后台读回保持选项 | [09](issues/09-rules-and-statistics.md) | [04](issues/04-shell-and-narrow-layout.md) |
| RU02 | 正文、适用范围、停用恢复、同字段与授权 | [09](issues/09-rules-and-statistics.md) | — |
| RU03 | 规则确认/拒绝、预览重核、待核实、状态播报与焦点 | [09](issues/09-rules-and-statistics.md) | [08](issues/08-goals-tasks-and-review.md) |
| RU04 | 规划结论状态、分组/关联、对象删除或读取失败 | [09](issues/09-rules-and-statistics.md) | — |
| ST01 | 周期、日期、维度、范围、最新结果、空和零 | [09](issues/09-rules-and-statistics.md) | [04](issues/04-shell-and-narrow-layout.md) |
| ST02 | 计划内外、未归属、进行中和不完整周期口径、图表与偏移 | [09](issues/09-rules-and-statistics.md) | [06](issues/06-day-views-and-history.md) |
| SE01 | 四区块、锚点、窄屏断点、读取失败、用户接管和返回 | [10](issues/10-settings-and-recovery.md) | [04](issues/04-shell-and-narrow-layout.md) |
| SE02 | 时区/日界、受影响日期、保稿与丢回执 | [10](issues/10-settings-and-recovery.md) | — |
| SE03 | AI 目录检查、不同原因/详情、旧响应不覆盖新目录 | [10](issues/10-settings-and-recovery.md) | [11](issues/11-local-and-ai-handoff.md) |
| SE04 | 重装/部分成功/未知/待信任、实际客户端效果 | [10](issues/10-settings-and-recovery.md) | [11](issues/11-local-and-ai-handoff.md) |
| SE05 | 启动方式及异常配置、进程身份、日志、读回 | [10](issues/10-settings-and-recovery.md) | [11](issues/11-local-and-ai-handoff.md) |
| SE06 | 路径检查、确认/取消、更换或恢复空间和清理失败 | [10](issues/10-settings-and-recovery.md) | — |
| SE07 | 降级与重启、健康和新 PID、回原任务及防止跨空间续写 | [10](issues/10-settings-and-recovery.md) | — |
| LO01 | 启停状态、非受管、端口、超时、日志与退出码 | [11](issues/11-local-and-ai-handoff.md) | [10](issues/10-settings-and-recovery.md) |
| LO02 | Finder/终端定位工具、正式升级和配置保护 | [11](issues/11-local-and-ai-handoff.md) | — |
| LO03 | 浏览器、Finder、终端安装和受管配置及客户端读回 | [11](issues/11-local-and-ai-handoff.md) | [10](issues/10-settings-and-recovery.md) |
| LO04 | 真实客户端目标规划续接、授权、待确认与写入核实 | [11](issues/11-local-and-ai-handoff.md) | — |
| LO05 | 真实客户端草稿/复习流程、用户裁决与 Web 发布 | [11](issues/11-local-and-ai-handoff.md) | [01](issues/01-publish-and-time.md) |
| LO06 | stdio MCP 渠道与权限、状态/错误/幂等及正式联验 | [11](issues/11-local-and-ai-handoff.md) | [01](issues/01-publish-and-time.md) |
