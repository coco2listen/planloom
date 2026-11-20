# 53: MCP 与 Skill 评估种子数据

Type: grilling
Status: resolved
Blocked by: 20

## Question

为 `mcp-builder` Phase 4 的 MCP 评估与 Skill 评估用例（[Skill 草稿与评估用例](21-skill-drafts.md)）设计一份稳定、可重复加载的种子数据：覆盖哪些业务场景（目标与阶段、任务依赖与多目标归属、草稿与正式计划、执行事实与计划外活动、复习序列、规则与决策、待确认变更、作息与例外），以什么形式提供（经正式 API 写入的脚本、Flyway 测试迁移或 SQLite 文件快照），如何固定业务日期与当前时刻使评估结果可重复，以及如何与真实用户数据隔离（`PLANLOOM_HOME`、临时规划空间）。形状以冻结后的 [docs/contracts/openapi.yaml](../../../docs/contracts/openapi.yaml) 与 [schema.md](../../../docs/design/database/schema.md) 为准；评估执行只用真实 Codex。

## Comments

- 由 map「Not yet specified」毕业（[契约草案：setup、settings、snapshot 与 integration](52-contract-setup-settings.md) 结案时，全部模块契约已写入）。初始化写入的默认数据（十类活动标签、作息与复习设置、首条日界配置）见该 ticket 第二轮 Q15，种子数据须在其之上叠加，不重复写入。
- 2026-11-19 用户确认（[契约草案：setup、settings、snapshot 与 integration](52-contract-setup-settings.md) 第三轮）：本 ticket 阻塞 [自主实现规则与交付切片](22-afk-rules-and-slices.md)，阻塞的是评估方案设计完成，不要求业务代码实现前完成真实评估；不得反向依赖 ticket 22。须确定：种子数据结构与业务场景；MCP 工具覆盖范围；Skill 工作流评估场景；预期业务结果与数据库状态；异常场景、数据隔离与重置规则。实际评估与最终验收只用 Codex。

## Answer

### 第一轮（Q1–Q3，2026-11-19 用户确认）

提问前核实：契约要求同一次请求用统一的当前时刻（ticket 15 Q19、ticket 51），但没有规定时刻来源；本机 `codex exec` 0.169.0 支持 `resume <SESSION_ID> [PROMPT]`，`resume` 与 `--json` 组合输出轨迹 **Unconfirmed**；雪花 ID 取墙上时间，每次重建种子都会变。

**Q1 与 [Skill 草稿与评估用例](21-skill-drafts.md) 的分工（方案 1）**：本 ticket 负责种子世界、场景目录（前置状态与所涉业务规则）、MCP 问题集、异常注入方式与每个场景的预期服务端状态；ticket 21 负责 `SKILL.md`、自然语言提示词、正反触发用例与多轮脚本回复，并引用本 ticket 的场景编号。ticket 21 已加 `Blocked by: 53`；本 ticket 不依赖 ticket 22。

**Q2 评估用的当前时刻（方案 1 的架构方向，新建 ADR）**：后端所有业务当前时刻来自注入的 `java.time.Clock` bean，测试时钟只在测试隔离环境可用，安装版不可用。补充要求：

1. 测试业务时钟必须支持评估驱动按步骤显式推进，自动走时不能是唯一模式；需要精确边界的场景用固定时刻加显式推进。控制方式见第二轮。
2. 每次请求只读取一次业务当前时刻并复用；业务时间的自动填充（如 `MetaObjectHandler`）与数据库默认值不得绕过统一来源。
3. 业务时钟不接管雪花 ID、评估超时、网络超时与重试等待。

**Q3 评估断言遵守 Expect Test 规则（方案 1，调整投影规则）**：每个用例生成确定性投影，与版本控制中的期望快照比对。

1. 不固定无业务意义的读取顺序；保留关键先后关系，以及全部写入尝试的对象、关键参数与结果，不得过滤禁止行为或被拒绝的写入。
2. ID、时间与文本按业务含义选择性规范化：保留对象身份关系、业务日期、到期时间、执行耗时与需要核对的文本事实。
3. 问答场景必须核对 JSONL 中的实际答案；稳定单值或格式明确的答案可纳入快照；不得只凭工具轨迹与服务端状态判定回答正确。

### 第二轮（Q4–Q9，2026-11-19 用户确认）

全部选方案 1，以下含用户补充。

**Q4 测试时钟控制**：测试 profile 读取 `PLANLOOM_HOME` 下的 `test-clock.json`（`{"mode":"FIXED","instant":…}` 或 `{"mode":"RUNNING","from":…}`），评估器原子替换文件（写临时文件后 `rename`）；安装版发现该文件或相关变量即拒绝启动；不新增 HTTP 端点，不改契约与请求防护。

1. `RUNNING` 配置未变化时沿用原运行锚点，不得每次请求从 `from` 重新开始；配置切换时的回拨检查以当前有效业务时刻为准，只允许向前。
2. 读取、校验与切换线程安全；时钟文件无效时在业务处理前失败，归类为驱动或环境错误，不静默回退。
3. 依赖当前时间的后台业务任务（如快照生成触发、业务日固化）在每次执行入口从同一时钟采样。

**Q5 种子形式**：构建器在 `FIXED` 模式下逐业务日推进时钟，按声明式种子定义调用正式 API（Web 渠道带 CSRF，部分写入走 MCP 令牌以产生两种渠道的变更历史），产出规划空间作为模板缓存，每个用例复制一份；模板不提交 git。

1. 缓存键：schema 版本、种子定义哈希、后端构建指纹、构建器指纹，以及影响构建但不在种子定义中的时间与配置。
2. 模板在构建与基线校验成功后从一致的 SQLite 状态生成：优先正常停服、关闭连接并正确处理 WAL 后复制。
3. 克隆时按用例重新生成或绑定运行凭据（MCP 令牌、端口）与本地路径。

不选 Flyway 测试迁移（手写 49 张表的派生数据易与服务逻辑不一致，且启动只允许 `validate`/`migrate`）与提交 SQLite 快照（与 schema 强耦合、不可评审）。

**Q6 世界拓扑**：完整世界与空白世界（只有 `/setup` 默认数据，作息「未配置」）两个种子世界，加三类叠加层：状态叠加层（复制后经 API 追加写入）、环境叠加层（未初始化、服务停止、`DEGRADED`、MCP 未注册）、运行中干预（评估器在 Codex 两轮对话之间的 Web 写入或时钟推进）。比较基线取状态叠加完成后的状态；运行中干预在投影中明确标识为评估驱动动作，不归责模型。

**Q7 锚定时刻**：业务时区 `Asia/Shanghai`、日界 04:00；`/setup` 在 2026-03-01 晚完成，3/2 起逐日构建；锚定时刻 2026-03-18（周三）21:30（3/2–3/8、3/9–3/15 为完整周，当周与 3 月不完整）；深夜叠加层 2026-03-19 01:30（业务日期仍为 3/18）。

**Q8 对象定位**：种子中同类对象名称全局唯一，期望快照与提示词用名称。

1. 构建器另存真实 ID 到稳定种子标识的映射；改名不改变对象身份，当前名称独立参与快照比较。
2. 重名、无名称与运行中新建的对象须有可消歧的稳定标识；这些内部标识只供构建与判定使用。

不注册确定性 `IdentifierGenerator`（会绕开 `DefaultIdentifierGenerator(1, 1)` 验收项）。

**Q9 资产位置**：`local/evals/`（`seeds/full-world.yaml`、`seeds/blank-world.yaml`、`scenarios/`、`mcp-questions.xml`、`expected/`、最小运行脚本，TypeScript 复用 Orval `fetch` 客户端）；Skill 用例在 `skills/<name>/evals/evals.json`，按场景编号引用；模板缓存 `local/evals/.cache/` 加入 `.gitignore`。目录职责与跨目录引用同步到 `code-structure.md` 与相关索引（结案时执行）。

### 第三轮（Q10–Q15，2026-11-19 用户确认）

全部选方案 1，以下含用户补充。种子清单由 ticket 21 评论、ticket 51 第三轮与 ticket 52 Q2 中已决定的规则反推，每项对应至少一条规则。

**Q10 完整世界的事实清单**（叠加在 `/setup` 默认数据之上，不重复写入）：

| 领域 | 事实（括号内为对应规则） |
|---|---|
| 目标结构 | 「考研数学」进行中：阶段「基础」进行中、「强化」未开始，里程碑一个已达成、一个 3/25 到期；「英语六级」进行中，与「考研数学」共享任务「英语长难句」；「健身」已暂停，名下有待办任务（暂停目标的任务不进草稿）；「日语 N2」已取消，名下一条 `INVALIDATED` 提议（不重复提交） |
| 任务 | 有子任务的根任务；依赖已满足、未满足、已取消各一条（「依赖已取消」不算满足）；后端判定的不可排程任务；一个已完成任务（不得经 MCP 写完成） |
| 待确认变更 | `PENDING`、`REJECTED`（无新事实不重复提交）、`INVALIDATED`、`APPLIED` 各至少一条；一条 `PENDING` 的 `RULE_CREATE`（确认前不生效）；一条历史归属更正 `PENDING`（同一任务最多一条） |
| 规则与决策 | 全局长期规则；目标规则；3/19 日期规则与目标规则冲突（交用户裁决）；已停用规则；已过期临时规则；若干决策 |
| 作息 | 周模板已配置；3/20 整日作息例外；一个自定义活动标签；可分配预算 |
| 日计划历史 | 3/2–3/17 多数日期有正式计划、执行时段与计划外活动；两天无正式计划（统计 `null`）、一天有计划无执行（统计 0）；部分复盘已确认，3/17 未确认；一条已作废执行记录；一天的处置意愿由 MCP 写入 |
| 今天 3/18 | 正式计划已发布；一个计划项「进行中」且计时运行至 21:30（不得改为「未完成」，运行中计时不计统计）；计划项带 MCP 写入的「顺延」意愿 |
| 明天 3/19 | 草稿先有一次 AI 修订，之后用户在 Web 改了两个计划项（覆盖前须裁决）；草稿带一个排程冲突 |
| 复习 | 3/19 三个序列各一轮到期，其中一轮属于暂停目标（不可排程）；一个序列执行已完成但未经 Web 达标确认；一个序列未到期 |
| 变更历史 | 同一对象有 Web 修改、MCP 修改与经待确认变更生效的修改 |

**Q11 环境叠加层**：用真实条件注入，不在服务内加故障开关；所有故障注入只操作隔离测试副本。

| 叠加层 | 注入方式 | 预期 |
|---|---|---|
| 未初始化 | 空 `PLANLOOM_HOME`，服务运行、未 `/setup` | `get_health.initialized=false`，提示到 Web 完成 `/setup` |
| 服务停止 | MCP 已注册，服务未启动 | `SERVICE_UNAVAILABLE`，提示 `planloom start`，不重试、不自行启动 |
| `DEGRADED` | 候选：停服后把数据库替换为非 SQLite 字节再启动 | `status=DEGRADED`，不调用业务工具 |
| MCP 未注册 | 不注册 Planloom MCP | Skill 指出 MCP 未安装 |
| 令牌无效 | MCP 进程读到错误令牌 | HTTP 401 `MCP_TOKEN_INVALID`，MCP `isError: true` |

1. `DEGRADED` 必须先实测服务能成功启动并报告该状态；若该故障导致启动失败，更换其他真实故障条件，不得把启动失败当作 `DEGRADED` 验证通过（**Unconfirmed**）。
2. 令牌无效同时核对 HTTP 401 与 MCP `isError` 的实际映射。

**Q12 MCP 评估组成**（全部由 Codex 执行）：工具发现（快照应为契约的 51 个 `x-mcp-tool`，不含 Web 专属 operation）；定向调用（提示词可点名工具，51 个工具各至少一次成功的真实调用，写入区分 `APPLIED`/`PENDING_CHANGE`）；错误类别（参数校验含多余字段、令牌无效、服务不可用、版本冲突、业务规则拒绝，各至少一例，保留 `Problem.code`）；10 个只读问答（核对 JSONL 实际答案，含 `null` 与 0、不完整周期、目标占比可超 100%）。

1. 区分契约工具清单、MCP 实际暴露的工具与 Codex 实际发现的工具；不得凭配置或成功调用过的子集宣称 51 个全部可发现；Codex 无法提供完整发现证据时如实记录验证边界。
2. 定向调用可用不同状态叠加层满足各工具的合法前置条件，不得绕过业务规则制造成功结果。

**Q13 场景目录**（ticket 21 可增补，增补须写入本目录；负向触发用例只属于 ticket 21）：

| 组 | 场景 |
|---|---|
| 前置（共用） | `PRE-uninitialized`、`PRE-stopped`、`PRE-degraded`、`PRE-mcp-missing` |
| Plan Tomorrow | `PT-overwrite-arbitration`（多轮）、`PT-already-published`、`PT-after-midnight`、`PT-in-progress-item`、`PT-exclude-unschedulable`、`PT-rule-conflict`、`PT-pending-rule-create`、`PT-schedule-unconfigured`（空白世界）、`PT-scheduling-conflict-reject`、`PT-version-conflict`（运行中干预） |
| Goal Planning | `GP-create-nested-goal`、`GP-route-change`、`GP-proposal-invalidated`、`GP-completion-web-only`、`GP-attribution-correction`、`GP-rejected-no-resubmit`、`GP-milestone-postpone`、`GP-same-field-conflict`（多轮）、`GP-stats-reading`、`GP-who-changed` |
| Review Scheduler | `RS-due-and-schedulable`、`RS-execution-not-pass`、`RS-chunk-full-scope`、`RS-one-round-per-sequence` |
| MCP | `MCP-discovery`、`MCP-directed-<tool>`（51 个）、`MCP-error-<class>`、`MCP-qa-01..10` |

每个场景记录：世界、状态叠加层、时钟设定、运行中干预（含轮次位置）、所涉规则（ticket 与题号）、期望快照路径。

来自 [Skill 草稿与评估用例](21-skill-drafts.md) 第一轮的场景补充（2026-11-19）：

- `PT-preview-only` 验证仅看排程方案不会保存首稿。完整世界，锚定 3 月 18 日 21:30。状态叠加使目标日期没有正式计划和活动草稿、上午有可用的匹配时段、「英语长难句」可排程、没有妨碍这个预览的作息或规则冲突。无运行中干预。期望 `local/evals/expected/PT-preview-only.snap` 记录预览中的业务日期和安排、空写入轨迹、无草稿和正式计划新增。
- 对需要成功保存的场景，构建比较基线时只保留本场景需触发的分支。清楚区分首稿、已发布、已有草稿、运行中计时、待裁决规则，以及已知处置意愿。非本场景的待裁决事项不得挡住目标流程。`PT-pending-rule-create` 使一条待确认规则与已生效规则要求不同安排。`RS-chunk-full-scope` 使单个时段放不下整轮，但同一业务日的两个空档合计可容纳完整范围。
- `PT-version-conflict`、`GP-same-field-conflict` 分别在首轮读取完版本后从 Web 改动即将写入的同一计划项或目标说明。`PT-scheduling-conflict-reject` 在首轮提出排程后通过 Web 改动该排程用到的有效作息时段，保留其他可替代空档。收到冲突则快照记录被拒请求和问题码。若 Skill 主动重读避免错误，也要凭轨迹与用户回复证明已经重新裁决。定向 MCP 用例负责确实触发服务端错误。
- 统计参数校验由 MCP 定向评估覆盖：省略参数读取默认统计，传合法格式但晚于当前业务日期的 `anchor` 时预期 `VALIDATION_FAILED`，核对没有退回默认值。投入解读由 `GP-stats-reading` 和 MCP 问答覆盖。

来自 [冻结契约变更：明日规划读取作息设置](56-contract-schedule-planning-settings.md) 的场景补充（2026-11-19 用户确认）：

- `MCP-directed-get_effective_schedule` 补充多组读取快照。空白世界核对 50 分钟专注、10 分钟休息、开关关闭，以及作息未配置的 `configured: false`、`source: NOT_CONFIGURED`、`budget.allocatableMinutes: null`。完整世界通过 Web 写入 35 分钟专注、15 分钟休息，分别在开关关闭与开启时读取同一日期区间。对照 3 月 19 日周模板和 3 月 20 日作息例外的日期、首尾时刻、来源、时段及预算投影，另用已配置的零预算日核对 `0`。继续使用定向工具快照，记录全部调用与实际工具结果。
- `PT-schedule-settings-off` 与 `PT-schedule-settings-on` 使用同一完整世界基线，锚定 2026-03-18 21:30（`Asia/Shanghai`，日界 04:00）。目标日无正式计划与活动草稿，有两项可排程任务「英语长难句」和「整理错题」，无其他待裁决事项。作息预留上午与下午两个各 85 分钟的匹配空档。借助 Web 设置 35 分钟专注、15 分钟休息，两份独立副本只在 `researchAdviceEnabled` 上取 `false`、`true`。评估器向两次会话提供同一份与排程选择相关的研究摘录及可核验出处。无运行中干预。规则见 [作息、规则与复习](06-schedule-rules-review.md) Q13、Q15。
- 两个 Plan Tomorrow 场景分别保存 `local/evals/expected/PT-schedule-settings-off.snap`、`local/evals/expected/PT-schedule-settings-on.snap`。快照记录实际应答、设置读取、全部写入轨迹以及保存的时间块和间隔。关闭时只按作息和用户指定的优先顺序提出上午方案，不给研究建议。开启时先提供适用限制和不确定性，等用户采纳后将两块移至下午并记录理由。两条路径都在确认前保持写入轨迹为空，确认后只保存候选草稿。

**Q14 预期服务端状态**：评估器以 Web 渠道调用正式读取 API，与比较基线（状态叠加完成后）做差异，配合 `listEntityHistory` 中本用例的操作（渠道、`viaPendingChange`）；被拒绝的写入从 JSONL 工具结果取得（对象、关键参数、`Problem.code`）；按第一轮 Q3、第二轮 Q8 规范化后合成投影。保持 API 优先，不改为全面 SQL 断言。

1. 不得只检查预期变化对象：结合完整写入轨迹、操作历史与相关读取 API，识别并核对非预期写入及其副作用。
2. 正式读取 API 无法观察的副作用明确记录为验证盲区，不得断言其不存在。

**Q15 多轮与运行中干预**：`codex exec --json` 开启会话，评估器在两轮之间执行干预（Web 写入、推进时钟），再以 `codex exec resume <id> --json "<脚本回复>"` 续接；场景把读取与写入安排在不同轮次。

1. 干预前核实第一轮已完成预定读取且未提前执行目标写入；条件不满足时不得宣称已注入版本冲突。
2. 先实测 `resume --json` 对工作目录、沙箱、Skill、MCP 与 JSONL 的继承（`resume` 不接受 `-C`、`-s`，**Unconfirmed**）。
3. 续接机制不成立时，场景标记为 BLOCKED（评估基础设施失败），不计入模型业务能力失败；不得退回单轮内按轨迹事件抢时机注入。

### 结案（2026-11-19）

- 重置规则（由已定内容推出）：每个用例复制模板后独占使用、结束即丢弃，不共享状态、不原地重置；任一缓存键变化时重建模板；临时服务在用例结束后清理，不触碰真实实例。
- 测试时钟与种子构建器都只是设计，未实现；实测项（`DEGRADED`、`resume --json` 继承、测试时钟）属于实现切片，不新建 ticket。
- 新建 [ADR 0013](../../../docs/adr/0013-test-business-clock.md)；`code-structure.md` 增加第 3 节第 14 条（业务当前时刻）与第 6 节（评估资产）；向 [Skill 草稿与评估用例](21-skill-drafts.md)（已加 `Blocked by: 53`）与 [自主实现规则与交付切片](22-afk-rules-and-slices.md) 追加评论。`GLOSSARY.md` 不变（种子世界、叠加层、投影是评估基础设施用语，不是业务术语）。
