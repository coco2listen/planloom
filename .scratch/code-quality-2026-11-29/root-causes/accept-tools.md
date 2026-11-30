# 跨业务日、契约工具、运行探针与评估验收

路径均相对于项目根目录。原始判定、扫描次数与映射保存在同目录的 `confirmed.md`、`pending.md` 和 `record-map.json`。

| 编号 | 结论 | 改动位置 | 验收证据 |
|---|---|---|---|
| F-001 | <a id="f-001"></a>已修复 | `server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java`、`DayPlanContractTest.ordinaryTaskAcrossBoundaryNeedsContinuousMatchingCapacity` | MockMvc 以 MCP 身份对真实 SQLite 提交 03:50–04:10 的普通任务。修复前，三次草稿都返回 422。修复后，连续 STUDY 创建 201、发布 201；次日 04:00–04:05 空档及次日 WORK 标签各返回 422 / SCHEDULING_CONFLICTS / CAPACITY_EXCEEDED。同一任务、独立草稿与幂等键。另启动打包 JAR，通过环回 HTTP、实际 MCP Bearer 和 Web CSRF 重做三种作息，得到相同的 422、422、201、201。 |
| F-018 | <a id="f-018"></a>已修复 | `docs/contracts/redocly-plugin.mjs`、`redocly-bad-fixture.yaml` | 正式 OpenAPI 的九个合法回读联合通过 Redocly。反向夹具中一个分支为普通 VO 的回读联合命中 result-wrapper；一般 schema 内的 oneOf 仍命中 nullable-ref-idiom。 |
| F-019 | <a id="f-019"></a>已修复 | `docs/contracts/redocly-plugin.mjs`、`redocly-bad-fixture.yaml` | 按 operation 的 2xx 状态核对，先解析共享 Response，再检查它的 application/json schema。正式共享成功响应通过，反向夹具中的共享非 Result 和内联非 Result 各有定位诊断。 |
| F-020 | <a id="f-020"></a>已修复 | `skills/goal-planning/scripts/planning-progress.mjs`、`local/test/goal-planning-progress.test.mjs` | 另一目标仍 open 时，以 saved 目标作为进行中焦点会产生字段诊断。合法的多目标接续、用户明确暂缓当前阶段、所有目标都有处置后的收尾快照通过。 |
| F-021 | <a id="f-021"></a>已修复 | 同上，阶段 10 的交付处置校验 | current=1、completed=[10] 的矛盾输入被拒绝。已交付的终态、等待写入决定和核实受阻的既有快照通过。 |
| F-022 | <a id="f-022"></a>已修复 | 同上，进度输入校验 | goals 含 null，waived 为 null 或含 null，taskOnly 为字符串分别产生定位诊断；布尔 false 显示完整阶段导航。该测试文件共 6 项。 |
| F-071 | <a id="f-071"></a>已修复 | `docs/contracts/redocly-plugin.mjs` | 可空引用注释指向现行 OpenAPI 3.1 写法和 ADR 0014。Redocly 正式文件和 15 条反向诊断快照通过。 |
| F-072 | <a id="f-072"></a>已修复 | `docs/contracts/contract-checks-mutations.py`、`docs/contracts/package.json` | 各变异在临时目录运行且限时 30 秒，要求退出 1 并有契约 ERROR。8 个变异通过原快照。注入 checker 退出 5 和 stderr 后，入口退出 1，并报告变异名、原退出码和 stderr。 |
| F-073 | <a id="f-073"></a>已修复 | `docs/contracts/openapi.yaml` 的 PlanItemWriteResultVOResult.data | 采用 anyOf 的 VO 引用及 null 分支，业务可空语义保持。正式契约 lint 通过，非可空 data 中的不支持组合法与带同级字段的 anyOf 在反向夹具中仍被拒绝。 |
| F-074 | <a id="f-074"></a>已修复 | `docs/contracts/contract-checks.py`、`contract-checks-mutations.py` | 给正式契约副本的 Path Item 加 parameters 后，两工具均退出 0，计数仍为 184 个 operation、51 个 MCP 工具。省略文件参数分别退出 1 并显示用法。 |
| F-075 | <a id="f-075"></a>已修复 | 同上，两个 YAML 入口 | 两个入口均在 with 块内解析源文件。契约和变异检查通过，注入工具故障时临时目录仍由上下文清理。 |
| F-076 | <a id="f-076"></a>已修复 | `docs/design/frontend/tools/jsx-diff.mjs` | 两份 inputs、sections、boards 相同、缩进与另一个顶层字段不同的快照，CLI 退出 0，并输出「比较范围内的快照一致（inputs、sections、boards）」。 |
| F-077 | <a id="f-077"></a>已修复 | 同上，画板比较、显示与复查集合 | 新增 constructor 输出「新增 constructor」和 1 张待检查画板；删除 toString 输出「删除 toString」和 0 张待检查画板。两次 CLI 均按检测到变化退出 1。 |
| F-078 | <a id="f-078"></a>已修复 | `server/src/test/runtime/setup_http.py`、`workspace_startup.py` | 两个健康轮询注入持续 ConnectionRefusedError 并推进到截止时间，各自报告最后的异常、预期 PID 和对应日志。成功路径由打包版探针覆盖。 |
| F-079 | <a id="f-079"></a>已修复 | `workspace_startup.py` 的 pause_during_copy | 模拟 10 秒期限经过 3 秒，ps 的 timeout 实参为 7 秒；超时抛出含 PID 及最后状态的诊断并回收暂停的夹具进程。 |
| F-080 | <a id="f-080"></a>已修复 | `setup_http.py` 的 assert_expected 和脚本的异常处理 | 注入不一致的快照，抛出含 unified diff 的 AssertionError，进入打印服务日志并重抛的异常分支。 |
| F-081 | <a id="f-081"></a>已修复 | `server/src/test/java/com/planloom/IsolatedWorkspace.java` 的 observeWriteLocks，日计划、任务、目标和决策四个事务测试夹具 | 四个夹具同时借出四个写连接，在逐层 try-with-resources 中注册同步点和归还。JDK 对主体和关闭的异常使用 suppressed 语义。真实 SQLite 的四组并发回归通过。 |
| F-082 | <a id="f-082"></a>已修复 | `local/evals/evidence.ts`、`inspector-journey.ts`、`installed-journey.ts` | 两个入口均保存安装 stdout、stderr，再检查进程结果和回执结构。注入 exit 17、损坏 JSON、缺少 status 三种结果，快照分别定位到安装阶段、文件或字段，原输出可读。 |
| F-083 | <a id="f-083"></a>已修复 | `local/evals/evidence.ts` 的 jsonLines，`codex.ts`、`skill-rollout.ts`、`goal-workflow.ts` | 完整首行加截断末行保留首行并报告末行位置；损坏首行、中间行、带换行符的坏记录分别报告文件及行号。严格模式继续拒绝损坏记录。 |
| F-084 | <a id="f-084"></a>已修复 | `local/evals/goal-workflow.ts` 的 scoreEvidence，`evidence.ts` | 通过 --score-evidence 真实命令分别传入无效 observations 根对象和损坏的 tools-and-service 文件。在启动评分前返回对应文件及结构或 JSON 诊断。收集字段与投影字段分别按 schema 校验。 |
| F-085 | <a id="f-085"></a>已修复 | `local/test/planloom-cli-launchd.test.mjs`、`local/src/launchd.ts` 的 inspectLaunchJob | 清理识别作业已消失，读取成功时以 plist 文件路径核对归属后操作。真实 launchd 的正常启停、启动超时、停止超时和 PID 不一致快照通过。另在 bootstrap 阶段注入失败，真实作业缺席时保留原异常 bootstrap fixture refused。 |
| F-086 | <a id="f-086"></a>已修复 | `local/test/planloom-cli-launchd.test.mjs` | 身份不一致及停止超时场景只在健康端点返回成功后采集。轮询耗尽抛带场景名的错误，传输超时受同一 5 秒期限限制。真实 launchd 回归通过。另让隔离健康端点持续返回 503，探针恰在进入 status/stop 前以「stop-timeout：健康探测 5 秒内未就绪」结束。 |
| F-087 | <a id="f-087"></a>已修复 | `local/evals/goal-workflow.ts` 的 execute | 在 PLANLOOM_TEST_JAR 为相对路径时，重评分能到达材料校验；实时执行仍返回「PLANLOOM_TEST_JAR 必须指向绝对路径」。 |
| F-088 | <a id="f-088"></a>已修复 | `local/evals/evidence.ts` 的 evidenceDirectory 及 context-cost、discovery、rules、plan-tools 等使用者 | 报告指明的四处和其他同样公布目录的评估入口均调用同一函数。独立目录实测 MCP-discovery 前缀正确，父目录和本次目录权限均为 0700。评估 TS 构建与 local 回归通过。 |
| F-090 | <a id="f-090"></a>已修复 | `RequestClockContractTest`、`BusinessClockConfig.RequestClock`、`server/src/test/runtime/setup_http.py` | MockMvc 读取 /api/settings/business-day，源时钟每采样一次即越过 04:00。相邻请求依次读到 11-19 和 11-20，累计恰好采样 1、2 次。打包探针继续验证文件时钟变化在相邻请求生效。 |
| F-093 | <a id="f-093"></a>已修复 | `local/evals/scenarios/goal-workflow/create-rejected.ts` | 给创建被拒夹具传入损坏的请求正文。场景投影记录 create-rejected、解析阶段及无效 JSON；其他读回证据保留。 |
| F-094 | <a id="f-094"></a>已修复 | `local/evals/goal-workflow.ts` 的 researchCoordination | 原生会话含合法 spawn、损坏的 spawn 参数、wait 三个事件。快照保留前后事件，以 unverified 标出坏事件的文件和序号。 |
| F-095 | <a id="f-095"></a>已修复 | 同文件 judge 的评分证据解析 | 离线从 --score-evidence 入口注入评分器输出，坏 JSON 报告 grader.jsonl 和「无效 JSON」，空对象报告同一文件及缺少 checks。两次均退出 1，保留评分轨迹。 |
| F-096 | <a id="f-096"></a>已修复 | `local/evals/world.ts` 的 readWorldIds 和 `read-context.ts` | 缓存编号映射含非字符串时，快照定位 ids.json 及字段 0.1，并提示检查或重新生成种子缓存。复制种子和读取上下文共用同一 schema。 |
| F-097 | <a id="f-097"></a>已修复 | `local/evals/goal-write-recovery.ts` | 连续捕获原方案、真正不同的有效方案、任务结构损坏的提交，比较分别产生 true、false、null；仅损坏项携带提交序号和出错字段。 |
| F-098 | <a id="f-098"></a>已修复 | `local/evals/discovery.ts` | 移除了无引用的 readFile 导入，评估 TypeScript 构建通过。 |
| F-103 | <a id="f-103"></a>由 F-090 消除并通过 | 删除 `server/src/test/runtime/ClockSampleBreakpoint.java` 及 Python 中的 JDWP/JDI 进程与握手 | 运行时脚本中已无 ARMED、PAUSED CLOCK 或 listener.readline。HTTP 快照、相邻请求与单次请求时钟语义分别由打包探针和 RequestClockContractTest 覆盖。 |
