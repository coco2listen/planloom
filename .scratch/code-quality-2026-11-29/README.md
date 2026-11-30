# Planloom 代码质量检查报告

检查基线为 2026-11-29 的 `8d20551b4b24218daf7bae4792417a66bb13d29b`。**项目参考综合分 81.4/100**，共保留 **3,338 条检查记录**。其中三个主程序有 2,452 条自动检测记录，以及 127 条 AI 盲审发现。总数包含误报、已抑制项、待核查线索，以及不同检查对同一根因的重复命中。所有优先级均收录。

## 影响判断的发现

- 跨业务日计划项可能被误判为容量冲突。作息匹配只读取开始日截至日界的切片，后续日期的可用时段不会计入。该结论来自控制流和 ADR 0001 对照，尚未运行该专门场景。建议按涉及的业务日期合并有效时段，并新增跨日容量的 Expect Test。[Server 逻辑清晰度 · schedule_fit_stops_at_owner_day](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md>)
- Web 在已收到响应头后中止读取，会进入不同的错误处理路径。只读请求应保留取消原因，已发出的写操作仍需核验是否提交。Server 对意外错误只记录最外层异常类名，定位真实原因困难。两项均已按调用上下文复核。[Web 错误处理](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-ai.md>) · [Server 错误处理](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md>)
- 自动安全检测产生的 23 条记录已逐项核对。4 条有误报反证，5 条是评估夹具预期失败，11 条涉及评估工具健壮性，3 条已有 CLI 异常边界但诊断可改进。该结论限于这 23 条记录，其他授权设计观察详见 AI 附录。[Local 安全记录](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-mechanical.md>) · [补充授权审查](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/optional-ai.md>)
- 后端 605 条“无导入者”均找到了静态引用或框架入口。另 605 条测试关联提示已逐文件用实际覆盖校准。70 项 Maven 测试覆盖 67.59% 的可执行行，其中 98 个文件含可执行代码但零命中。[Java 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-mechanical.md>) · [逐文件覆盖率](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/java-coverage.md>)
- 当前 OpenAPI 设计文档的 Redocly 检查有 20 条错误，其中 18 条来自 9 个查询的成功响应联合。Python 契约检查与变异快照通过。建议先统一两套规则对已定设计的解释。[20 个位置、证据及建议](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md>)
- 数据库允许作息例外时段引用不存在的例外修订。任务依赖的 Mapper 在局部写入前遍历全局父子路径，在 500 节点的单链样本中产生 124,750 个中间行。前者影响数据完整性，后者的实际耗时取决于数据分布。[迁移与 Mapper 证据](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/css-sql-mapper-ci.md>)
- 触屏上的备注操作入口初始全透明；决策加载骨架和复习说明引用了未定义的主题变量。三处均附有 Chromium 计算样式。[界面证据](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/css-sql-mapper-ci.md>)

## 分数与口径

原生综合分直接取各主程序导入 AI 盲审后的状态。Desloppify 将机械池与主观池分别按 25% 和 75% 加权。Objective 是原生机械分，Strict 计入已接受债务，Verified 使用工具的验证口径。分数保留了检测器的局限和盲审原判断。JaCoCo、PMD、Knip、编译器及复核反证另列。

| 程序 | 原生扫描文件 | Objective | Overall | Strict | Verified | 自动记录 | AI 原始记录 |
|---|---:|---:|---:|---:|---:|---:|---:|
| web | 302 | 79.3 | 83.2 | **83.2** | 79.3 | 464 | 45 |
| server | 620 | 71.5 | 80.6 | **80.6** | 71.5 | 1763 | 43 |
| local | 78 | 72.7 | 82.2 | **82.2** | 72.7 | 225 | 39 |

项目参考综合分由本报告计算。三个主程序按各自原生 Strict 和扫描文件数加权。辅助代码的 22 个文件按各语言文件数加权得到机械分 55.30，其共用 20 维 AI 评审按主程序相同的维度权重得到 81.21，按 25%／75% 合成为 74.73。合计 1022 个有评分的源文件。CSS、SQL、XML、CI 等补充对象只报告实际发现。Desloppify 本身只给分项目分数。

### 各维度得分

Web 的局部实现盲审评为 85.0，导入时工具提示该分数恰好与目标值相同。原始评分和两条源码证据均予保留，状态中没有分数重置。跨程序参考分宜按约数解读。

主程序单元格格式为“原生分数（AI 原始发现数）”。机械行只列原生分数。辅助列给出四种语言各自的原生机械分和整组辅助代码的 AI 分。

| 维度 | Web | Server | Local | 辅助工具 |
|---|---:|---:|---:|---|
| 代码质量 | 95.2 | 44.9 | 83.4 | bash 73.8、python 83.9、javascript 89.2、swift 100.0 |
| 安全 | 99.1 | 100.0 | 95.7 | bash 100.0、python 67.5、javascript 100.0、swift 100.0 |
| 文件健康 | 88.2 | 98.7 | 99.1 | bash 100.0、python 100.0、javascript 90.0、swift 100.0 |
| 重复度 | 99.5 | 86.5 | 97.0 | bash 100.0、python 100.0、javascript 100.0、swift — |
| 测试健康 | 5.5 | 0.0 | 0.0 | bash 0.4、python 0.0、javascript 1.3、swift — |
| 抽象适切性 | 88.0（3） | 82.0（2） | 91.0（2） | 83 |
| 机械生成式冗余 | 98.0（1） | 89.0（2） | 94.0（1） | 96 |
| API 接口一致性 | 81.0（2） | 87.0（2） | 81.0（3） | 85 |
| 授权一致性 | 88.0（1） | 95.0（1） | 94.0（1） | 94 |
| 契约一致性 | 81.0（3） | 88.0（2） | 87.0（2） | 67 |
| 约定一致性 | 87.0（1） | 92.0（1） | 92.0（1） | 88 |
| 跨模块架构 | 79.0（4） | 81.0（3） | 84.0（2） | 90 |
| 依赖健康 | 93.0（1） | 92.0（1） | 95.0（0） | 90 |
| 设计一致性 | 80.0（4） | 83.0（2） | 83.0（3） | 85 |
| 错误处理一致性 | 84.0（3） | 85.0（3） | 80.0（4） | 73 |
| 高层设计 | 87.0（2） | 82.0（2） | 82.0（2） | 88 |
| 迁移完整性 | 92.0（1） | 98.0（0） | 92.0（1） | 76 |
| 初始化耦合 | 87.0（2） | 89.0（2） | 91.0（1） | 77 |
| 逻辑清晰度 | 83.0（3） | 87.0（2） | 84.0（3） | 79 |
| 局部实现 | 85.0（2） | 84.0（2） | 89.0（1） | 79 |
| 模块协作 | 83.0（2） | 81.0（3） | 83.0（2） | 79 |
| 命名质量 | 90.0（2） | 89.0（3） | 91.0（2） | 92 |
| 包与目录组织 | 83.0（2） | 81.0（3） | 84.0（1） | 88 |
| 测试策略 | 78.0（2） | 85.0（3） | 82.0（3） | 76 |
| 类型安全 | 86.0（4） | 82.0（4） | 87.0（4） | 80 |
| 注释质量（补充） | 95.0 | 91.0 | 91.0 | 83 |
| 单文件授权与参数校验（补充） | 88.0 | 94.0 | 96.0 | 79 |

## 全部记录的索引

| 来源 | 条数 | 明细 |
|---|---:|---|
| 三个主程序的 Desloppify 自动检测 | 2,452 | [web](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-mechanical.md>) · [server](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-mechanical.md>) · [local](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-mechanical.md>) |
| 三个主程序的 AI 原始发现 | 127 | [web](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-ai.md>) · [server](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md>) · [local](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-ai.md>) |
| 辅助工具与脚本（含自身 AI 与额外检查） | 97 | [辅助工具完整明细](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md>) |
| PMD 7 Quickstart | 563 | [PMD 规则与源码位置](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-pmd-quickstart.md>) |
| PMD 6 项目规则已抑制记录 | 1 | [PMD 项目规则章节](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-pmd-quickstart.md>) |
| Knip 导出检查 | 77 | [逐导出符号](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/typescript-extra.md>) |
| TypeScript 评估配置及 Vite 包体积 | 2 | [TS-01、BUILD-01](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/typescript-extra.md>) |
| CSS、SQLite、MyBatis 和 CI 专项 | 8 | [8 项专项发现](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/css-sql-mapper-ci.md>) |
| 两项非默认 AI 维度（含辅助工具） | 11 | [全部可选维度发现](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/optional-ai.md>) |

**合计 3,338 条。** 主观维度占位任务、测试用例数量和 605 行覆盖率明细不重复计入。例如，PMD Quickstart 的 61 条未用导入与 Desloppify 重叠。AI 的重复项和被反证的条目保留了来源、纠正理由和原始建议。

### 主程序自动检测复核

| 复核结论 | Web | Server | Local |
|---|---:|---:|---:|
| 待核查 | 446 | 213 | 171 |
| 误报 | 13 | 880 | 34 |
| 符合结构约定 | 5 | 4 | 0 |
| 工具覆盖失真 | 0 | 605 | 0 |
| 已核对 | 0 | 61 | 0 |
| 符合命名约定 | 0 | 0 | 1 |
| 已核对评估健壮性 | 0 | 0 | 11 |
| 符合评估失败策略 | 0 | 0 | 5 |
| 已有 CLI 异常边界 | 0 | 0 | 3 |

### 主程序 AI 发现的复核状态

| 结论 | Web | Server | Local |
|---|---:|---:|---:|
| 原始盲审观察 | 15 | 19 | 15 |
| 与其他发现重叠 | 8 | 1 | 3 |
| 确认重复 | 6 | 3 | 7 |
| 反证成立 | 2 | 0 | 0 |
| 有条件成立 | 9 | 7 | 9 |
| 维护性建议 | 5 | 5 | 2 |
| 原结论已修正 | 0 | 3 | 0 |
| 符合已批准设计 | 0 | 1 | 0 |
| 文档问题 | 0 | 2 | 0 |
| 预防性改进 | 0 | 1 | 1 |
| 已按控制流核实 | 0 | 1 | 0 |
| 既有设计的调用说明 | 0 | 0 | 1 |
| 有前提的既有回退设计 | 0 | 0 | 1 |

“原始盲审观察”保留批次中的源码证据与置信度。复核优先覆盖授权、数据一致性、项目已定规则和跨维度重复。

“待核查”保留了观察、涉及的符号及核查建议。相似代码片段本身不足以判断两个业务契约应当合并。辅助代码的分项归因、去重数字及每条证据见其专章。

## 范围与复现

- 三个主程序分别从同一干净的 Git 修订导出到隔离目录。主扫描覆盖 302 个 Web TS/TSX 文件、620 个 Server Java 文件和 78 个 Local TS 文件。工具将 Local 的评估脚本计入生产区，Web 文件路由、Spring 注册和 MyBatis 反射会影响静态引用图。
- 对每个主程序分别执行 `desloppify --lang <语言> scan --profile full --path . --no-badge`、`status`、`next`、`review --prepare --no-retrospective` 和 `review --run-batches --runner codex --parallel`。三个程序各产生 20 个维度批次。逐条记录取全量状态和批次原始输出，覆盖命令默认省略的项目。
- 附加检查覆盖 7 个 Shell、5 个 Python、9 个 JavaScript、1 个 Swift 文件，49 个应用 CSS 和 1 个共享主题，11 个 SQL 迁移、15 个 Mapper XML 的 209 个语句及 1 个 CI 工作流。当前 OpenAPI 设计及坏样本由仓库自带校验器验证。第三方依赖、代理技能包、生成物和历史原型按用途排除。历史视觉参考按测试夹具处理。
- JDK 25 的 Maven 测试通过 70/70。Spotless 检查 618 个文件，需修改 0 个。项目 PMD 6 返回 `BUILD SUCCESS`，同时记录 499 次迭代上限错误。Desloppify 的 PMD 适配阶段记录 `tool_failed_unparsed_output`。已用 PMD 7.30.0 Quickstart 独立检查 620 个 Java 文件，0 个解析错误和 0 个配置错误。
- Web 与 Local 均构建成功。Web 单测 5/5，Local 在原快照上复跑隔离单测与集成测试 32/32（排除 launchd 系统注册套件）。Playwright 收集到 80 个文件的 340 项测试，打包 JAR 的冒烟测试通过 5/5。其余浏览器场景、正式发行安装和真实 launchd 服务运行未在本次执行。
- SQLite 按 V1 至 V11 顺序运行迁移，并检查外键和完整性。Mapper XML 完成静态解析和接口匹配。CSS 补查包含移动设备模拟。CI 本机预检通过，远程分支保护与运行器未核实。
- 仓库只新增本报告目录。隔离目录承载扫描状态、中间构建、测试环境与分析工具。本次未执行修复、重构、提交或推送。

机器可读的分数和计数见 [汇总 JSON](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/summary.json>)；辅助检查的标识和分组见 [辅助明细 JSON](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-results.json>)。
