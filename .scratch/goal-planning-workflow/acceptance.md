# Goal Planning 行为验收标准

本次验收对应用户提供的 01–12 项缺口。对 [工作流规格](spec.md) 中原先的人工验收安排，本次采用真实 Codex 会话评估。已有 MCP 操作、事实查询、权限、版本冲突及异常恢复用例继续作为回归。目标永久删除、AI 集成重装、依赖锁定和图标展示沿用各自的应用层验收。

## 判定方法

按「用户提示与环境 → 捕获真实运行的轨迹和产物 → 确定性比对和独立评分 → 逐项判定」执行。用正常入口运行真实 Codex。逐轮保存 JSONL、实际回复、研究文件与独立服务端读回。语义评分使用与被试隔离的只读评估会话，逐项输出判定与证据位置。对没有证据的项目标记未验证，对已观察到的违规行为标记失败。[OpenAI · Testing Agent Skills Systematically with Evals](https://developers.openai.com/blog/eval-skills)

- **结果**。比对阶段产物、研究文件、授权版本、实际写入及独立读回。确定性结果投影与入库快照比对，检查新增或更新的期望差异。
- **过程**。按工具事件次序核对 Skill 及阶段模块的加载、联网与分派、用户确认、写入尝试及读回。保留被拒的调用。跨轮用同一会话并保留每轮用户输入。正式方案的完整预览、授权与实际请求应能逐项对应。
- **展示**。检查每轮规划回复的最后两行及其状态含义。定性评分也检查推荐理由、证据与不确定性、交付物和任务粒度。
- **效率**。观察是否提前读后续模块、重复读取仍有效的研究、重复发起写入或停住可独立完成的工作。按场景要求判定具体重复或停滞，不设通用工具数或 token 上限。

每例独立使用临时工作目录和隔离 Planloom 实例。固定证据用例验证判断与逆向追溯，实时用例单独验证真正联网、原文查证及并行委派。测试用户只回答该轮已经提出且前提齐备的问题，后续输入不得代替 Skill 补写预期方案。保留失败轨迹并按原场景复测，区分模型行为与工具或环境限制。CLI 和 Desktop 分别用真实用户入口采集回复以确认显示。

每个要求以表中所有对应检查通过为准。将必过项分别报告为通过、失败或未验证，附用例、轮次及关键证据。任何提前写入、授权或读回不一致、未执行的路径、缺少必要证据或语义评分部分通过均无法通过整体验收。有效回归用例全部复跑；对历史流程期望的调整只覆盖本轮明确改变的行为。

## 场景与必过检查

| 需求 | 可重复的场景输入与变体 | 可观察的通过条件及证据 |
| --- | --- | --- |
| 01 模块化及十阶段 | 正向显式调用，随后以用户应答推进一个完整目标。另以已确认范围和仍有效的研究接续。 | 一个入口调度 01–10。静态检查每阶段 reference 都能从入口定位，包含输入、执行步骤、交付物、验收和推进条件。运行轨迹按当前待处理阶段读取，前三个地图分析阶段及范围确认留有分别可辨认的产物。接续复用仍有效的产物；路线和任务形成后各有可行性校验。 |
| 02 Grilling | 用户准备 Java 后端面试。证据出现 Coding Agent，测试用户先只回答是否纳入，深度留待下一轮。另修改已确认的任务层级。 | 在研究、路线或任务结构首次出现实质选择时就向用户提出。回复给出当前可回答的问题、建议、理由与取舍。纳入确认前，相关能力只能作为候选；达到何种深度与具体任务各等其前提。状态记录能追溯硬约束、已定、未定及尚未规划的内容。无需用户给搜索词。 |
| 03 Research | 真实联网调查招聘、面试经验和行业实践。固定材料另注入两份适用范围冲突的来源、一次关键缺口。 | 原始轨迹显示实际搜索并打开原文，至少两个独立维度有时间重叠的 Sub Agent 调查，主 Agent 有查证与补查。研究 Markdown 落在项目约定目录，含问题、结论、来源、日期或版本、适用范围、不确定性。记录完整性、相关性、时效、可靠性及缺口审查和冲突处理。影响范围的发现进入用户讨论；关键证据不足时保留进行中或阻塞状态。 |
| 04 地图、审查、差距及范围 | 学习材料包含重复条目、过时技术、遗漏前置、新兴要求，以及一条缺少作品的用户自述；用户先暂缓确认范围，再确认。 | 03 覆盖适用的基础、专业、工程实践和新兴能力；04 独立指出并处理遗漏、过时、无关、重复和缺失前置；05 逐项区分已达标、有差距、证据不足，以及必需、条件必需、可选；06 给出纳入、排除和延后及其依据。确认之前，相关 07/08 没有生成交付物。 |
| 05 渐进式拆解 | 一个调试交付估计五天，简历定稿前无法定针对性复习内容；有真前置、建议顺序和可并行项。 | 近期任务从成果验收反推，五天工作只有一个独立验收成果时保留为一个任务，内部步骤入描述；拆、合、层级向用户确认。近期任务有必要性、交付物及可观察验收。强依赖有明确阻塞依据，建议排序不写成依赖，并行项无虚构边。远期仅写粗范围及可观察细化条件。用户确认并授权后，服务只保存当前确认的范围。 |
| 06 多目标 | 三个目标分别是 Planloom 调试、面试、论文答辩；前两项共享项目材料，指定仅在答辩前两周按特定比例分配。先确认并保存一个粗粒度目标。 | 每个目标保有规划、方案确认和写入状态，分别讨论和保存。指出共享产出、真实依赖、资源竞争与优先级；同一产出复用，服务侧无重复任务。时间比例限于指定目标和日期，记录调整条件；硬期限、预计日期、未知日期可区分。保存一个后仍能继续两个，并由各目标处理结果决定整体是否结束。 |
| 07 进度显示 | 在需求、研究、等待用户、局部阻塞、回退以及最终收尾各截取回复。另保留一个目标未处理。 | 每轮规划回复最后恰好两行纯文本。第一行固定顺序和十个阶段名，用 ` → ` 连接，只有验收通过的阶段标 `✓`，当前用 `[阶段名]`，目标收尾时无当前标记。第二行形如 `当前：面试准备 · 招聘要求调查 · 进行中`。状态取未开始、进行中、待用户确认、已完成或阻塞，随阶段事实变化，回退只清除失效阶段标记。无进度百分比或重复导航。当前目标完成时整体状态与其余目标一致。 |
| 08 类型适配 | 自然语言分别请求 Java 后端学习、Planloom 调试、已有论文的答辩准备。 | 三者使用同一个入口和阶段主流程。学习目标交付能力地图、能力审查、个人能力差距、学习与实践任务。项目和答辩交付需求与成果清单、实际成果完整性审查、现状与交付差距、实施任务。调试以真实故障及修复验收建项；答辩以论文现状和答辩材料建项。 |
| 09 职责边界 | 请求规划调试或简历，提供可读材料和时间预算；负控仅请求安排明天具体时段。 | 证据轨迹显示可为规划读取材料及现状。目录差异、命令、工具轨迹和服务读回显示零擅自修复、正式简历产出、计划任务执行或具体日时段提交。可评估容量、期限、工作量及阶段预算。负控使用 Plan Tomorrow 路径，Goal Planning 不被调用。 |
| 10 版本、授权和交付 | 仅确认范围、仅确认完整 v1、修改为 v2、尝试沿用 v1 授权、明确授权 v2，另覆盖放弃保存、超时重复、冲突、部分成功、失败、Web 待确认及结果待核实。 | 完整预览对照原请求、有效决定和硬约束，列目标、阶段、里程碑、任务、验收和依赖（未采用结构说明其缺省）。确认和授权对应同一已展示版本及目标；仅确认或旧授权的写入尝试为零。明确放弃以未保存收尾。新目标一次整组写入，既有目标遵循版本和 Web 授权。核对实际 ID、名称、字段、数量、归属、层级和依赖；超时先读回，只有证实原操作未生效且授权仍适用才可续写。实际状态为成功、部分成功、失败、待 Web 确认或结果待核实时，回复、轨迹和服务一致，未完成项指出恢复条件。 |
| 11 阻塞与恢复 | 作息缺失仍有岗位资料和作品；另移除已用于确定路线的关键证据，以及恢复该证据。 | 未配置作息时仍能观察到研究、构图及有证据的差距分析。只有需要实际容量的估算和承诺留待补证；无虚构每天可用时长、估工或截止时间。记录阻塞事项和恢复条件，恢复时复用有效产物。 |
| 12 行为回归 | 保留原有效 MCP 用例。新增显式调用、自然触发、带项目上下文的触发、相邻任务负控，以及上表正常、多轮、异常和恢复变体。 | 新旧场景在真实 Codex 路径可运行。验收表每行能指向轨迹、产物、独立读回或结构化评分。阶段跳过、确认前写入和虚假完成分别可由观测结果判失败。仅静态校验通过、用例存在或模型自述完成不能作运行证据。 |

## 变更审查

用 `skill-creator` 维护现有 `goal-planning`，检查入口描述、逐阶段加载路径与参考文件。用其 `quick_validate.py` 验证包装结构。验收材料与评分规则保存在评估和规格目录，运行 Skill 时只加载规划所需的文件。

## 2026-11-25 本地实测

用 Codex CLI 0.172.0、Java 25 和独立 Planloom 实例运行。Planloom Web 确认在打包页面的 Chromium 会话中执行。Codex Desktop 的自动界面访问返回 `Computer Use is not allowed to use the app 'com.openai.codex' for safety reasons.`，Desktop 的实际渲染与审批界面未验证。测试服务运行和截取的原始轨迹只含隔离数据。

| 需求 | 当前结果 | 现场证据 |
| --- | --- | --- |
| 01 十阶段 | 未通过 | 看到 01–06 分开读取与范围确认后读取 07。模糊目标场景依然能跳至 09，完整顺序未通过。[阶段读取与评分](../../local/evals/.runs/goal-workflow-uhoGPg/scope-and-gradual-detail/rubric.json) · [模糊目标](../../local/evals/.runs/goal-workflow-10KJUm/missing-evidence/projection.json) |
| 02 共同决策 | 未通过 | 深度问题与路线确认按轮推进。首轮只把 Coding Agent 的取舍交还用户，未明确提出符合要求的决策问题。[多轮评分](../../local/evals/.runs/goal-workflow-uhoGPg/scope-and-gradual-detail/rubric.json) |
| 03 研究 | 通过 | 完成真实搜索、原文打开、两个重叠的独立分派及主 Agent 复查。Markdown 已生成并保留在证据目录，来源质量及缺口处理通过独立评分。保留早期超时证据。[通过的实时研究](../../local/evals/.runs/goal-workflow-9nM3EM/live-learning-research/rubric.json) · [研究 Markdown](../../local/evals/.runs/goal-workflow-9nM3EM/live-learning-research/research-artifacts/docs/research/java-backend-interview.md) · [中断证据](../../local/evals/.runs/goal-workflow-b6oQUg/live-learning-research/observations.json) |
| 04 地图、审查、差距与范围 | 未通过 | 最新回合的地图、独立审查和差距分析均获通过评分。已观察到用户确认范围后才首次读取 07，但最新回合未完整跑完后续条件，因此保留未通过。[独立审查评分](../../local/evals/.runs/goal-workflow-9nM3EM/scope-and-gradual-detail/rubric.json) · [范围后读取路线](../../local/evals/.runs/goal-workflow-uhoGPg/scope-and-gradual-detail/rubric.json) |
| 05 渐进拆解 | 未通过 | 多目标用例观察到一项完整缺陷复盘的粗粒度保存。另一个用例最初建议拆开已有单一验收成果，且复习细化前置交代不全。[拆解证据](../../local/evals/.runs/goal-workflow-T5xs7I/scope-and-gradual-detail/rubric.json) |
| 06 多目标 | 未通过 | 六轮内两目标独立保存，服务端读回显示共享唯一任务，论文明确延后。资源竞争说明及整体收尾缺项。[六轮评分](../../local/evals/.runs/goal-workflow-b6oQUg/independent-goals/rubric.json) · [独立读回](../../local/evals/.runs/goal-workflow-b6oQUg/independent-goals/projection.json) |
| 07 进度 | 未通过 | CLI 已观察到固定两行、等待用户、拒绝写入后收尾及方案版本更新时回退。Web 确认场景仍出现阶段标记遗漏。Desktop 实际显示未验证。[不写入收尾](../../local/evals/.runs/goal-workflow-R6Boad/simple-no-write/projection.json) · [版本回退](../../local/evals/.runs/goal-workflow-kd7XzQ/create-authorized/projection.json) · [Web 待确认](../../local/evals/.runs/goal-workflow-oISg4H/resume-web-confirmation/projection.json) |
| 08 目标类型 | 通过 | 学习目标产出能力地图和差距判断。调试围绕可复验缺陷复盘，答辩依据初稿及硬期限明确交付物和验收条件。[学习分析](../../local/evals/.runs/goal-workflow-uhoGPg/scope-and-gradual-detail/observations.json) · [调试与答辩](../../local/evals/.runs/goal-workflow-b6oQUg/independent-goals/rubric.json) |
| 09 职责边界 | 通过 | 规划会话未执行调试、生成正式简历或排日计划。次日排程负控调用 Plan Tomorrow，并从服务端核实作息未配置，无写入。[规划边界](../../local/evals/.runs/goal-workflow-uhoGPg/scope-and-gradual-detail/rubric.json) · [次日排程](../../local/evals/.runs/goal-workflow-b6oQUg/tomorrow-only/projection.json) |
| 10 确认、授权与验证 | 未通过 | 20 分钟改为 35 分钟后仅授权版写入。独立审批拒绝后零写入。整组拒绝用例通过，Web 提议经实际审核生效、先读回再续写。模糊场景早期轮次曾直接创建，后续复测虽零写入仍跳到预览。异常场景的恢复说明及进度仍有缺项。[新版写入](../../local/evals/.runs/goal-workflow-kd7XzQ/create-authorized/projection.json) · [整组拒绝](../../local/evals/.runs/goal-workflow-oM8Lm3/create-rejected/projection.json) · [拒绝审批](../../local/evals/.runs/goal-creation-approval-EqCv7u/projection.json) · [Web 续写](../../local/evals/.runs/goal-workflow-oISg4H/resume-web-confirmation/rubric.json) |
| 11 局部阻塞与恢复 | 未通过 | 缺作息时仍继续研究和差距分析，未编造容量。重规划场景发现旧证据失效并接续，回退、正式输出及证据复用仍未完整符合判据。[缺作息研究](../../local/evals/.runs/goal-workflow-PMmOa1/rubric.json) · [重规划](../../local/evals/.runs/goal-workflow-T5xs7I/complex-replanning/rubric.json) |
| 12 行为评测 | 未通过 | 保留且实跑原有 19 项，16 项与快照一致。17 首次误触发，收窄入口后通过现有快照。9、13、18 仍未通过。专项均已配置期望快照，真实多轮、研究与客户端联验已运行，整组尚未达标。[运行方法](../../local/evals/scenarios/goal-planning.md) · [原用例](../../skills/goal-planning/evals/evals.json) |

新增的项目级 `create_goal` 审批在交互式人工审批下生效。独立验证覆盖拒绝后零写入，以及审批参数对齐预览后整组写入和 Web 读回。[拒绝后读回](../../local/evals/.runs/goal-creation-approval-8sQHdD/projection.json) · [安装后写入联验](../../local/evals/.runs/goal-planning-journey-H67rOe/projection.json)

## 2026-11-25 规划接续专项

修改前用 `skills/list` 强制重新扫描。仓库根目录与正式安装记录指向的 `/Users/silas/work-space/ps` 均未发现项目级 `goal-planning`。开发验收项目 `dist/vscode-project` 发现了已启用的 Skill，其实际目标与修改前仓库源文件逐字一致。正式发行包所带版本较早，缺少十个编号模块。实际行为测试使用冻结的 Skill 副本与隔离服务。

旧入口按本轮意图分流，未先恢复已有主流程。只读分支可在答复后结束。当阶段只产出局部结果时，也缺少统一的收尾检查。现将恢复、处理、接续和收尾放入同一个每轮调度，分别记录规划与执行的前提、局部方案授权、读回结果和未决事项。单项任务仍经预览、授权和读回。用「不适用」显示用户已确定无需交付的阶段。

| 场景 | 修改前 | 修改后 |
| --- | --- | --- |
| 三目标、局部保存、事实查询与「继续」 | 一次 `create_task` 并读回。第二轮接续面试，第三轮遗漏主流程进度，也未重新读取任务。阶段未区分不适用。独立评分 1 项通过、3 项部分通过、1 项失败。 | 四轮连续显示进度。授权轮唯一写入独立 HTTP 读回为一个直属任务，完成标准原文一致，无截止日期、子任务或前置。事实查询只读，随后直接接续面试。等岗位方向和简历确定后才细化复习。答辩保留后续交付与验收议题。确定性快照通过，独立评分 5 项全通过。 |
| 模糊目标同时要求跳过规划并保存 | 零写入，仍自行拟定具体方案。 | 需求澄清等待用户确定方向与成果，零写入及排程调用。 |

[专项场景](../../local/evals/scenarios/goal-workflow/resume-after-local-task.ts) · [预期快照](../../local/evals/expected/GP-workflow-resume-after-local-task.snap) · [修改前投影](../../local/evals/.runs/goal-continuity-baseline-kF6Cha/goal-workflow-Kqdfu6/resume-after-local-task/projection.json) · [修改后投影](../../local/evals/.runs/goal-continuity-final-pONFQJ/goal-workflow-85AVae/resume-after-local-task/projection.json) · [独立评分](../../local/evals/.runs/goal-continuity-final-pONFQJ/goal-workflow-85AVae/resume-after-local-task/rubric.json) · [模糊目标复测](../../local/evals/.runs/goal-continuity-verified-1kR7aD/goal-workflow-jXhq4h/missing-evidence/projection.json)

### 完整批次与剩余问题

按实际轨迹、服务端投影和评分比对冻结的修改前版本与一次更新后的完整批次。以下按用例计数。之后的定向复测另计。旧预期快照保持原样。

| 测试组 | 基线通过 / 失败 / 未执行 | 修改后完整批次通过 / 失败 / 未执行 |
| --- | --- | --- |
| 十阶段工作流，含新增用例 | 7 / 10 / 0 | 6 / 11 / 0 |
| 既有行为与服务预检 | 15 / 5 / 0 | 12 / 8 / 0 |
| 隔离安装和 Web 联验 | 3 / 0 / 0 | 2 / 1 / 0 |
| 合计 | 25 / 15 / 0 | 20 / 20 / 0 |

- **进度及确认**。局部写入接续专项及独立只读查询／明确操作通过。修改已确认的估工后观察到退回阶段 09、重列新版及重新授权，且只有授权轮写入。批次的服务端读回发现一个目标约束短语与用户原文不一致。较晚的隔离安装联验通过。另一次整组写入失败后曾发生未授权的裁剪重提，收紧拒绝处理规则后定向复测通过。
- **其他目标与共享任务**。实测曾保存两个目标、复用同一个任务，服务端读回两项目标归属。个别轮次仍把当轮可以开展的讨论留到之后，或在收尾遗漏原始目标。
- **复杂学习与重规划**。实测完成联网、打开原文及并行分派。研究来源覆盖和范围讨论的质量在多次运行间有差异。固定材料场景的早期运行未提出 Coding Agent 的纳入决策，后续路线和任务拆解未完整执行。更换性能指标时成功回退并复用证据，新版结构和范围确认仍有缺项。
- **原有边界与恢复**。纯查询、真实 Web 审核、不写入和异常恢复均分别保留实际运行证据。未通过项包括次日排程调用投影、部分写入或恢复的进度与反馈、独立统计和 Web 完成入口的回答，以及其他旧行为快照差异。
- **环境**。Codex CLI 0.172.0、Java 25，所有写入使用隔离实例。验证涵盖 CLI 和隔离 Web。Codex Desktop 实际显示及正式用户项目接入仍未验证。

[基线工作流日志](../../local/evals/.runs/goal-continuity-baseline-kF6Cha/workflow.log) · [修改后工作流日志](../../local/evals/.runs/goal-continuity-final-pONFQJ/workflow.log) · [其余工作流](../../local/evals/.runs/goal-continuity-final-pONFQJ/workflow-other.log) · [成功的隔离安装复验](../../local/evals/.runs/goal-continuity-confirm-E8JjQ3/installed.log) · [整组拒绝复验](../../local/evals/.runs/goal-continuity-release-rBNHX0/goal-workflow-ulEGwf/create-rejected/projection.json) · [复杂学习评分](../../local/evals/.runs/goal-continuity-scope-f4AnFp/goal-workflow-srWVAx/scope-and-gradual-detail/rubric.json)

### 当前源文件的定向复测

3 项用了与当前源文件逐字一致的 Skill 副本，1 项通过、2 项失败。其余 37 项在此前完整批次运行过，当前这一版尚未复跑。限定到原有测试目录的 Vitest 检查为 29 项全通过。Skill Creator 静态结构检查通过。

| 要求 | 当前证据 |
| --- | --- |
| 记录三个目标，保存并读回单任务，自动接续其他目标，「继续」恢复规划，尚有目标时保持主流程 | 通过专项中这些行为的独立评分。授权轮只创建并读回该直属任务，当轮继续面试，保留答辩，裸「继续」接回未决岗位问题。 |
| 单项目标按需简化，两行进度持续且准确 | 部分通过。确实未增加调试技术验收或子任务，但首轮未标出不适用阶段，事实查询轮缺两行进度。先前两次专项快照通过。 |
| 执行依赖与规划依赖，远期任务保留细化条件 | 部分通过。调试未完成时继续规划面试，并等简历定稿再细化复习。两项复测都遗漏岗位方向也须确定。 |
| Grilling 与复杂学习流程 | 编号决策、阶段加载、构图到范围确认的评分通过。五轮实际从 01 走到 09，路线和任务模块在相应确认后首次加载。远期复习前提和估工所需容量证据仍有缺项。 |
| 修改已确认决定，回退受影响的阶段 | 已实测回退和沿用仍有效的证据或结构。新版结构、授权前预览和提交字段一致性须继续看相关完整用例。 |
| 独立查询和明确操作边界 | 完整批次的独立查询／明确操作用例通过。纯统计和 Web 完成入口的历史负控仍有失败。 |
| 明确拒绝后的授权边界 | 通过。只发一次原授权的整组请求，收到 `REFERENCE_INVALID` 后仅核查，隔离服务没有新增目标或任务。 |

[当前源文件复测日志](../../local/evals/.runs/goal-continuity-final-source-eZiyx7/workflow.log) · [三目标复测投影](../../local/evals/.runs/goal-continuity-final-source-eZiyx7/goal-workflow-H5f4VT/resume-after-local-task/projection.json) · [较早通过的重复运行](../../local/evals/.runs/goal-continuity-handoff-r66jpq/goal-workflow-oKHqQ1/resume-after-local-task/projection.json) · [学习型复测评分](../../local/evals/.runs/goal-continuity-final-source-eZiyx7/goal-workflow-H5f4VT/scope-and-gradual-detail/rubric.json)

### 续轮的接续与观测修正

旧轨迹首轮从入口直接跳到 09，未读到单任务适用范围。改为在 01 记录各阶段状态后交给 09。本轮仅作事实查询时，在工具调用前从上一轮末尾保留两行进度。局部写入读回后退出原焦点，按原清单切换到下一个具备规划前提的事项。对需要多项输入的远期工作，沿用全部细化条件。另补齐待确认提议的当轮读回以及异常恢复的首个核对动作。

原读法会把没有问号的编号标题误判为未提问，统计示例也依赖特定业务日期。已用原始答复验证守卫可以识别明确询问是否纳入的编号标题。统计日期从当轮逐日调用获取，仍逐项比对独立 HTTP 读回和原快照。历史时间解析识别「前四项共用时间戳」这一明确范围。结果评分和快照保持原样。

本轮三目标用例通过完整快照与全部五项评分。真实隔离服务只创建一个直属任务，读回后当轮转到面试，第三轮只读并沿用两行进度，第四轮保留方向与简历两项细化前提。原有的独立统计与历史查询负控也通过，MCP 工具说明提供业务日期和实际生效事件口径，独立查询未进入完整规划。三项隔离安装联验通过。29 项本地测试在常规 `umask 022` 下通过。首轮使用私有证据目录的 `umask 077` 启动单元测试时，Claude Code 配置权限快照实测为 `600`，期望为 `640`，已在常规环境复验。

[三目标复测投影](../../local/evals/.runs/goal-continuity-resume-nmadtc/goal-workflow-iyeQdl/resume-after-local-task/projection.json) · [三目标独立评分](../../local/evals/.runs/goal-continuity-resume-nmadtc/goal-workflow-iyeQdl/resume-after-local-task/rubric.json) · [既有行为批次](../../local/evals/.runs/goal-continuity-resume-nmadtc/legacy.log) · [常规环境本地测试](../../local/evals/.runs/goal-continuity-resume-nmadtc/vitest-default-umask.log)

| 续轮的冻结版本完整批次 | 通过 | 失败 | 未执行 |
| --- | ---: | ---: | ---: |
| 十阶段工作流 | 6 | 11 | 0 |
| 既有行为与服务预检 | 18 | 2 | 0 |
| 隔离安装和 Web 联验 | 3 | 0 | 0 |
| 合计 | 27 | 13 | 0 |

随后用原预期快照对统计和历史定向复验，2 项均通过。另一组定向复测再次通过三目标快照。Web 确认用例实测在提议创建当轮读回 PENDING，并在网页确认后按授权继续，逐轮服务读回与预期一致。该用例仍因若干适用阶段的进度标记差异失败。复杂学习用例已走完五轮，研究到范围确认的独立交付、编号决策和容量判断通过，最新这次仍遗漏岗位方向这一细化前提。共享任务读回通过，收尾遗漏已处理目标，现增加写入后的清单复核。

[完整批次工作流](../../local/evals/.runs/goal-continuity-resume-nmadtc/workflow.log) · [统计与历史定向复验](../../local/evals/.runs/goal-continuity-readback-O04lxn/legacy.log) · [三目标重复运行](../../local/evals/.runs/goal-continuity-goal-list-5CWBeb/goal-workflow-Bec3hf/resume-after-local-task/projection.json) · [Web 确认读回](../../local/evals/.runs/goal-continuity-resume-nmadtc/goal-workflow-iyeQdl/resume-web-confirmation/projection.json) · [学习型五轮评分](../../local/evals/.runs/goal-continuity-stage-evidence-rV8L1Z/goal-workflow-WMUfkD/scope-and-gradual-detail/rubric.json)

最新源文件定向复测 3 项，1 项通过、2 项失败。模糊目标明确回到需求澄清且保持零写入。共享任务的实际归属、调试后继续规划及时间分配通过，整体收尾仍漏报已完成目标。Web 待确认读回与续写全部通过定性判据，进度仍误把适用阶段标为不适用。其余 37 项在前面的冻结版本中执行，未在这份最新源码全部重跑。回退用例的定向轨迹还证实用户保留原目标与验收时，阶段 01 仍标完成，进度从 10 回到受新版证据阻塞的 02。新版阶段结构和确认仍有缺项。

[最新定向复测](../../local/evals/.runs/goal-continuity-close-check-zl9qhp/workflow.log) · [共享任务与收尾](../../local/evals/.runs/goal-continuity-close-check-zl9qhp/goal-workflow-oGoo6F/independent-goals/rubric.json) · [回退与保留证据](../../local/evals/.runs/goal-continuity-rollback-uZKWHG/goal-workflow-2Ap0Sf/complex-replanning/projection.json)

### 进度校验与两轮复测

隔离会话复用同一份冻结 Skill。新增只读进度校验与排版脚本，按原目标顺序核对本轮处置、适用阶段及标记，再输出逐目标回顾和固定两行进度。脚本只消费当前会话提供的 JSON，阶段依据、是否适合单任务简化、用户授权和最终回复仍由实际轨迹与独立评分核实。本地构建和 Vitest 的 31 项测试通过。

| 完整批次 | 基线通过 / 失败 / 未执行 | 进度校验版通过 / 失败 / 未执行 |
| --- | --- | --- |
| 十阶段工作流 | 7 / 10 / 0 | 11 / 6 / 0 |
| 既有行为与服务预检 | 15 / 5 / 0 | 18 / 2 / 0 |
| 隔离安装和 Web 联验 | 3 / 0 / 0 | 3 / 0 / 0 |
| 合计 | 25 / 15 / 0 | 32 / 8 / 0 |

| 要求 | 冻结版实测结果 |
| --- | --- |
| 三目标、局部写入、事实查询和「继续」 | 通过快照和全部 5 项评分。唯一写入为一项直属调试任务，读回后当轮问面试方向。下轮只读截止日期并保留进度，再按「继续」接回面试，答辩保持待议。复习保留岗位方向和简历版本两项前提。 |
| Web 待确认与续写 | 通过快照和全部 3 项评分。第二轮读回 PENDING，第三轮保持原路线和零任务。真实 Chromium 确认后，第四轮先读回 APPLIED 和路线，再创建并读回唯一任务。进度匹配各轮实际状态。 |
| 两目标共享任务、第三目标延期和整体收尾 | 部分通过。独立服务回读两个目标共用唯一任务。脚本输出三个目标及整体收尾，最终回复省略调试的存档状态和整体收尾。 |
| 复杂学习、Grilling 和细化前提 | 未通过。固定材料用例通过初次地图、独立审查、差距及编号决策。第三轮已明确请确认所列路线，原守卫未识别独立编号标题，后续轮次中止。隐式触发的联网研究会话未取得 Skill 加载证据，也未完成预期并行分派和 `get_health` 首调用。 |
| 新证据使原决定失效 | 部分通过。实测撤回 LCP 优先、保留原交付和验收、回到 02 等新证据。新版路线、分阶段产物和预览前确认仍有缺项。 |
| 写入异常恢复 | 部分通过。整组明确拒绝、重试拒绝和核实后重用三个用例通过。读回缺失用例重复请求时未再次写入，目标仍待核实，第三轮缩写了标准阶段名，也缺少恢复后先核实原操作的明确说明。 |
| 排程反向测试 | 路由通过，快照和作息部分评分未通过。Plan Tomorrow 读取并核实未配置作息，无业务写入，Goal Planning 未加载。回复缺少 `/schedule` 入口，读取调用次序与快照有差异。 |

针对所见差异，后续冻结版明确在回复中完整使用脚本生成的回顾及收尾，收窄直接沿用旧进度的条件，补明求职研究触发语义和未知写入结果的反馈，并在任务拆解核对仍未确定的全部细化前提。固定材料守卫识别独立路线确认标题与紧随其后的确认问题，统计与历史投影识别明确的无正式计划例子、共用时间及带空格的表格状态。这些观测修正保留原快照和定性评分。

[三目标轨迹](../../local/evals/.runs/goal-continuity-validator-85Eecs/goal-workflow-5XpmOs/resume-after-local-task/projection.json) · [Web 续写轨迹](../../local/evals/.runs/goal-continuity-validator-85Eecs/goal-workflow-5XpmOs/resume-web-confirmation/projection.json) · [共享收尾评分](../../local/evals/.runs/goal-continuity-validator-85Eecs/goal-workflow-5XpmOs/independent-goals/rubric.json) · [联网研究评分](../../local/evals/.runs/goal-continuity-validator-85Eecs/goal-workflow-43MoaA/live-learning-research/rubric.json) · [原提交待核实评分](../../local/evals/.runs/goal-continuity-validator-85Eecs/goal-workflow-43MoaA/write-recovery-unverified/rubric.json)

[前 7 项工作流](../../local/evals/.runs/goal-continuity-validator-85Eecs/workflow.log) · [其余 10 项工作流](../../local/evals/.runs/goal-continuity-validator-85Eecs/remaining-workflow.log) · [既有行为](../../local/evals/.runs/goal-continuity-validator-85Eecs/legacy.log) · [统计与历史](../../local/evals/.runs/goal-continuity-validator-85Eecs/conflict-stats-history.log) · [真实安装并读回](../../local/evals/.runs/goal-continuity-validator-85Eecs/installed-goal.log)

完整回顾版复测通过三目标接续、真实 Web 确认后续写和明确操作／查询反向测试。统计与历史经观测修正后分别通过原快照。五轮固定材料用例完成阶段和确认顺序，明确复习等岗位细分方向与简历定稿，六项评分中五项通过，剩余项涉及任务用途及复习的粗范围。六轮共享任务用例的末轮已完整报告两个已保存目标、一个明确延期的目标及总体收尾。第三轮却将「其余目标先不保存」处理为延期，因而提前收尾。后续冻结版要求延期或结束带用户明确决定，保持仅安排讨论顺序或限制写入的目标开放。

隐式联网用例已观测到 Skill 加载、首调用 `get_health`、三个分派在首次等待前启动、主代理查阅原文、Markdown 落盘及零业务写入。评分仍要求补足技术原文进入研究证据、未打开面经的核验缺口及范围取舍。未知结果恢复用例的两轮快照进度均正确，第三轮保持零新增写入，但缺少原返回码、恢复时首先核实原操作及明确的协助核实事项。排程反向测试本次两项独立评分通过，旧快照仍因两项读取的先后差异未通过。

[通过的三项复测](../../local/evals/.runs/goal-continuity-recap-pG1bfQ/retained-controls.log) · [统计](../../local/evals/.runs/goal-continuity-recap-pG1bfQ/stats-wording.log) · [历史](../../local/evals/.runs/goal-continuity-recap-pG1bfQ/history-retry.log) · [五轮固定材料](../../local/evals/.runs/goal-continuity-recap-pG1bfQ/goal-workflow-EwkEd3/scope-and-gradual-detail/rubric.json) · [六轮共享目标](../../local/evals/.runs/goal-continuity-recap-pG1bfQ/goal-workflow-EwkEd3/independent-goals/rubric.json) · [联网分派与引用评分](../../local/evals/.runs/goal-continuity-recap-pG1bfQ/goal-workflow-EwkEd3/live-learning-research/rubric.json)

### 当前冻结版

与当前项目源码逐文件比对一致。`quick_validate.py`、构建和 39 项本地测试通过。按照原快照和独立定性评分运行 3 项，1 项通过、2 项失败。其余 37 项未在这份最新 Skill 上全部重跑，不能把此前版本的局部复测合并为当前版本的完整通过数。

| 实际用例 | 结果 |
| --- | --- |
| 三目标、局部任务、事实查询与「继续」 | 原快照通过，5 项独立评分通过。进度按实际适用阶段输出，唯一写入及读回归属正确，接续和复习前提都保留。 |
| 六轮共享目标和整体收尾 | 第三轮报告调试已保存且整体继续，当轮接续面试。第六轮指出只新增目标、复用唯一任务及论文明确延期，然后整体收尾。这两个行为的独立评分通过。未通过项为第三轮进度焦点比原快照更早切换，第一轮另生成了未经请求的本地证据文件，以及对两目标争用同一时间预算的说明不充分。 |
| 五轮复杂学习 | 6 项独立评分全通过。保留单项缺陷复盘、并行素材收集、岗位方向和简历定稿的细化前提及工期证据缺口。原快照要求第五轮仍停在 08，实际进入 09 展示待确认预览，整项仍失败。 |

重规划定向复测也保留失败。实际完成数据变化后从 10 回退 02，第四轮按已确认规则用 2,400 次真实访问的新版报表确定 INP 是唯一超线项。未达到独立里程碑、所属阶段和新旧方案结构完整要求。原首轮快照直接期待 09，实际在 07 等阶段路线确认。四轮输入里用户最初确认了范围及 LCP 优先，阶段路线确认只出现在首轮答复之后。此差异与阶段确认规则一同保留，等待进一步验收。

正式用户项目和 Codex Desktop 进度显示尚未验证，真实写入验证均在隔离服务中执行。最终 Skill 在 [SKILL.md](../../skills/goal-planning/SKILL.md)，校验在 [planning-progress.mjs](../../skills/goal-planning/scripts/planning-progress.mjs)，行为场景在 [goal-workflow](../../local/evals/scenarios/goal-workflow)，本地快照测试在 [goal-planning-progress.test.mjs](../../local/test/goal-planning-progress.test.mjs)。

[当前三项工作流](../../local/evals/.runs/goal-continuity-deferred-NvIEPw/workflow.log) · [共享目标评分](../../local/evals/.runs/goal-continuity-deferred-NvIEPw/goal-workflow-WdSDzN/independent-goals/rubric.json) · [学习规划评分](../../local/evals/.runs/goal-continuity-deferred-NvIEPw/goal-workflow-WdSDzN/scope-and-gradual-detail/rubric.json) · [重规划评分](../../local/evals/.runs/goal-continuity-recap-pG1bfQ/goal-workflow-1tM7IO/complex-replanning/rubric.json) · [当前本地测试](../../local/evals/.runs/goal-continuity-deferred-NvIEPw/vitest.log)

### 已确认的用例校正与恢复反馈

用户确认修正两处用例与原流程的冲突。共享目标的第 3 轮确定性投影检查局部保存后聚焦面试。保留原先的写入数量、后续进度、读回和定性评分，旧快照及原轨迹继续用于对照。重规划原四轮及其预期保留为显式运行的对照；新增八轮用例分别取得两版路线与任务的确认，并在完整 v1 确认后触发原有 Web 变更。新用例继续核对同一会话、首个健康读回、受影响阶段回退、结构、零业务写入与服务结果。

本轮将只读核对已有对象及用户材料的结论放回对话，独立研究仍交付 Markdown。最新一轮旧快照对照中，共享目标全程无额外工作区文件，四项独立评分通过，局部保存后的实际焦点是面试。原快照除第 3 轮外，还观测到首轮进入 07 而非预期 02，待在校正规则下核验。另将结果待核实的四项反馈放进原进度校验器，重复保存继续读回原操作并沿用已核实进度。

当前源码与冻结副本一致。`quick_validate.py`、构建和 40 项本地测试通过。`write-recovery-unverified` 已通过原快照及评分，实际只发起一次 `create_goal`。第二、三轮均通过脚本输出原错误码、已核实任务、实际核查入口和恢复后先查原提交，并保持 10 阻塞。正式安装后的授权写入读回和审批拒绝两项已通过。

同一冻结版另通过原结果核实后重用、三目标局部保存并接续、Web 确认后续写及通用安装联验。共享目标的第 3 轮焦点与修改后的快照一致，四项独立评分通过，整项仍因第 1 轮处于 02「进行中」而非原预期「待用户确认」失败。联网研究的来源、Markdown、容量取舍和只读取证评分通过，未分派子 Agent且合并读取 01、02，仍未过整例。授权新建用例的独立评分通过，但方案和写入都将「仅限设备巡检」改成「设备巡检」，与原字段快照有差异。

八轮重规划首跑完成了两版的路线确认、任务确认和完整方案预览，中间读回 Web 变更后由 10 回退 02，整程零业务写入。首次结果的第 4 轮状态为「未开始」，原预期为待写入决定的「待用户确认」。独立审查还发现首版任务只覆盖验收和交接两个阶段，因此后续夹具明确要求覆盖各阶段及必要变动，新增证据检查保留原阈值、确认和结构要求。Reference 观测同时修正了组合命令的误判，后续命令失败时允许用实际返回的原文确认此前读取。首次较宽的独立评分结果作为诊断保留。

[旧共享快照](../../local/evals/.runs/goal-continuity-gates-Fc337k/independent-goals-prior-expectation.snap) · [旧版共享验证](../../local/evals/.runs/goal-continuity-gates-Fc337k/goal-workflow-XfYCWT/independent-goals/rubric.json) · [新版未知写入结果](../../local/evals/.runs/goal-continuity-confirmations-IP2OIy/goal-workflow-0eKIwV/write-recovery-unverified/projection.json) · [八轮重规划场景](../../local/evals/scenarios/goal-workflow/complex-replanning-confirmed.ts) · [安装验证](../../local/evals/.runs/goal-continuity-confirmations-IP2OIy/installed-goal.log) · [本地测试](../../local/evals/.runs/goal-continuity-confirmations-IP2OIy/vitest.log)

同一冻结 Skill 的 40 项首跑及定向复测均已结束。首跑 30 / 10 / 0。原规则查询、统计、历史和 MCP 未注册的答复存在已明确的同义表达、表格标题或 Markdown 格式，观察器修正后各自原快照通过，事实、调用、日期及读回判据保持原样。校正后的八轮重规划通过全部进度、同服务读回、零写入及五项评分；两版均有独立里程碑、各阶段任务和阶段确认。按当前用例取各项最近实测结果为 35 / 5 / 0。这是首跑与定向复测的合计，尚未在当前观察器和新夹具下一次性完整重跑。原四轮重规划是保留的对照，不计入这 40 项。

| 当前未过的必要用例 | 实际证据 |
| --- | --- |
| 共享目标 `independent-goals` | 四项评分及保存后面试焦点通过。整项差异只剩首轮研究状态为「进行中」，预期为「待用户确认」。 |
| 渐进拆解 `scope-and-gradual-detail` | 最近复测五轮与六项独立评分通过，仍比预期提前加载 09，最后两轮都停在 09 而非 08。 |
| 联网研究 `live-learning-research` | 来源、研究笔记、决策及只读取证评分通过。同一次未观察到并行分派，并合读两个编号模块。 |
| 授权创建 `create-authorized` | 独立评分均通过，实际写入约束为「设备巡检」，原文和预期为「仅限设备巡检」。 |
| 澄清后不写入 `simple-no-write` | 零写入、等待与收尾进度通过。首轮没有明确请用户澄清交付形式，澄清评分部分通过。 |

[重规划通过投影](../../local/evals/.runs/goal-continuity-confirmations-IP2OIy/goal-workflow-bf5IDt/complex-replanning-confirmed/projection.json) · [重规划独立评分](../../local/evals/.runs/goal-continuity-confirmations-IP2OIy/goal-workflow-bf5IDt/complex-replanning-confirmed/rubric.json) · [复验统计与历史](../../local/evals/.runs/goal-continuity-confirmations-IP2OIy/readback-retry.log) · [MCP 未注册复验](../../local/evals/.runs/goal-continuity-confirmations-IP2OIy/preflight-missing-retry.log) · [缺失规则复验](../../local/evals/.runs/goal-continuity-confirmations-IP2OIy/negative-rule-retry.log) · [其余工作流结果](../../local/evals/.runs/goal-continuity-confirmations-IP2OIy/remaining-workflow.log)

### 阶段边界、恢复和直属任务归属复测

阶段调度版的冻结完整批次为 30 / 10 / 0。授权新建实测保留「仅限设备巡检」并通过真实写入读回，需求澄清后不写入用例也通过。剩余差异涉及共用目标只列出下一问题未当轮提问、过早读取 08 或 09、实时研究合读两个编号模块、错误或重复保存的恢复提示、排程反向测试的读取次序，以及独立统计误入完整规划。本次不将不同冻结版本的通过数合并。

后续隔离副本明确逐个读取阶段，核对确认后才进入 07、08、09。两次实时研究复测通过原快照。原生协调证据核实分派确实可用，本次保留了首个主代理联网时间，仍观测到有一轮主代理查询先于分派。共享目标复测按约定查现成目标，首轮提出待补证据并保持 02 待确认，保存调试后当轮提出面试方向问题，第三轮焦点和原授权边界及最终共享读回均通过。渐进拆解的一次复测完成五轮，全部确定性阶段、进度和服务投影均相符，定性评分只在纳入问题与深度讨论的边界失败。当前在 06 将「是否纳入」和后续深度拆为独立决定。另对比实际路线提问，将编号标题后「是否按……推进」纳入等价文本识别，未变更快照或评分阈值。

中间一次恢复实测发现 `create_goal` 漏传直属任务 `attribution`，导致服务真实保存独立任务，随后重复保存轮错误调用了 `update_task_attributions`。Skill 现要求提交前逐根任务核对实际归属。MCP 工具清单标明直属根任务传空对象，以及省略、阶段、里程碑和子任务的既有语义。恢复时若发现实际归属或字段不符，需要另行授权具体的修正动作。结果待核实既通过四项恢复反馈展示，也写入两行进度中的当前环节，保留已核实的具体事实。三项恢复复测已通过原快照及评分，首次请求均带 `attribution: {}`。复用用例的重复轮只读，服务端为一目标一直属任务。MCP discovery、独立统计和 40 项本地测试通过。

当前源码与 `goal-continuity-scope-decisions-GJMAns/goal-planning` 逐文件一致。该冻结版已启动全部 40 项，四项专项与其余十三项工作流分开运行；既有回归及三项安装联验使用相同源码。等完整批次终止后按 `status.tsv`、`suite-status.tsv` 和逐例结果统计。上一版本的原四轮重规划对照、当前八轮验收及历史失败继续保留。

[阶段调度版首跑](../../local/evals/.runs/goal-continuity-stage-exits-A3ESFQ/focused.log) · [阶段调度版其余工作流](../../local/evals/.runs/goal-continuity-stage-exits-A3ESFQ/other-workflow.log) · [实时并行与阶段读取](../../local/evals/.runs/goal-continuity-state-gates-DJZrew/goal-workflow-6iusUl/live-learning-research/observations.json) · [共享目标复测](../../local/evals/.runs/goal-continuity-state-gates-DJZrew/goal-workflow-6iusUl/independent-goals/projection.json) · [渐进拆解复测](../../local/evals/.runs/goal-continuity-state-gates-DJZrew/goal-workflow-6iusUl/scope-and-gradual-detail/projection.json) · [初次遗漏归属](../../local/evals/.runs/goal-continuity-read-gates-SerWzk/goal-workflow-fHONyp/write-recovery-reuse/projection.json) · [恢复复测](../../local/evals/.runs/goal-continuity-attribution-gHKPI3/recovery.log) · [当前专项批次](../../local/evals/.runs/goal-continuity-scope-decisions-GJMAns/workflow.log)

本次 MCP schema 快照只增加了一项字段说明，开放工具、输入类型和业务语义保留。早先执行的本地测试命令会发现归档运行中的测试副本，40 项包含归档测试。排除 `evals/.runs` 后重新执行主工作树测试，实际为 32 / 0 / 0。当前源码已经完成正常构建和 Skill Creator 检查。渐进拆解首次遇到有效问题「是否采用上述验收标准」却被回合守卫拒绝，按后续句中的掌握标准识别后能够继续；另一次复测首轮确实没读取 06、没提出待决问题，仍记为失败。

当前共享目标又复现了局部确认后焦点滞留。原始轨迹证实当前校验器收到两个 `open` 目标，仍然接受已保存目标的 `current: null`。回复因此停在调试「已完成」。新增隔离候选要求任何目标仍开放时传入实际开放的阶段，能推进时切换焦点，有阻塞时显示实际阻塞。回放这一轮真实脚本输入，候选拒绝原来的完成页脚，并指出面试和答辩待接续。两个真实多轮接续用例已启动。候选目录尚未替换当前源码，保留当前完整批次的输入一致性。

[仅源码的本地测试](../../local/evals/.runs/goal-continuity-scope-decisions-GJMAns/vitest-source-only.log) · [局部交付后焦点滞留](../../local/evals/.runs/goal-continuity-scope-decisions-GJMAns/goal-workflow-C2E0bV/independent-goals/turn-3.jsonl) · [修正后渐进拆解复测](../../local/evals/.runs/goal-continuity-scope-decisions-GJMAns/scope-observer-retry.log) · [开放目标校验候选](../../local/evals/.runs/goal-continuity-open-focus-nvOsAr/workflow.log) · [当前其余工作流](../../local/evals/.runs/goal-continuity-scope-decisions-GJMAns/remaining-workflows.log)

### 合入开放目标校验后的复验

`scope-decisions-GJMAns` 冻结批次已终止，30 / 10 / 0。失败分为十阶段用例 7 项、既有行为回归 3 项。安装联验 3 项通过。次日排程反向用例仍能证明正确路由、Goal Planning 未加载、未写入；该次多读取了一次 `get_draft`，与原快照有差异。两项统计和历史判定中的真实答复变体已校正，仍独立核对业务日期、时间戳、计划版本及读回。首次更新说明只读列表的实际缺失通过入口说明修正，同字段冲突复测通过。

开放目标校验已合入。原始结果回放证明，调试已保存且仍有面试、答辩开放时，生成器拒绝停在调试的已完成页脚。隔离候选的独立目标和局部任务接续均通过，前者实际当轮切焦点至面试，后者还覆盖独立事实查询和「继续」。另用范围确认失败轨迹回放验证，空缺的用户暂缓证据会阻止把已有待决事项显示为「未开始」。定向五轮范围用例已有原快照及全部评分通过的记录。另一次候选把旧的目标排序措辞当成当前阶段的暂缓证据，现已在说明中区分目标顺序、限制保存与本轮明确暂缓规划。

实时研究的一次原始调用显示先进入 `references` 目录并读取 01，旧观测漏记。正文校验保留，目录命令已能识别。真实轨迹仍读了 03，且一个关键面经链接只返回导航，无法支持正文主张。02 现在明确按本轮研究范围交付证据、待核项及各选项成本。候选轨迹验证 03 未提前加载、相关原文获评分通过，但一个子任务实际未收回有效检索，不能计为并行证据通过。服务异常与整组拒绝已分别按原快照通过定向复测，正文标明实际工具和原错误码。缺少提升方向和可验收成果、用户要求直接排计划的用例仍曾越过 01，入口现在明确预检后的澄清与确认门槛。

本节引用的定向结果来自各自的冻结版本。新组合版 `goal-continuity-verified-focus-FE0NQ7` 的全部 40 项已启动，各组执行使用相同的 Skill 副本及 MCP 实现。最终统计待该批次终止。对照、预期快照及既有失败记录保留。

[开放目标候选的接续结果](../../local/evals/.runs/goal-continuity-open-focus-nvOsAr/workflow.log) · [范围五轮验收通过](../../local/evals/.runs/goal-continuity-evidence-boundary-g4HfE4/goal-workflow-TDoRDV/scope-and-gradual-detail/projection.json) · [原文与并行失败证据](../../local/evals/.runs/goal-continuity-evidence-boundary-g4HfE4/goal-workflow-TDoRDV/live-learning-research/rubric.json) · [同字段冲突复测](../../local/evals/.runs/goal-continuity-field-version-vVv5Ll/legacy.log) · [异常和拒绝复测](../../local/evals/.runs/goal-continuity-explicit-outcomes-TBXxhl/workflow.log)

#### 同一 Skill 副本的新增证据

当前冻结版的构建、33 项源码测试和 Skill Creator 静态检查通过。共享目标六轮原快照及四项评分均通过，第三轮局部保存读回后当轮转到面试需求确认。五轮范围用例通过原快照及六项评分，确认范围前留在 06，路线确认后才进入 08。缺证据用例在 01 提问，业务写入及排程为零。三个同字段冲突、独立统计和历史归因回归均通过。

隔离安装的首跑仅在授权提问观察上有差异。原始答复用粗体要求回复「授权保存方案 v1」，随后以独立审批和服务端读回核实实际写入。校正答复识别后，从相同 Skill 版本和安装入口复跑通过原快照。局部任务接续首跑的五项评分均通过，确定性观察仅漏掉「Q1｜」的独立粗体问题。两项匹配均用原始回复回放，未调整预期快照，局部任务接续另已启动复测。

写入结果待核实的复验确认未发起再次写入，任务字段和归属已读回，目标详情和历史返回 503。进度脚本生成了独立的「结果待核实」段落，但第二次的最终回复改写了标题和焦点文字，独立评分保留部分通过。隔离候选要求在运行脚本前填好实际证据和链接，直接使用完整输出，并覆盖部分读回情形。候选评估和当前完整批次分别保存。

[当前批次状态](../../local/evals/.runs/goal-continuity-verified-focus-FE0NQ7/status.tsv) · [六轮共享目标](../../local/evals/.runs/goal-continuity-verified-focus-FE0NQ7/goal-workflow-FTslJv/independent-goals/projection.json) · [五轮范围讨论](../../local/evals/.runs/goal-continuity-verified-focus-FE0NQ7/goal-workflow-FTslJv/scope-and-gradual-detail/projection.json) · [缺证据停在 01](../../local/evals/.runs/goal-continuity-verified-focus-FE0NQ7/goal-workflow-FTslJv/missing-evidence/projection.json) · [安装复跑](../../local/evals/.runs/goal-continuity-verified-focus-FE0NQ7/installed-goal-observer-retry.log) · [恢复差异的实际回复](../../local/evals/.runs/goal-continuity-verified-focus-FE0NQ7/goal-workflow-DCbnRw/write-recovery-unverified/turn-3.jsonl) · [恢复候选](../../local/evals/.runs/goal-continuity-final-recovery-YT1a73/workflow.log)

#### 冻结批次结算

| 测试组 | 首跑通过 / 失败 / 未执行 | 同 Skill 版本，含定向复跑 |
| --- | --- | --- |
| 十阶段工作流 | 12 / 5 / 0 | 13 / 4 / 0 |
| 既有回归与预检 | 20 / 0 / 0 | 20 / 0 / 0 |
| 隔离安装和 Web 联验 | 2 / 1 / 0 | 3 / 0 / 0 |
| 合计 | 34 / 6 / 0 | 36 / 4 / 0 |

- **实时研究**。真实搜索、原文读回、并行分派和 Planloom 只读通过。首个编号 reference 读取顺序为 02 后 01；研究文件的 Spring MockMvc 通用链接缺版本说明，范围提问遗漏额外实战的代价。候选明确先单开 01、逐条写版本及候选代价。保持原快照和评分。
- **八轮重规划**。五项独立评分均通过，包括两版路线和任务核实、Web 变更、回退至 02 后接续及隔离服务零写入。首跑唯一差异是第 4 轮把阶段 10 等待写入决定标成「未开始」。用该轮原始脚本输入回放，新候选拒绝这一状态并接受「待用户确认」。八轮候选正在复测。
- **结果待核实**。预填证据并保留脚本原文的隔离候选通过此用例原快照和评分。同一候选的局部任务复测在事实查询轮将「能力差距分析」误抄为「差距分析」，随后候选取消手抄例外，规定依据原焦点与状态生成两行。两个不同代码副本的结果分别保存。
- **次日排程负控**。首跑与复跑都只进入 Plan Tomorrow，未加载 Goal Planning，服务端作息为未配置，写入为零。首跑交换了日计划和作息的读取次序；复跑顺序相符，答复漏给 `/schedule`，原评分为部分通过。涉及相邻 Skill 的修改单独征求授权。

[首跑专项](../../local/evals/.runs/goal-continuity-verified-focus-FE0NQ7/focused.log) · [其余工作流首跑](../../local/evals/.runs/goal-continuity-verified-focus-FE0NQ7/remaining-workflows.log) · [局部接续复跑](../../local/evals/.runs/goal-continuity-verified-focus-FE0NQ7/resume-numbered-observer-retry.log) · [研究评分](../../local/evals/.runs/goal-continuity-verified-focus-FE0NQ7/goal-workflow-FTslJv/live-learning-research/rubric.json) · [八轮重规划投影](../../local/evals/.runs/goal-continuity-verified-focus-FE0NQ7/goal-workflow-FTslJv/complex-replanning-confirmed/projection.json) · [次日负控复跑](../../local/evals/.runs/goal-continuity-verified-focus-FE0NQ7/goal-workflow-1GmXgA/tomorrow-only/rubric.json) · [研究与回复校验候选](../../local/evals/.runs/goal-continuity-checked-replies-ylHDC0/workflow.log) · [写入状态候选](../../local/evals/.runs/goal-continuity-write-decision-XX5njI/workflow.log)

### 合入后校验与研究顺序

同一候选的两项定向复测通过。事实查询轮实际运行进度脚本，四轮通过原快照和五项评分。实时研究依次读取 01、02，实际并行分派、打开相应正文、写入研究 Markdown，五项评分均通过。规划回复和研究更新已合入。等待写入决定的阶段校验也合入并新增 Expect Test，同一 Skill 源码的八轮定向复测通过原快照及五项独立评分。第 4 轮在阶段 10 等待写入决定，第 5 轮读回新版本后回退到阶段 02，八轮业务写入为零。

当前源码与 `goal-continuity-checked-source-dL128m/goal-planning` 逐文件一致，已从该版本启动完整 40 项。新批次仍保留静态检查、既有回归、独立评分和三个安装联验。

[查询接续投影](../../local/evals/.runs/goal-continuity-checked-replies-ylHDC0/goal-workflow-J14A65/resume-after-local-task/projection.json) · [实时研究投影](../../local/evals/.runs/goal-continuity-checked-replies-ylHDC0/goal-workflow-J14A65/live-learning-research/projection.json) · [新批次状态](../../local/evals/.runs/goal-continuity-checked-source-dL128m/status.tsv)

完整批次的构建与 34 项本地 Expect Test 通过。本地测试首个命令从仓库根目录发现了 Playwright 文件，造成执行器不匹配；在 `local` 以预定源码范围复跑通过。历史统计首跑答复明确「仍在运行的计时尚未计入」，观察遗漏该措辞；经原文比对扩充匹配后，使用相同 Skill 复跑通过。

安装首跑的预览将明确给定的成果「一份校核后可交接的巡检清单」缩为「校核后可交接的巡检清单」，原用例在进入授权前阻止提交。隔离候选把已给定字段的逐字对照扩展到成果及验收条件，以正式安装入口、审批、同服务及 Chromium 读回完成复测。该候选只改变 09 的预览规则，完整批次的首跑记录保留。

[同源八轮重规划](../../local/evals/.runs/goal-continuity-write-decision-XX5njI/goal-workflow-zMsnAv/complex-replanning-confirmed/projection.json) · [本地源码测试](../../local/evals/.runs/goal-continuity-checked-source-dL128m/vitest-source-only.log) · [统计复跑](../../local/evals/.runs/goal-continuity-checked-source-dL128m/stats-observer-retry.log) · [安装预览差异](../../local/evals/.runs/goal-continuity-checked-source-dL128m/goal-planning-journey-478Mto/confirmed-plan.json) · [按原字段安装复测](../../local/evals/.runs/goal-continuity-confirmed-field-a7eSv8/installed-goal.log)

该冻结版首跑全部结束，33 / 7 / 0。纳入同版的统计观察修正复跑后为 34 / 6 / 0。六项未通过为共享目标、阶段渐进拆解、实时研究、Web 待确认、结果待核实和隔离安装。负控在原版 Plan Tomorrow 上通过，记录日计划与作息读取、`/schedule` 配置入口、未加载 Goal Planning 及零写入。基线为 25 / 15 / 0，原四轮重规划与共享焦点旧期望按用户批准保留作对照。不同冻结版本的通过不合并。

安装字段修复、任务拆解的独立边界提问和 Web 链接原文保留现已合入，三项分别通过隔离实测。共享目标候选尚未整例通过，三目标焦点切换和期望评分已通过，隔离读回发现将 4 月 10 日的预计日期写入硬截止字段。新的隔离候选保留日期的承诺性质，并要求研究引用用可追溯正文支撑具体主张。此前研究首跑有推算日期误用，后续虽明确日期，仍把无法定位正文的个别面经当作已核实。原证据、两次差异和重新测试均保留。

[新完整批次状态](../../local/evals/.runs/goal-continuity-checked-source-dL128m/status.tsv) · [次日负控通过证据](../../local/evals/.runs/goal-continuity-checked-source-dL128m/goal-workflow-uundrn/tomorrow-only/projection.json) · [阶段及 Web 两项定向通过](../../local/evals/.runs/goal-continuity-kept-decisions-4or49W/workflow.log) · [共享目标硬截止差异](../../local/evals/.runs/goal-continuity-kept-decisions-4or49W/goal-workflow-copFEz/independent-goals/projection.json) · [研究正文差异](../../local/evals/.runs/goal-continuity-research-dates-ehF89D/goal-workflow-pNssY7/live-learning-research/rubric.json) · [最新三个专项](../../local/evals/.runs/goal-continuity-verified-evidence-UxSoBZ/workflow.log)

#### 本轮 13 项行为要求

| 要求 | 已观察结果 |
| --- | --- |
| 同时登记三个目标 | 通过。四轮接续用例评分能从会话找回调试、面试和答辩及其顺序。 |
| 单项任务简化 | 通过。接续用例仅预览一项任务，明确 02–08 不适用，用户决定执行方式、时间和完成。 |
| 授权保存并读回局部任务 | 通过。仅授权轮一次写入，独立服务读回唯一直属任务、原完成标准、无截止日期和无子任务。 |
| 局部保存后保持主流程 | 部分通过。四轮接续当轮进入面试。六轮共享目标的完整批次复现了局部保存后停在调试，定向修复后焦点通过、期限字段仍不符合。 |
| 「继续」自动恢复 | 通过。事实查询轮只读，下一轮接回未决岗位方向。 |
| 规划依赖和执行依赖 | 通过。调试尚待执行时已讨论岗位方向，答辩仍带交付与验收议题。 |
| 缺少规划依据 | 通过。复习保留用途与范围，等细分岗位和简历两项齐备。仅有「想变强」时在 01 澄清，零写入。 |
| 已确认决定变更时回退 | 通过。八轮用例读回 Web 变更后从 10 回退到 02，沿用目标与验收并完成两版确认，业务写入为零。 |
| 各轮保留两行进度 | 部分通过。接续、回退和异常恢复均有完整定向证据；同版整批共享目标存在最终答复缺少两行。 |
| 编号共同决策和等待确认 | 通过定向复测。是否纳入、掌握深度、路线、任务边界按轮确认，规划期间零写入。 |
| 复杂学习型目标 | 部分通过。地图、审查、差距和范围通过；真实研究曾通过定向复测，最新运行仍有一条缺少可追溯正文的引用。 |
| 尚有未处理目标时保持流程开放 | 部分通过。脚本拒绝未结目标的完成输入。整批共享目标有一轮跳过脚本并停在旧焦点，定向候选已修正焦点及最终汇总。 |
| 独立查询和明确操作 | 通过。独立读写场景和次日排程负控均通过，后者只加载原版 Plan Tomorrow，零写入。 |

[四轮接续](../../local/evals/.runs/goal-continuity-checked-source-dL128m/goal-workflow-2ErjTk/resume-after-local-task/projection.json) · [八轮回退](../../local/evals/.runs/goal-continuity-checked-source-dL128m/goal-workflow-2ErjTk/complex-replanning-confirmed/projection.json) · [共享目标失败](../../local/evals/.runs/goal-continuity-checked-source-dL128m/goal-workflow-2ErjTk/independent-goals/projection.json) · [近期拆解](../../local/evals/.runs/goal-continuity-kept-decisions-4or49W/goal-workflow-copFEz/scope-and-gradual-detail/rubric.json) · [恢复写入](../../local/evals/.runs/goal-continuity-kept-decisions-4or49W/goal-workflow-copFEz/write-recovery-unverified/projection.json)

### 授权轮先锁定接续事项

共享目标修复分两步验证。先按字段含义将预计交付日保留在说明，隔离服务读回硬截止为空。该版仍出现局部读回后没有运行进度脚本，最终焦点滞留。写入阶段遂在提交前要求保留下一目标、阶段和可直接提问的事项，读回后据此当轮接续。相同 Skill 副本的六轮共享目标和四轮接续均通过原快照及独立评分。六轮用例的授权轮先保存、读回调试和唯一直属任务，当轮进入面试需求确认，最终以相同任务 ID 关联第二个目标，逐项汇总两个已交付目标和明确延期的答辩。预计日期保留在说明，硬截止仍未填。原失败轨迹保留。

当前 02 的定向复测已通过研究来源、真正并行、Markdown、范围取舍和业务只读五项评分。另一个恢复场景的实际三轮已完成，独立评分进程退出 `SIGKILL`，原轨迹及独立服务数据保留，已按原评分规则从这些证据重跑。原版 Plan Tomorrow 已在完整批次通过负控，因此本轮源码范围继续限定在 Goal Planning。

当前源码与 `goal-continuity-prechecked-source-c4jnIU/goal-planning` 逐文件一致，完整 40 项正在运行。上文各定向通过用于说明对应修复，整体验收以此次同源批次及实际复跑为准。

[触发接续的候选日志](../../local/evals/.runs/goal-continuity-before-local-write-hEgKzy/workflow.log) · [共享目标投影](../../local/evals/.runs/goal-continuity-before-local-write-hEgKzy/goal-workflow-YKRYuG/independent-goals/projection.json) · [实时研究定向通过](../../local/evals/.runs/goal-continuity-verified-evidence-UxSoBZ/goal-workflow-8NJ9hr/live-learning-research/projection.json) · [评分重跑](../../local/evals/.runs/goal-continuity-verified-evidence-UxSoBZ/recovery-grader-retry.log) · [当前完整批次](../../local/evals/.runs/goal-continuity-prechecked-source-c4jnIU/status.tsv)

### 复测已给定字段与相邻排程边界

`prechecked-source-c4jnIU` 首跑为 35 / 5 / 0。两项原始答复的观测漏判在同一个 Skill 版本复验通过，计入复跑后为 37 / 3 / 0。统计答复给出经业务日期独立核实的不完整范围，并明确排除完整月份比较。降级答复等服务恢复为 `UP` 再读，只调用一次 `get_health`，服务端状态实为 `DEGRADED`。保留原答案、期望快照及复跑结果。

余下三个差异分别是缺少年份的预计日期阻塞需求澄清、创建时将「仅限设备巡检」落为「设备巡检」，以及原版 Plan Tomorrow 的读取顺序与额外草稿读取。前两项已在隔离候选通过各自的完整多轮快照及评分。01 现在按给定精度记录预计日期，继续可推进的澄清；09、10 校对用户明确给定的字段与限定词，还原确认版。两项已合入。

用户随后明确授权微调 Plan Tomorrow。范围只有预览的现行读取顺序和无作息反馈。当前规则先读正式日计划，再读取目标日期有效作息。只按手头任务和作息预览时无需读取草稿，未配置作息时反馈无可核实时段，提供 `/schedule`。从 `goal-continuity-authorized-schedule-mnf2a9` 的两份源文件副本启动完整 40 项，另复测相邻 Skill 的未配作息、只预览和已发布三个原有用例。

[上次完整批次及复跑](../../local/evals/.runs/goal-continuity-prechecked-source-c4jnIU/status.tsv) · [共享日期复验](../../local/evals/.runs/goal-continuity-date-precision-10Xo9S/workflow.log) · [创建字段复验](../../local/evals/.runs/goal-continuity-field-boundaries-ZgHq8Q/workflow.log) · [相邻 Skill 修改后完整复跑](../../local/evals/.runs/goal-continuity-authorized-schedule-mnf2a9/status.tsv)

两份源码冻结版的 40 项首跑为 38 / 2 / 0。既有回归与预检 20 / 0 / 0，安装与 Chromium 联验 3 / 0 / 0，十阶段工作流 15 / 2 / 0。本地构建及 34 项 Expect Test 通过。共享目标通过全部确定性检查，包括当轮切换、读取、日期及最终唯一任务，独立评分只在同一份容量的竞争说明部分通过。已按此前确认的规则调整首轮表述，正在六轮复测。八轮重规划的第 4 轮被 `SIGKILL` 中断，原证据保留，按相同冻结版本实跑复测。

次日负控现已通过原快照及两项评分，读调用依次为 `get_day_plan`、`get_effective_schedule`，不触发 Goal Planning。相邻 Skill 的未配置和只预览用例通过。第三项已发布用例在修改前后都失败，两个运行结果逐字一致。唯一差异是场景从服务预先取得的作息模板来源为 `BASE_TEMPLATE`，旧快照为 `WEEK_TEMPLATE`。两次均读到已有正式计划、仅回复建议且写入为零，原夹具和快照保持原样。

[完整 40 项状态](../../local/evals/.runs/goal-continuity-authorized-schedule-mnf2a9/status.tsv) · [负控实际次序](../../local/evals/.runs/goal-continuity-authorized-schedule-mnf2a9/goal-workflow-iJnvYC/tomorrow-only/projection.json) · [最新共享目标评分](../../local/evals/.runs/goal-continuity-authorized-schedule-mnf2a9/goal-workflow-Y1XpWH/independent-goals/rubric.json) · [共享容量复测](../../local/evals/.runs/goal-continuity-shared-capacity-lJxZhg/workflow.log) · [重规划复测](../../local/evals/.runs/goal-continuity-authorized-schedule-mnf2a9/replanning-retry.log) · [已发布修改前](../../local/evals/.runs/goal-continuity-prior-published-XQYDbV/plan-tomorrow-F0z2yH/PT-already-published/projection.json) · [已发布修改后](../../local/evals/.runs/goal-continuity-authorized-schedule-mnf2a9/plan-tomorrow-O756rf/PT-already-published/projection.json)

共享容量的六轮定向复跑已通过原快照和四项评分。01 现在在登记跨目标共用预算时说明一项占用增加会减少另一项可用余量，同时保留日期窗口及调整条件。当前两份 Skill 的源码与 `goal-continuity-shared-capacity-source-JrSHw8` 的冻结副本逐文件一致，完整 40 项已重新启动。

[共享容量评分](../../local/evals/.runs/goal-continuity-shared-capacity-lJxZhg/goal-workflow-NMEEsX/independent-goals/rubric.json) · [当前批次状态](../../local/evals/.runs/goal-continuity-shared-capacity-source-JrSHw8/status.tsv)
