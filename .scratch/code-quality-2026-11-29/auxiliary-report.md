# 辅助工具、安装和发行入口代码质量检查

覆盖 Bash/POSIX shell 与 Zsh 入口、Python 契约与运行时验证、JavaScript 辅助工具和本地测试，以及 Swift 字体预检。逐语言扫描隔离副本，AI 按 Desloppify 定义的 20 个维度复核源码、调用入口与规范。

留存 97 条原始记录。Desloppify 54 条，补充 Ruff 11 条，Redocly 20 条，AI 12 条。状态汇总为工具限制 2 条、误报 19 条、部分覆盖缺口 4 条、待核实 3 条、成立 43 条、部分成立 5 条、低收益建议 13 条、保守提示 8 条。成立、部分成立及部分覆盖缺口共 52 条，已识别的重复根因合并后为 33 组。

当前 OpenAPI 契约的 Redocly lint 失败，共 20 条。其中 18 条出自 9 个结果查询的成功响应联合，另两条分别涉及共享响应引用和可空数据的 schema 写法。Python 正向契约检查及 8 项变异快照通过，Redocly 坏样本快照通过。ADR 0014 允许编辑时手动执行契约 lint，因此该失败落在设计文档校验入口。

## 机械评分

| 语言 | 文件数 | 物理行数 | 文件健康 | 代码质量 | 重复 | 安全 | 测试健康 | Objective | 原始整体／严格 | 机械项 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| bash | 7 | 290 | 100.0 | 73.8 | 100.0 | 100.0 | 0.4 | 48.4 | 12.1／12.1 | 13 |
| python | 5 | 1083 | 100.0 | 83.9 | 100.0 | 67.5 | 0.0 | 53.7 | 13.4／13.4 | 34 |
| javascript | 9 | 1333 | 90.0 | 89.2 | 100.0 | 100.0 | 1.3 | 56.6 | 14.1／14.1 | 7 |
| swift | 1 | 20 | 100.0 | 100.0 | 未计分 | 100.0 | 未计分 | 100.0 | 25.0／25.0 | 0 |

合计 22 个源码文件、2726 个物理行。Bash 扫描纳入 Zsh，命令入口的扩展名仅在扫描副本中归一。Python 有 20 条待评分占位，已经从问题数排除。原始语言分使用各自的机械分母，其中保留了工具局限和误报。

## AI 主观评分

评分为针对辅助源码整体按主观审查包定义所得的补充评分。主观审查检索跨语言调用入口和约定，没有将该组跨语言评分导入单语言 Desloppify 状态。原始整体分使用工具尚未导入主观项的基线。

| 主观维度 | 分数 | 证据 |
| --- | ---: | --- |
| 命名质量 | 92.0 | 运行时探针函数名通常反映实际场景，--clock 的名称与实际始终运行行为存在偏差。 [server/src/test/runtime/setup_http.py:20](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:20>) |
| 逻辑清晰 | 79.0 | 进度判断当前阶段未完成，但允许仍处于阶段 01 时将阶段 10 标为完成。 [skills/goal-planning/scripts/planning-progress.mjs:71](</Users/silas/workspace/planloom/skills/goal-planning/scripts/planning-progress.mjs:71>) |
| 类型安全 | 80.0 | 规划进度的 JSON 在校验数组元素前访问其字段，非法空值产生通用 TypeError。 [skills/goal-planning/scripts/planning-progress.mjs:36](</Users/silas/workspace/planloom/skills/goal-planning/scripts/planning-progress.mjs:36>) |
| 契约一致性 | 67.0 | Python 接受成功响应 oneOf，Redocly 规则要求单一引用。安装基础版本声明也存在漂移。 [docs/contracts/redocly-plugin.mjs:38](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:38>) |
| 错误处理一致性 | 73.0 | 快照 SystemExit 跳过服务日志，finally 内清理失败也能替换原错误。 [server/src/test/runtime/setup_http.py:242](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:242>) |
| 抽象适配 | 83.0 | 处置与显示集中在一个函数，多个输入及恢复规则共享局部状态。 [skills/goal-planning/scripts/planning-progress.mjs:33](</Users/silas/workspace/planloom/skills/goal-planning/scripts/planning-progress.mjs:33>) |
| 生成式冗余模式 | 96.0 | 时钟探针的注释记录跨进程采样意图，抽查未见与实现重复的大量注释或无用生成层。 [server/src/test/runtime/setup_http.py:177](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:177>) |
| 高层结构 | 88.0 | 验证和发行沿不同入口组织，运行时启动探针同一函数汇聚建库、迁移、搬迁、重启。 [server/src/test/runtime/workspace_startup.py:455](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:455>) |
| 模块交接与集成 | 79.0 | ECJ 调用和统计通过复用 XML 文件交接，诊断可与本次子进程脱钩。 [server/.mvn/ecj-report.py:97](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:97>) |
| 函数实现清晰度 | 79.0 | 画板差异算法简短，成员判断使用 in 导致原型同名删除仍被排入检查。 [docs/design/frontend/tools/jsx-diff.mjs:22](</Users/silas/workspace/planloom/docs/design/frontend/tools/jsx-diff.mjs:22>) |
| 跨模块结构 | 90.0 | 执行与发布脚本复用同一个工具链预检，调用方向直接。 [scripts/verify.sh:15](</Users/silas/workspace/planloom/scripts/verify.sh:15>) |
| 初始化耦合 | 77.0 | 发行编译写进现有 local/dist 并整目录复制；编译输入与残留输出共享环境。 [local/release/build.sh:24](</Users/silas/workspace/planloom/local/release/build.sh:24>) |
| 规约偏差 | 88.0 | 命令脚本按项目中文消息约定输出，但 Python 文档工具导入布局与 Ruff 配置有 5 处偏差。 [docs/contracts/contract-checks.py:11](</Users/silas/workspace/planloom/docs/contracts/contract-checks.py:11>) |
| 依赖健康 | 90.0 | 契约 lint 依赖与 Python 依赖版本固定。发行依赖由锁文件提取，但 Node 最低版本参数重复维护。 [docs/contracts/requirements.txt:2](</Users/silas/workspace/planloom/docs/contracts/requirements.txt:2>) |
| 测试策略 | 76.0 | 契约检查已有 8 项变异快照与坏样本，成功联合结果和共享响应缺少正例。 [docs/contracts/contract-checks-mutations.py:58](</Users/silas/workspace/planloom/docs/contracts/contract-checks-mutations.py:58>) |
| 接口一致性 | 85.0 | 契约检查器从命令行读取参数，直接把路径结构当作 operation 流。 [docs/contracts/contract-checks.py:36](</Users/silas/workspace/planloom/docs/contracts/contract-checks.py:36>) |
| 权限使用一致性 | 94.0 | 本地探针使用隔离的环境与回环接口，评估范围内无业务授权决策入口。 [server/src/test/runtime/setup_http.py:45](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:45>) |
| 迁移完整度 | 76.0 | 业务时钟验证始终执行；--clock 被保留但没有接入分支。 [server/src/test/runtime/setup_http.py:20](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:20>) |
| 目录组织 | 88.0 | 契约脚本与配置相邻，安装和发行在独立入口，较大运行时探针共享基础设施和场景。 [server/src/test/runtime/workspace_startup.py:102](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:102>) |
| 设计一致性 | 85.0 | 逐语言工具和探针路径独立，进度的业务校验和展示责任仍集中。 [skills/goal-planning/scripts/planning-progress.mjs:81](</Users/silas/workspace/planloom/skills/goal-planning/scripts/planning-progress.mjs:81>) |

## 覆盖及验证

- Desloppify 1.0 各语言独立完成完整扫描、next、status、review --prepare --no-retrospective。重复检测使用隔离环境 jscpd 5.4.3。
- JavaScript 使用 ESLint 10.16.0 的临时正确性规则，检测重复键、常量条件、不可达代码、冗余布尔转换和未用变量。9 个 .mjs 通过 Node 语法检查。
- ShellCheck 0.11.0 指定 Bash 方言后通过。两份 .command 和发行脚本通过 zsh -n；本地 CLI shim 通过 sh -n。
- SwiftLint 0.65.1 独立检查唯一 Swift 文件，结果 0 个违规，Desloppify Swift 重扫报告覆盖完整。swiftc -typecheck 通过，仓库预检 bash scripts/verify.sh --preflight 在本机真实字体环境通过。
- 补充 Ruff 0.16.8 环境规则检查共 11 条。仓库内 Redocly 2.78.0 的真实契约 lint 失败，坏样本快照通过；Python 正向检查及变异快照通过。规划进度和 JSX 差异已用无副作用的直接调用复核。
- 本附录未运行发行安装、launchd 运行时探针或 OpenAPI 历史基线兼容性命令。其他报告章节可覆盖共用工作流、SQL 和主程序。

## 逐项记录

### AUX-DS-001 · ShellCheck 不支持 Zsh 发行脚本

- 状态和原始标识。工具限制 · `shellcheck_warning::local/release/build.sh::shellcheck_warning::1`
- 证据。SC1071 指向 #!/bin/zsh -f，Zsh 自身语法检查通过。 [local/release/build.sh:1](</Users/silas/workspace/planloom/local/release/build.sh:1>)
- 修复建议。为 POSIX/Bash 和 Zsh 配置各自检查，保留 Zsh 语法与运行验证。

### AUX-DS-002 · 共用脚本片段缺少 ShellCheck 方言信息

- 状态和原始标识。工具限制 · `shellcheck_warning::scripts/toolchain.sh::shellcheck_warning::1`
- 证据。SC2148 出现在由 Bash 和 Zsh 加载的 shell 片段。指定 Bash 方言后通过 ShellCheck。 [scripts/toolchain.sh:1](</Users/silas/workspace/planloom/scripts/toolchain.sh:1>)
- 修复建议。从已声明 shell 方言的调用入口检查公用片段。

### AUX-DS-003 · 检测器把入口文件报告为无导入者的孤立文件

- 状态和原始标识。误报 · `orphaned::安装 AI 集成.sh`
- 证据。发行脚本把此 .command 复制为独立用户入口。 [安装 AI 集成.command:1](</Users/silas/workspace/planloom/安装 AI 集成.command:1>) · [local/release/build.sh:51](</Users/silas/workspace/planloom/local/release/build.sh:51>)
- 修复建议。在扫描中登记此入口或配置依赖。

### AUX-DS-004 · 检测器把入口文件报告为无导入者的孤立文件

- 状态和原始标识。误报 · `orphaned::local/release/build.sh`
- 证据。工程文档列为正式发行入口。 [local/release/build.sh:1](</Users/silas/workspace/planloom/local/release/build.sh:1>) · [docs/engineering/verification.md:18](</Users/silas/workspace/planloom/docs/engineering/verification.md:18>)
- 修复建议。在扫描中登记此入口或配置依赖。

### AUX-DS-005 · 检测器把入口文件报告为无导入者的孤立文件

- 状态和原始标识。误报 · `orphaned::安装 Planloom.sh`
- 证据。发行脚本把此 .command 复制为独立用户入口。 [安装 Planloom.command:1](</Users/silas/workspace/planloom/安装 Planloom.command:1>) · [local/release/build.sh:51](</Users/silas/workspace/planloom/local/release/build.sh:51>)
- 修复建议。在扫描中登记此入口或配置依赖。

### AUX-DS-006 · 检测器把入口文件报告为无导入者的孤立文件

- 状态和原始标识。误报 · `orphaned::docs/contracts/check-breaking.sh`
- 证据。Bash 脚本直接执行对历史基线的版本差异检查。 [docs/contracts/check-breaking.sh:1](</Users/silas/workspace/planloom/docs/contracts/check-breaking.sh:1>) · [docs/contracts/check-breaking.sh:16](</Users/silas/workspace/planloom/docs/contracts/check-breaking.sh:16>)
- 修复建议。在扫描中登记此入口或配置依赖。

### AUX-DS-007 · 扫描器报告文件缺少对应测试

- 状态和原始标识。误报 · `test_coverage::安装 AI 集成.sh`
- 证据。测试直接运行快捷入口，验证目录提示和默认值。 [安装 AI 集成.command:1](</Users/silas/workspace/planloom/安装 AI 集成.command:1>) · [local/test/planloom-integrations.test.mjs:212](</Users/silas/workspace/planloom/local/test/planloom-integrations.test.mjs:212>)
- 修复建议。登记脚本到已有测试的映射。

### AUX-DS-008 · 扫描器报告文件缺少对应测试

- 状态和原始标识。误报 · `test_coverage::scripts/verify.sh`
- 证据。仓库验证自身由本脚本调度，自动测试映射未识别执行入口。 [scripts/verify.sh:1](</Users/silas/workspace/planloom/scripts/verify.sh:1>) · [docs/engineering/verification.md:20](</Users/silas/workspace/planloom/docs/engineering/verification.md:20>)
- 修复建议。保留实际入口验证，对变动的阶段加入独立故障快照。

### AUX-DS-009 · 扫描器报告文件缺少对应测试

- 状态和原始标识。部分覆盖缺口 · `test_coverage::local/release/build.sh`
- 证据。常规 npm run verify 检查打包 JAR 和本地运行路径，缺少完整发行清单以及重复编译干扰的回归。 [local/release/build.sh:1](</Users/silas/workspace/planloom/local/release/build.sh:1>) · [local/release/build.sh:39](</Users/silas/workspace/planloom/local/release/build.sh:39>)
- 修复建议。在独立目录运行发行烟测，校验包文件清单和旧产物隔离。

### AUX-DS-010 · 扫描器报告文件缺少对应测试

- 状态和原始标识。部分覆盖缺口 · `test_coverage::scripts/toolchain.sh`
- 证据。常规验证调用预检，脚本的 Node/JDK 错误分支缺少独立夹具。 [scripts/toolchain.sh:1](</Users/silas/workspace/planloom/scripts/toolchain.sh:1>) · [scripts/verify.sh:17](</Users/silas/workspace/planloom/scripts/verify.sh:17>)
- 修复建议。用受控 PATH 和命令替身覆盖版本及缺失诊断。

### AUX-DS-011 · 扫描器报告文件缺少对应测试

- 状态和原始标识。部分覆盖缺口 · `test_coverage::安装 Planloom.sh`
- 证据。正式安装测试从 dist/install-planloom.js 进入，Finder/终端的 Java 与 Node 发现分支在此测试之外。 [安装 Planloom.command:1](</Users/silas/workspace/planloom/安装 Planloom.command:1>) · [local/test/install-planloom.test.mjs:42](</Users/silas/workspace/planloom/local/test/install-planloom.test.mjs:42>)
- 修复建议。借助受控 launcher 环境验证缺失程序、交互输入及转发。

### AUX-DS-012 · 扫描器报告文件缺少对应测试

- 状态和原始标识。部分覆盖缺口 · `test_coverage::local/bin/planloom.sh`
- 证据。CLI 测试直接启动 dist/planloom.js。POSIX shim 的 plist 读取、Node 失效和参数转发缺少覆盖。 [local/bin/planloom:1](</Users/silas/workspace/planloom/local/bin/planloom:1>) · [local/test/planloom-cli.test.mjs:20](</Users/silas/workspace/planloom/local/test/planloom-cli.test.mjs:20>)
- 修复建议。用受控已安装目录验证入口成功转发和不可执行程序错误。

### AUX-DS-013 · 扫描器报告文件缺少对应测试

- 状态和原始标识。待核实 · `test_coverage::docs/contracts/check-breaking.sh`
- 证据。脚本验证 oasdiff 指定版本并读取历史标签，静态审查未发现独立负例。 [docs/contracts/check-breaking.sh:1](</Users/silas/workspace/planloom/docs/contracts/check-breaking.sh:1>) · [docs/contracts/check-breaking.sh:4](</Users/silas/workspace/planloom/docs/contracts/check-breaking.sh:4>)
- 修复建议。如继续维护，用只读固定基线夹具覆盖版本错误和缺失标签。

### AUX-DS-014 · 启动探针集中多个不同的运行场景

- 状态和原始标识。成立 · `structural::server/src/test/runtime/workspace_startup.py`
- 证据。文件共 542 行，复用 Job 先后处理建库、迁移、搬迁、非受管与受管重启。 [server/src/test/runtime/workspace_startup.py:455](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:455>)
- 修复建议。沿启动与迁移、搬迁、重启拆分观测函数或文件，保留共用夹具。

### AUX-DS-015 · 时钟探针单函数包含过多不同观测

- 状态和原始标识。成立 · `structural::server/src/test/runtime/setup_http.py`
- 证据。verify_clock 共 138 行，包含时钟推进、错误输入、进程内采样、数据库忙等待和 ID 时钟，复杂度 94。 [server/src/test/runtime/setup_http.py:104](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:104>)
- 修复建议。沿时钟状态、请求内采样和写入时钟隔离拆分观测，保持相同 JSON 快照。

### AUX-DS-016 · 检测器把入口文件报告为无导入者的孤立文件

- 状态和原始标识。误报 · `orphaned::server/.mvn/ecj-report.py`
- 证据。具有显式 __main__ 入口。 [server/.mvn/ecj-report.py:1](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:1>) · [server/.mvn/ecj-report.py:114](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:114>)
- 修复建议。在扫描中登记此入口或配置依赖。

### AUX-DS-017 · 检测器把入口文件报告为无导入者的孤立文件

- 状态和原始标识。误报 · `orphaned::docs/contracts/contract-checks.py`
- 证据。由 npm run check 直接执行。 [docs/contracts/contract-checks.py:1](</Users/silas/workspace/planloom/docs/contracts/contract-checks.py:1>) · [docs/contracts/package.json:7](</Users/silas/workspace/planloom/docs/contracts/package.json:7>)
- 修复建议。在扫描中登记此入口或配置依赖。

### AUX-DS-018 · 检测器把入口文件报告为无导入者的孤立文件

- 状态和原始标识。误报 · `orphaned::docs/contracts/contract-checks-mutations.py`
- 证据。由 npm run check:mutations 直接执行。 [docs/contracts/contract-checks-mutations.py:1](</Users/silas/workspace/planloom/docs/contracts/contract-checks-mutations.py:1>) · [docs/contracts/package.json:8](</Users/silas/workspace/planloom/docs/contracts/package.json:8>)
- 修复建议。在扫描中登记此入口或配置依赖。

### AUX-DS-019 · 扫描器报告文件缺少对应测试

- 状态和原始标识。误报 · `test_coverage::docs/contracts/contract-checks-mutations.py::untested_critical`
- 证据。此项是检查器的测试驱动，其输出与版本化预期文本比较。 [docs/contracts/contract-checks-mutations.py:1](</Users/silas/workspace/planloom/docs/contracts/contract-checks-mutations.py:1>) · [docs/contracts/package.json:8](</Users/silas/workspace/planloom/docs/contracts/package.json:8>)
- 修复建议。将驱动纳入 test zone，保留正反例快照。

### AUX-DS-020 · 扫描器报告文件缺少对应测试

- 状态和原始标识。待核实 · `test_coverage::server/.mvn/ecj-report.py::untested_module`
- 证据。统计和失败回退读取 XML，本次未发现固定 XML 的用例。 [server/.mvn/ecj-report.py:1](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:1>) · [server/.mvn/ecj-report.py:50](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:50>)
- 修复建议。为统计及 ECJ 无报告场景加入最小可重复输入。

### AUX-DS-021 · 扫描器报告文件缺少对应测试

- 状态和原始标识。误报 · `test_coverage::docs/contracts/contract-checks.py::untested_module`
- 证据。相邻脚本包含 8 个负例，所测输出的快照已通过。 [docs/contracts/contract-checks.py:1](</Users/silas/workspace/planloom/docs/contracts/contract-checks.py:1>) · [docs/contracts/contract-checks-mutations.py:58](</Users/silas/workspace/planloom/docs/contracts/contract-checks-mutations.py:58>)
- 修复建议。登记工具入口到整体负例的映射。

### AUX-DS-022 · 外部进程的等待期限需要核对

- 状态和原始标识。成立 · `smells::docs/contracts/contract-checks-mutations.py::subprocess_no_timeout`
- 证据。检测到 1 处，扫描器给出的行号为 67。 subprocess.run 未提供 timeout，异常阻塞将令调用者持续等待。 [docs/contracts/contract-checks-mutations.py:67](</Users/silas/workspace/planloom/docs/contracts/contract-checks-mutations.py:67>)
- 修复建议。设置合理超时，报告命令、阶段与临时报告路径。

### AUX-DS-023 · 外部进程的等待期限需要核对

- 状态和原始标识。成立 · `smells::server/.mvn/ecj-report.py::subprocess_no_timeout`
- 证据。检测到 3 处，扫描器给出的行号为 84, 87, 105。 subprocess.run 未提供 timeout，异常阻塞将令调用者持续等待。 [server/.mvn/ecj-report.py:84](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:84>) · [server/.mvn/ecj-report.py:87](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:87>) · [server/.mvn/ecj-report.py:105](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:105>)
- 修复建议。设置合理超时，报告命令、阶段与临时报告路径。

### AUX-DS-024 · 外部进程的等待期限需要核对

- 状态和原始标识。部分成立 · `smells::server/src/test/runtime/setup_http.py::subprocess_no_timeout`
- 证据。检测到 2 处，扫描器给出的行号为 45, 170。 JAR 初始轮询有期限，JDI 的握手 readline 依赖子进程主动超时。 [server/src/test/runtime/setup_http.py:45](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:45>) · [server/src/test/runtime/setup_http.py:170](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:170>)
- 修复建议。父进程也应为握手、测试、清理设置统一期限，并附阶段诊断。

### AUX-DS-025 · 外部进程的等待期限需要核对

- 状态和原始标识。部分成立 · `smells::server/src/test/runtime/workspace_startup.py::subprocess_no_timeout`
- 证据。检测到 2 处，扫描器给出的行号为 216, 410。 216 行调用 subprocess.check_output 读取 /bin/ps，没有设置 timeout，外层单调时钟期限无法中断正在阻塞的调用。410 行子进程已有有界 wait 和清理。 [server/src/test/runtime/workspace_startup.py:216](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:216>) · [server/src/test/runtime/workspace_startup.py:410](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:410>)
- 修复建议。为 /bin/ps 设置受全局期限约束的 timeout，并保持进程暂停状态失败时的清理。

### AUX-DS-026 · 轮询异常被忽略，最终超时缺少最后一次错误上下文

- 状态和原始标识。部分成立 · `smells::server/src/test/runtime/setup_http.py::silent_except`
- 证据。检测到 1 处，扫描器给出的行号为 58。 启动和迁移轮询忽略短时 OSError 或 FileNotFoundError，清理也容忍已退出进程的 ProcessLookupError。 [server/src/test/runtime/setup_http.py:58](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:58>)
- 修复建议。保留短暂故障重试，在最终超时附最近异常，无须记录每次正常轮询。

### AUX-DS-027 · 轮询异常被忽略，最终超时缺少最后一次错误上下文

- 状态和原始标识。部分成立 · `smells::server/src/test/runtime/workspace_startup.py::silent_except`
- 证据。检测到 4 处，扫描器给出的行号为 186, 210, 418, 449。 启动和迁移轮询忽略短时 OSError 或 FileNotFoundError，清理也容忍已退出进程的 ProcessLookupError。 [server/src/test/runtime/workspace_startup.py:186](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:186>) · [server/src/test/runtime/workspace_startup.py:210](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:210>) · [server/src/test/runtime/workspace_startup.py:418](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:418>) · [server/src/test/runtime/workspace_startup.py:449](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:449>)
- 修复建议。保留短暂故障重试，在最终超时附最近异常，无须记录每次正常轮询。

### AUX-DS-028 · 校验入口与模块加载耦合

- 状态和原始标识。部分成立 · `smells::docs/contracts/contract-checks.py::sys_exit_in_library`
- 证据。检测到 1 处，扫描器给出的行号为 99。 当前是命令行入口，sys.exit 正常返回脚本退出状态，但导入模块仍会运行校验。 [docs/contracts/contract-checks.py:99](</Users/silas/workspace/planloom/docs/contracts/contract-checks.py:99>)
- 修复建议。定义 main(argv) 与 __main__ 守卫，校验函数返回诊断集合。

### AUX-DS-029 · 工具或测试辅助函数的输入输出未明确标注

- 状态和原始标识。成立 · `smells::server/.mvn/ecj-report.py::annotation_quality`
- 证据。检测到 3 处，扫描器给出的行号为 19, 50, 69。 路径、进程、字典或响应三元组依靠调用约定。 [server/.mvn/ecj-report.py:19](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:19>) · [server/.mvn/ecj-report.py:50](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:50>) · [server/.mvn/ecj-report.py:69](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:69>)
- 修复建议。优先为跨函数共享的路径、进程、HTTP 观察和结果形状补具体注解。

### AUX-DS-030 · 工具或测试辅助函数的输入输出未明确标注

- 状态和原始标识。低收益建议 · `smells::server/src/test/runtime/setup_http.py::annotation_quality`
- 证据。检测到 3 处，扫描器给出的行号为 32, 63, 104。 路径、进程、字典或响应三元组依靠调用约定。 [server/src/test/runtime/setup_http.py:32](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:32>) · [server/src/test/runtime/setup_http.py:63](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:63>) · [server/src/test/runtime/setup_http.py:104](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:104>)
- 修复建议。优先为跨函数共享的路径、进程、HTTP 观察和结果形状补具体注解。

### AUX-DS-031 · 工具或测试辅助函数的输入输出未明确标注

- 状态和原始标识。低收益建议 · `smells::server/src/test/runtime/workspace_startup.py::annotation_quality`
- 证据。检测到 16 处，扫描器给出的行号为 44, 69, 84, 121, 141, 152, 176, 202, 234, 253。 路径、进程、字典或响应三元组依靠调用约定。 [server/src/test/runtime/workspace_startup.py:44](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:44>) · [server/src/test/runtime/workspace_startup.py:69](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:69>) · [server/src/test/runtime/workspace_startup.py:84](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:84>) · [server/src/test/runtime/workspace_startup.py:121](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:121>) · [server/src/test/runtime/workspace_startup.py:141](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:141>) · [server/src/test/runtime/workspace_startup.py:152](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:152>) · [server/src/test/runtime/workspace_startup.py:176](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:176>) · [server/src/test/runtime/workspace_startup.py:202](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:202>) · [server/src/test/runtime/workspace_startup.py:234](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:234>) · [server/src/test/runtime/workspace_startup.py:253](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:253>)
- 修复建议。优先为跨函数共享的路径、进程、HTTP 观察和结果形状补具体注解。

### AUX-DS-032 · 测试夹具直接写入文件

- 状态和原始标识。误报 · `smells::server/src/test/runtime/setup_http.py::unsafe_file_write`
- 证据。检测到 2 处，扫描器给出的行号为 29, 35。 发生于一次性测试目录。test-clock.next 使用 replace 原子发布，其余主要是服务启动前或停止后的夹具准备。 [server/src/test/runtime/setup_http.py:29](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:29>) · [server/src/test/runtime/setup_http.py:35](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:35>)
- 修复建议。对确有并发读写的夹具保留原子替换。

### AUX-DS-033 · 测试夹具直接写入文件

- 状态和原始标识。误报 · `smells::server/src/test/runtime/workspace_startup.py::unsafe_file_write`
- 证据。检测到 8 处，扫描器给出的行号为 113, 126, 260, 270, 313, 348, 384, 482。 发生于一次性测试目录。test-clock.next 使用 replace 原子发布，其余主要是服务启动前或停止后的夹具准备。 [server/src/test/runtime/workspace_startup.py:113](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:113>) · [server/src/test/runtime/workspace_startup.py:126](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:126>) · [server/src/test/runtime/workspace_startup.py:260](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:260>) · [server/src/test/runtime/workspace_startup.py:270](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:270>) · [server/src/test/runtime/workspace_startup.py:313](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:313>) · [server/src/test/runtime/workspace_startup.py:348](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:348>) · [server/src/test/runtime/workspace_startup.py:384](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:384>) · [server/src/test/runtime/workspace_startup.py:482](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:482>)
- 修复建议。对确有并发读写的夹具保留原子替换。

### AUX-DS-034 · 探针固定使用回环地址

- 状态和原始标识。误报 · `smells::server/src/test/runtime/setup_http.py::hardcoded_url`
- 证据。检测到 2 处，扫描器给出的行号为 67, 70。 URL 使用回环地址和临时端口，配合本地服务 Host 与 Origin 校验。 [server/src/test/runtime/setup_http.py:67](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:67>) · [server/src/test/runtime/setup_http.py:70](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:70>)
- 修复建议。保留回环约束。出现地址构造漂移时集中 URL 与 Origin 推导。

### AUX-DS-035 · 探针固定使用回环地址

- 状态和原始标识。误报 · `smells::server/src/test/runtime/workspace_startup.py::hardcoded_url`
- 证据。检测到 1 处，扫描器给出的行号为 160。 URL 使用回环地址和临时端口，配合本地服务 Host 与 Origin 校验。 [server/src/test/runtime/workspace_startup.py:160](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:160>)
- 修复建议。保留回环约束。出现地址构造漂移时集中 URL 与 Origin 推导。

### AUX-DS-036 · 测试逻辑使用了未命名的数量或容差

- 状态和原始标识。低收益建议 · `smells::server/src/test/runtime/setup_http.py::magic_number`
- 证据。检测到 2 处，扫描器给出的行号为 208, 223。 常数分别表示每日毫秒数及 Snowflake 容差，或迁移载荷和日志截取尺寸。 [server/src/test/runtime/setup_http.py:208](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:208>) · [server/src/test/runtime/setup_http.py:223](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:223>)
- 修复建议。按语义和单位命名数值，同时保留其选择依据。

### AUX-DS-037 · 测试逻辑使用了未命名的数量或容差

- 状态和原始标识。低收益建议 · `smells::server/src/test/runtime/workspace_startup.py::magic_number`
- 证据。检测到 2 处，扫描器给出的行号为 250, 523。 常数分别表示每日毫秒数及 Snowflake 容差，或迁移载荷和日志截取尺寸。 [server/src/test/runtime/workspace_startup.py:250](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:250>) · [server/src/test/runtime/workspace_startup.py:523](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:523>)
- 修复建议。按语义和单位命名数值，同时保留其选择依据。

### AUX-DS-038 · 运行时探针共享模块级可变资源列表 logs

- 状态和原始标识。成立 · `global_mutable_config::server/src/test/runtime/setup_http.py::logs`
- 证据。资源在第 38 行加入模块级列表，并在模块尾部 finally 中释放。运行状态和清理状态共享模块生命周期。 [server/src/test/runtime/setup_http.py:25](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:25>) · [server/src/test/runtime/setup_http.py:38](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:38>) · [server/src/test/runtime/setup_http.py:249](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:249>)
- 修复建议。把可变状态移到单次运行的资源上下文，由入口负责关闭。

### AUX-DS-039 · 运行时探针共享模块级可变资源列表 children

- 状态和原始标识。成立 · `global_mutable_config::server/src/test/runtime/setup_http.py::children`
- 证据。资源在第 48 行加入模块级列表，并在模块尾部 finally 中释放。运行状态和清理状态共享模块生命周期。 [server/src/test/runtime/setup_http.py:24](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:24>) · [server/src/test/runtime/setup_http.py:48](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:48>) · [server/src/test/runtime/setup_http.py:249](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:249>)
- 修复建议。把可变状态移到单次运行的资源上下文，由入口负责关闭。

### AUX-DS-040 · Bandit B404 标记 subprocess 导入或调用

- 状态和原始标识。保守提示 · `security::docs/contracts/contract-checks-mutations.py::security::B404::docs/contracts/contract-checks-mutations.py::7`
- 证据。命令使用显式 argv 且未启动 shell，入口为当前 Python、仓库 Maven 包装器，或操作者配置的 JDK 与 VS Code ECJ。本次静态路径未发现来自远程请求的输入。 [docs/contracts/contract-checks-mutations.py:7](</Users/silas/workspace/planloom/docs/contracts/contract-checks-mutations.py:7>)
- 修复建议。维持显式参数和可执行文件来源约束，在检查资产中记录调用上下文。

### AUX-DS-041 · Bandit B603 标记 subprocess 导入或调用

- 状态和原始标识。保守提示 · `security::docs/contracts/contract-checks-mutations.py::security::B603::docs/contracts/contract-checks-mutations.py::67`
- 证据。命令使用显式 argv 且未启动 shell，入口为当前 Python、仓库 Maven 包装器，或操作者配置的 JDK 与 VS Code ECJ。本次静态路径未发现来自远程请求的输入。 [docs/contracts/contract-checks-mutations.py:67](</Users/silas/workspace/planloom/docs/contracts/contract-checks-mutations.py:67>)
- 修复建议。维持显式参数和可执行文件来源约束，在检查资产中记录调用上下文。

### AUX-DS-042 · Bandit B404 标记 subprocess 导入或调用

- 状态和原始标识。保守提示 · `security::server/.mvn/ecj-report.py::security::B404::server/.mvn/ecj-report.py::9`
- 证据。命令使用显式 argv 且未启动 shell，入口为当前 Python、仓库 Maven 包装器，或操作者配置的 JDK 与 VS Code ECJ。本次静态路径未发现来自远程请求的输入。 [server/.mvn/ecj-report.py:9](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:9>)
- 修复建议。维持显式参数和可执行文件来源约束，在检查资产中记录调用上下文。

### AUX-DS-043 · Bandit B405 标记 ElementTree XML 解析

- 状态和原始标识。保守提示 · `security::server/.mvn/ecj-report.py::security::B405::server/.mvn/ecj-report.py::11`
- 证据。XML 默认由本地 ECJ 进程生成，入口不接收任意 XML 路径。重复使用旧报告的问题见 AI 项。 [server/.mvn/ecj-report.py:11](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:11>)
- 修复建议。确认报告来源和权限。如果将来需要接收外部 XML，使用限制实体扩展的解析器。

### AUX-DS-044 · Bandit B314 标记 ElementTree XML 解析

- 状态和原始标识。保守提示 · `security::server/.mvn/ecj-report.py::security::B314::server/.mvn/ecj-report.py::53`
- 证据。XML 默认由本地 ECJ 进程生成，入口不接收任意 XML 路径。重复使用旧报告的问题见 AI 项。 [server/.mvn/ecj-report.py:53](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:53>)
- 修复建议。确认报告来源和权限。如果将来需要接收外部 XML，使用限制实体扩展的解析器。

### AUX-DS-045 · Bandit B603 标记 subprocess 导入或调用

- 状态和原始标识。保守提示 · `security::server/.mvn/ecj-report.py::security::B603::server/.mvn/ecj-report.py::84`
- 证据。命令使用显式 argv 且未启动 shell，入口为当前 Python、仓库 Maven 包装器，或操作者配置的 JDK 与 VS Code ECJ。本次静态路径未发现来自远程请求的输入。 [server/.mvn/ecj-report.py:84](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:84>)
- 修复建议。维持显式参数和可执行文件来源约束，在检查资产中记录调用上下文。

### AUX-DS-046 · Bandit B603 标记 subprocess 导入或调用

- 状态和原始标识。保守提示 · `security::server/.mvn/ecj-report.py::security::B603::server/.mvn/ecj-report.py::87`
- 证据。命令使用显式 argv 且未启动 shell，入口为当前 Python、仓库 Maven 包装器，或操作者配置的 JDK 与 VS Code ECJ。本次静态路径未发现来自远程请求的输入。 [server/.mvn/ecj-report.py:87](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:87>)
- 修复建议。维持显式参数和可执行文件来源约束，在检查资产中记录调用上下文。

### AUX-DS-047 · Bandit B603 标记 subprocess 导入或调用

- 状态和原始标识。保守提示 · `security::server/.mvn/ecj-report.py::security::B603::server/.mvn/ecj-report.py::105`
- 证据。命令使用显式 argv 且未启动 shell，入口为当前 Python、仓库 Maven 包装器，或操作者配置的 JDK 与 VS Code ECJ。本次静态路径未发现来自远程请求的输入。 [server/.mvn/ecj-report.py:105](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:105>)
- 修复建议。维持显式参数和可执行文件来源约束，在检查资产中记录调用上下文。

### AUX-DS-048 · 单文件集中多个安装和并发场景

- 状态和原始标识。成立 · `structural::local/test/planloom-integrations.test.mjs`
- 证据。测试文件 595 行，串联路径、TOML、锁、恢复与 Claude Code 的用例。 [local/test/planloom-integrations.test.mjs:77](</Users/silas/workspace/planloom/local/test/planloom-integrations.test.mjs:77>)
- 修复建议。按客户端和共享安装语义分出测试，只复用已有共同夹具。

### AUX-DS-049 · 进度函数同时承担输入校验、阶段规则和渲染

- 状态和原始标识。成立 · `structural::skills/goal-planning/scripts/planning-progress.mjs`
- 证据。文件 122 行，最长函数 81 行，扫描器复杂度 73。renderPlanningProgress 负责输入形状、多目标、阶段闭合、恢复、输出。 [skills/goal-planning/scripts/planning-progress.mjs:33](</Users/silas/workspace/planloom/skills/goal-planning/scripts/planning-progress.mjs:33>)
- 修复建议。拆开输入形状校验、状态规则验证与渲染，保留输出契约。

### AUX-DS-050 · 检测器把入口文件报告为无导入者的孤立文件

- 状态和原始标识。误报 · `orphaned::docs/contracts/redocly-plugin.mjs`
- 证据。由 Redocly 插件配置加载。 [docs/contracts/redocly-plugin.mjs:1](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:1>) · [docs/contracts/redocly.yaml:2](</Users/silas/workspace/planloom/docs/contracts/redocly.yaml:2>)
- 修复建议。在扫描中登记此入口或配置依赖。

### AUX-DS-051 · 检测器把入口文件报告为无导入者的孤立文件

- 状态和原始标识。误报 · `orphaned::docs/design/frontend/tools/jsx-diff.mjs`
- 证据。源文件有命令行执行分支，文件头给出调用方式。 [docs/design/frontend/tools/jsx-diff.mjs:1](</Users/silas/workspace/planloom/docs/design/frontend/tools/jsx-diff.mjs:1>) · [docs/design/frontend/tools/jsx-diff.mjs:26](</Users/silas/workspace/planloom/docs/design/frontend/tools/jsx-diff.mjs:26>)
- 修复建议。在扫描中登记此入口或配置依赖。

### AUX-DS-052 · 扫描器报告文件缺少对应测试

- 状态和原始标识。误报 · `test_coverage::docs/contracts/redocly-plugin.mjs::untested_module`
- 证据。单独坏样本的诊断快照通过，合法 oneOf 和共享响应未被夹具覆盖。 [docs/contracts/redocly-plugin.mjs:1](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:1>) · [docs/contracts/package.json:6](</Users/silas/workspace/planloom/docs/contracts/package.json:6>)
- 修复建议。保留坏样本，并按 Redocly 诊断补充有效契约形态。

### AUX-DS-053 · 扫描器报告文件缺少对应测试

- 状态和原始标识。待核实 · `test_coverage::docs/design/frontend/tools/jsx-diff.mjs::untested_module`
- 证据。模块公开 jsxDiff，本次未发现验证新增、删除、全量检查的用例。 [docs/design/frontend/tools/jsx-diff.mjs:1](</Users/silas/workspace/planloom/docs/design/frontend/tools/jsx-diff.mjs:1>) · [docs/design/frontend/tools/jsx-diff.mjs:12](</Users/silas/workspace/planloom/docs/design/frontend/tools/jsx-diff.mjs:12>)
- 修复建议。用最小 JSON 固定输出快照，覆盖原型同名和输入变化。

### AUX-DS-054 · 快照测试被检测为测试风格问题

- 状态和原始标识。误报 · `test_coverage::skills/goal-planning/scripts/planning-progress.mjs::snapshot_heavy::goal-planning-progress.test.mjs`
- 证据。扫描发现 5 个快照和 5 次断言。对应测试覆盖阶段缺失、多目标处置、暂缓、待写和待核实。仓库要求所有测试遵循 Expect Test。 [skills/goal-planning/scripts/planning-progress.mjs:33](</Users/silas/workspace/planloom/skills/goal-planning/scripts/planning-progress.mjs:33>) · [local/test/goal-planning-progress.test.mjs:13](</Users/silas/workspace/planloom/local/test/goal-planning-progress.test.mjs:13>) · [AGENTS.md:43](</Users/silas/workspace/planloom/AGENTS.md:43>)
- 修复建议。按行为边界评价覆盖，停止使用与仓库约定冲突的快照比例判定。

### AUX-RU-001 · 导入分组或顺序不符合 Ruff 规则

- 状态和原始标识。低收益建议 · `I001`
- 证据。Import block is un-sorted or un-formatted。 [docs/contracts/contract-checks-mutations.py:5](</Users/silas/workspace/planloom/docs/contracts/contract-checks-mutations.py:5>)
- 修复建议。按标准库、第三方模块与项目模块分组，使用既定 Ruff 次序。

### AUX-RU-002 · 打开 YAML 文件后依赖隐式回收

- 状态和原始标识。成立 · `SIM115`
- 证据。Use a context manager for opening files。 [docs/contracts/contract-checks-mutations.py:13](</Users/silas/workspace/planloom/docs/contracts/contract-checks-mutations.py:13>)
- 修复建议。用 with 上下文打开 YAML，确保加载完成后关闭。

### AUX-RU-003 · subprocess.run 未明确声明非零退出策略

- 状态和原始标识。低收益建议 · `PLW1510`
- 证据。`subprocess.run` without explicit `check` argument。 [docs/contracts/contract-checks-mutations.py:67](</Users/silas/workspace/planloom/docs/contracts/contract-checks-mutations.py:67>)
- 修复建议。传入 check=False 并保留退出码处理，工具失败时附诊断。

### AUX-RU-004 · 导入分组或顺序不符合 Ruff 规则

- 状态和原始标识。低收益建议 · `I001`
- 证据。Import block is un-sorted or un-formatted。 [docs/contracts/contract-checks.py:11](</Users/silas/workspace/planloom/docs/contracts/contract-checks.py:11>)
- 修复建议。按标准库、第三方模块与项目模块分组，使用既定 Ruff 次序。

### AUX-RU-005 · 打开 YAML 文件后依赖隐式回收

- 状态和原始标识。成立 · `SIM115`
- 证据。Use a context manager for opening files。 [docs/contracts/contract-checks.py:14](</Users/silas/workspace/planloom/docs/contracts/contract-checks.py:14>)
- 修复建议。用 with 上下文打开 YAML，确保加载完成后关闭。

### AUX-RU-006 · 幂等检查存在可简化的嵌套条件

- 状态和原始标识。低收益建议 · `SIM102`
- 证据。Use a single `if` statement instead of nested `if` statements。 [docs/contracts/contract-checks.py:70](</Users/silas/workspace/planloom/docs/contracts/contract-checks.py:70>)
- 修复建议。提炼可读的规则条件变量，再合并适用性与缺少请求头的判断。

### AUX-RU-007 · Python 文件有 shebang，Git 模式不可执行

- 状态和原始标识。低收益建议 · `EXE001`
- 证据。Shebang is present but file is not executable。 [server/.mvn/ecj-report.py:1](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:1>)
- 修复建议。明确直接执行或 python3 调用方式，同步文件模式与说明。

### AUX-RU-008 · 导入分组或顺序不符合 Ruff 规则

- 状态和原始标识。低收益建议 · `I001`
- 证据。Import block is un-sorted or un-formatted。 [server/.mvn/ecj-report.py:4](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:4>)
- 修复建议。按标准库、第三方模块与项目模块分组，使用既定 Ruff 次序。

### AUX-RU-009 · subprocess.run 未明确声明非零退出策略

- 状态和原始标识。低收益建议 · `PLW1510`
- 证据。`subprocess.run` without explicit `check` argument。 [server/.mvn/ecj-report.py:105](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:105>)
- 修复建议。传入 check=False 并保留退出码处理，工具失败时附诊断。

### AUX-RU-010 · 导入分组或顺序不符合 Ruff 规则

- 状态和原始标识。低收益建议 · `I001`
- 证据。Import block is un-sorted or un-formatted。 [server/src/test/runtime/setup_http.py:1](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:1>)
- 修复建议。按标准库、第三方模块与项目模块分组，使用既定 Ruff 次序。

### AUX-RU-011 · 导入分组或顺序不符合 Ruff 规则

- 状态和原始标识。低收益建议 · `I001`
- 证据。Import block is un-sorted or un-formatted。 [server/src/test/runtime/workspace_startup.py:2](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:2>)
- 修复建议。按标准库、第三方模块与项目模块分组，使用既定 Ruff 次序。

### AUX-RD-001 · 结果查询的成功响应联合类型被规则拒绝

- 状态和原始标识。成立 · `planloom/result-wrapper`
- 证据。#/paths//api/drafts/{draftId}/publish/result/post/responses/200/content · 200 response must use application/json with a $ref to a *Result schema. [docs/contracts/openapi.yaml:632](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:632>) · [docs/contracts/redocly-plugin.mjs:44](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:44>)
- 修复建议。评审核定单一 Result 加可空 data 或受限 Result 联合。同步设计文档与两套校验，覆盖有效组合。

### AUX-RD-002 · 结果查询的成功响应联合类型被规则拒绝

- 状态和原始标识。成立 · `planloom/nullable-ref-idiom`
- 证据。#/paths//api/drafts/{draftId}/publish/result/post/responses/200/content/application/json/schema/oneOf · oneOf is outside the contract subset. [docs/contracts/openapi.yaml:635](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:635>) · [docs/contracts/redocly-plugin.mjs:59](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:59>)
- 修复建议。评审核定单一 Result 加可空 data 或受限 Result 联合。同步设计文档与两套校验，覆盖有效组合。

### AUX-RD-003 · 结果查询的成功响应联合类型被规则拒绝

- 状态和原始标识。成立 · `planloom/result-wrapper`
- 证据。#/paths//api/drafts/{draftId}/reject/result/post/responses/200/content · 200 response must use application/json with a $ref to a *Result schema. [docs/contracts/openapi.yaml:751](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:751>) · [docs/contracts/redocly-plugin.mjs:44](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:44>)
- 修复建议。评审核定单一 Result 加可空 data 或受限 Result 联合。同步设计文档与两套校验，覆盖有效组合。

### AUX-RD-004 · 结果查询的成功响应联合类型被规则拒绝

- 状态和原始标识。成立 · `planloom/nullable-ref-idiom`
- 证据。#/paths//api/drafts/{draftId}/reject/result/post/responses/200/content/application/json/schema/oneOf · oneOf is outside the contract subset. [docs/contracts/openapi.yaml:754](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:754>) · [docs/contracts/redocly-plugin.mjs:59](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:59>)
- 修复建议。评审核定单一 Result 加可空 data 或受限 Result 联合。同步设计文档与两套校验，覆盖有效组合。

### AUX-RD-005 · 可空 VO 使用规则拒绝的 oneOf

- 状态和原始标识。成立 · `planloom/nullable-ref-idiom`
- 证据。#/components/schemas/PlanItemWriteResultVOResult/properties/data/oneOf · oneOf is outside the contract subset. [docs/contracts/openapi.yaml:14534](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:14534>) · [docs/contracts/redocly-plugin.mjs:59](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:59>)
- 修复建议。先评审核定可空 VO 的表示形式，再采用约定写法并增加有效示例。

### AUX-RD-006 · 共享成功响应报告 schema 引用缺失

- 状态和原始标识。成立 · `planloom/result-wrapper`
- 证据。#/components/responses/ExecutionWriteResult/content · 200 response must use application/json with a $ref to a *Result schema. [docs/contracts/openapi.yaml:11264](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:11264>) · [docs/contracts/redocly-plugin.mjs:44](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:44>)
- 修复建议。从可解析的 components.responses 节点读取 schema 引用，为共享成功响应增加正例。

### AUX-RD-007 · 结果查询的成功响应联合类型被规则拒绝

- 状态和原始标识。成立 · `planloom/result-wrapper`
- 证据。#/paths//api/plan-items/{planItemId}/timer/result/post/responses/200/content · 200 response must use application/json with a $ref to a *Result schema. [docs/contracts/openapi.yaml:1602](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:1602>) · [docs/contracts/redocly-plugin.mjs:44](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:44>)
- 修复建议。评审核定单一 Result 加可空 data 或受限 Result 联合。同步设计文档与两套校验，覆盖有效组合。

### AUX-RD-008 · 结果查询的成功响应联合类型被规则拒绝

- 状态和原始标识。成立 · `planloom/nullable-ref-idiom`
- 证据。#/paths//api/plan-items/{planItemId}/timer/result/post/responses/200/content/application/json/schema/oneOf · oneOf is outside the contract subset. [docs/contracts/openapi.yaml:1605](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:1605>) · [docs/contracts/redocly-plugin.mjs:59](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:59>)
- 修复建议。评审核定单一 Result 加可空 data 或受限 Result 联合。同步设计文档与两套校验，覆盖有效组合。

### AUX-RD-009 · 结果查询的成功响应联合类型被规则拒绝

- 状态和原始标识。成立 · `planloom/result-wrapper`
- 证据。#/paths//api/unplanned-activities/{unplannedActivityId}/timer/result/post/responses/200/content · 200 response must use application/json with a $ref to a *Result schema. [docs/contracts/openapi.yaml:1730](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:1730>) · [docs/contracts/redocly-plugin.mjs:44](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:44>)
- 修复建议。评审核定单一 Result 加可空 data 或受限 Result 联合。同步设计文档与两套校验，覆盖有效组合。

### AUX-RD-010 · 结果查询的成功响应联合类型被规则拒绝

- 状态和原始标识。成立 · `planloom/nullable-ref-idiom`
- 证据。#/paths//api/unplanned-activities/{unplannedActivityId}/timer/result/post/responses/200/content/application/json/schema/oneOf · oneOf is outside the contract subset. [docs/contracts/openapi.yaml:1733](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:1733>) · [docs/contracts/redocly-plugin.mjs:59](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:59>)
- 修复建议。评审核定单一 Result 加可空 data 或受限 Result 联合。同步设计文档与两套校验，覆盖有效组合。

### AUX-RD-011 · 结果查询的成功响应联合类型被规则拒绝

- 状态和原始标识。成立 · `planloom/result-wrapper`
- 证据。#/paths//api/execution-segments/{segmentId}/stop/result/post/responses/200/content · 200 response must use application/json with a $ref to a *Result schema. [docs/contracts/openapi.yaml:1856](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:1856>) · [docs/contracts/redocly-plugin.mjs:44](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:44>)
- 修复建议。评审核定单一 Result 加可空 data 或受限 Result 联合。同步设计文档与两套校验，覆盖有效组合。

### AUX-RD-012 · 结果查询的成功响应联合类型被规则拒绝

- 状态和原始标识。成立 · `planloom/nullable-ref-idiom`
- 证据。#/paths//api/execution-segments/{segmentId}/stop/result/post/responses/200/content/application/json/schema/oneOf · oneOf is outside the contract subset. [docs/contracts/openapi.yaml:1859](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:1859>) · [docs/contracts/redocly-plugin.mjs:59](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:59>)
- 修复建议。评审核定单一 Result 加可空 data 或受限 Result 联合。同步设计文档与两套校验，覆盖有效组合。

### AUX-RD-013 · 结果查询的成功响应联合类型被规则拒绝

- 状态和原始标识。成立 · `planloom/result-wrapper`
- 证据。#/paths//api/schedule/template/result/post/responses/200/content · 200 response must use application/json with a $ref to a *Result schema. [docs/contracts/openapi.yaml:8685](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:8685>) · [docs/contracts/redocly-plugin.mjs:44](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:44>)
- 修复建议。评审核定单一 Result 加可空 data 或受限 Result 联合。同步设计文档与两套校验，覆盖有效组合。

### AUX-RD-014 · 结果查询的成功响应联合类型被规则拒绝

- 状态和原始标识。成立 · `planloom/nullable-ref-idiom`
- 证据。#/paths//api/schedule/template/result/post/responses/200/content/application/json/schema/oneOf · oneOf is outside the contract subset. [docs/contracts/openapi.yaml:8688](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:8688>) · [docs/contracts/redocly-plugin.mjs:59](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:59>)
- 修复建议。评审核定单一 Result 加可空 data 或受限 Result 联合。同步设计文档与两套校验，覆盖有效组合。

### AUX-RD-015 · 结果查询的成功响应联合类型被规则拒绝

- 状态和原始标识。成立 · `planloom/result-wrapper`
- 证据。#/paths//api/schedule/settings/result/post/responses/200/content · 200 response must use application/json with a $ref to a *Result schema. [docs/contracts/openapi.yaml:9288](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:9288>) · [docs/contracts/redocly-plugin.mjs:44](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:44>)
- 修复建议。评审核定单一 Result 加可空 data 或受限 Result 联合。同步设计文档与两套校验，覆盖有效组合。

### AUX-RD-016 · 结果查询的成功响应联合类型被规则拒绝

- 状态和原始标识。成立 · `planloom/nullable-ref-idiom`
- 证据。#/paths//api/schedule/settings/result/post/responses/200/content/application/json/schema/oneOf · oneOf is outside the contract subset. [docs/contracts/openapi.yaml:9291](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:9291>) · [docs/contracts/redocly-plugin.mjs:59](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:59>)
- 修复建议。评审核定单一 Result 加可空 data 或受限 Result 联合。同步设计文档与两套校验，覆盖有效组合。

### AUX-RD-017 · 结果查询的成功响应联合类型被规则拒绝

- 状态和原始标识。成立 · `planloom/result-wrapper`
- 证据。#/paths//api/repetition/settings/result/post/responses/200/content · 200 response must use application/json with a $ref to a *Result schema. [docs/contracts/openapi.yaml:10381](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:10381>) · [docs/contracts/redocly-plugin.mjs:44](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:44>)
- 修复建议。评审核定单一 Result 加可空 data 或受限 Result 联合。同步设计文档与两套校验，覆盖有效组合。

### AUX-RD-018 · 结果查询的成功响应联合类型被规则拒绝

- 状态和原始标识。成立 · `planloom/nullable-ref-idiom`
- 证据。#/paths//api/repetition/settings/result/post/responses/200/content/application/json/schema/oneOf · oneOf is outside the contract subset. [docs/contracts/openapi.yaml:10384](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:10384>) · [docs/contracts/redocly-plugin.mjs:59](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:59>)
- 修复建议。评审核定单一 Result 加可空 data 或受限 Result 联合。同步设计文档与两套校验，覆盖有效组合。

### AUX-RD-019 · 结果查询的成功响应联合类型被规则拒绝

- 状态和原始标识。成立 · `planloom/result-wrapper`
- 证据。#/paths//api/settings/business-day/result/post/responses/200/content · 200 response must use application/json with a $ref to a *Result schema. [docs/contracts/openapi.yaml:10691](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:10691>) · [docs/contracts/redocly-plugin.mjs:44](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:44>)
- 修复建议。评审核定单一 Result 加可空 data 或受限 Result 联合。同步设计文档与两套校验，覆盖有效组合。

### AUX-RD-020 · 结果查询的成功响应联合类型被规则拒绝

- 状态和原始标识。成立 · `planloom/nullable-ref-idiom`
- 证据。#/paths//api/settings/business-day/result/post/responses/200/content/application/json/schema/oneOf · oneOf is outside the contract subset. [docs/contracts/openapi.yaml:10694](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:10694>) · [docs/contracts/redocly-plugin.mjs:59](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:59>)
- 修复建议。评审核定单一 Result 加可空 data 或受限 Result 联合。同步设计文档与两套校验，覆盖有效组合。

### AUX-AI-001 · 发行包会复制工作区残留的编译产物

- 状态和原始标识。成立 · `release_stale_outputs`
- 证据。发行命令在现有 local/dist 上运行 tsc，再把整个目录复制进发行包。两处都没有清理或独立输出目录，已移除源文件对应的旧 JS 可以随新包发行。 [local/release/build.sh:24](</Users/silas/workspace/planloom/local/release/build.sh:24>) · [local/release/build.sh:41](</Users/silas/workspace/planloom/local/release/build.sh:41>) · [local/tsconfig.json:8](</Users/silas/workspace/planloom/local/tsconfig.json:8>)
- 修复建议。在本次独立 staging 路径编译和组装产物，用历史残留文件验证发行包的完整文件清单。

### AUX-AI-002 · 发行预检和安装器与 manifest 的 Node 最低版本不一致

- 状态和原始标识。成立 · `node_support_floor`
- 证据。根与 local manifest 声明 >=24.22.1 <25，预检及安装器只验证 v24.*。CI 安装使用 --engine-strict；发行、快捷安装入口会让低于最低版本的 Node 继续。 [package.json:4](</Users/silas/workspace/planloom/package.json:4>) · [local/package.json:6](</Users/silas/workspace/planloom/local/package.json:6>) · [scripts/toolchain.sh:14](</Users/silas/workspace/planloom/scripts/toolchain.sh:14>) · [安装 AI 集成.command:28](</Users/silas/workspace/planloom/安装 AI 集成.command:28>) · [local/src/install-planloom.ts:137](</Users/silas/workspace/planloom/local/src/install-planloom.ts:137>) · [local/release/build.sh:36](</Users/silas/workspace/planloom/local/release/build.sh:36>)
- 修复建议。明确开发、发行和运行的支持范围。需要同一范围时共用版本规则，预检时报告具体门槛。

### AUX-AI-003 · 规划进度可在阶段 01 显示阶段 10 已完成

- 状态和原始标识。成立 · `future_completion`
- 证据。脚本只检查当前阶段不属于 completed 或 waived。实测 current=1、status=进行中、completed=[10]，输出同时包含 [需求澄清] 和 ✓ 写入与验证。文档要求有阶段交付证据并按阶段接续。 [skills/goal-planning/scripts/planning-progress.mjs:64](</Users/silas/workspace/planloom/skills/goal-planning/scripts/planning-progress.mjs:64>) · [skills/goal-planning/scripts/planning-progress.mjs:71](</Users/silas/workspace/planloom/skills/goal-planning/scripts/planning-progress.mjs:71>) · [skills/goal-planning/references/multiple-goals.md:42](</Users/silas/workspace/planloom/skills/goal-planning/references/multiple-goals.md:42>)
- 修复建议。明确可回退的场景，约束阶段 10 的显示与前置确认及交付处置一致，并加入矛盾记录的失败快照。

### AUX-AI-004 · 还有待续目标时，进度可把已交付目标显示为进行中

- 状态和原始标识。成立 · `closed_focus_with_open_work`
- 证据。脚本验证 focus 存在以及结束时没有待续目标。实测 A 为 saved、B 为 open、focus=A、current=2，输出 A · x · 进行中，未显示仍应推进的 B。 [skills/goal-planning/scripts/planning-progress.mjs:49](</Users/silas/workspace/planloom/skills/goal-planning/scripts/planning-progress.mjs:49>) · [skills/goal-planning/scripts/planning-progress.mjs:55](</Users/silas/workspace/planloom/skills/goal-planning/scripts/planning-progress.mjs:55>) · [skills/goal-planning/references/multiple-goals.md:41](</Users/silas/workspace/planloom/skills/goal-planning/references/multiple-goals.md:41>)
- 修复建议。根据是否有待续工作和明确暂缓决定校验 focus、处置和阶段状态的组合，并覆盖已交付焦点误留场景。

### AUX-AI-005 · 进度校验的 JSON 边界会泄漏通用 TypeError

- 状态和原始标识。成立 · `invalid_nested_input`
- 证据。实测 goals=[null] 得到 Cannot read properties of null (reading 'name')，waived=null 得到 Cannot read properties of null (reading 'map')。两种值都先被访问、后才走业务校验。 [skills/goal-planning/scripts/planning-progress.mjs:36](</Users/silas/workspace/planloom/skills/goal-planning/scripts/planning-progress.mjs:36>) · [skills/goal-planning/scripts/planning-progress.mjs:65](</Users/silas/workspace/planloom/skills/goal-planning/scripts/planning-progress.mjs:65>) · [skills/goal-planning/scripts/planning-progress.mjs:115](</Users/silas/workspace/planloom/skills/goal-planning/scripts/planning-progress.mjs:115>)
- 修复建议。先校验顶层对象及 goals、waived 的数组元素，再执行领域规则。错误报告字段名及元素位置。

### AUX-AI-006 · JSX 差异工具将原型属性当作存在的画板

- 状态和原始标识。成立 · `jsx_inherited_membership`
- 证据。删除唯一名为 constructor 的画板后，n in next.boards 仍然为 true，删除的画板被保留在待检查列表，分类表达式将删除标为变化。 [docs/design/frontend/tools/jsx-diff.mjs:9](</Users/silas/workspace/planloom/docs/design/frontend/tools/jsx-diff.mjs:9>) · [docs/design/frontend/tools/jsx-diff.mjs:22](</Users/silas/workspace/planloom/docs/design/frontend/tools/jsx-diff.mjs:22>) · [docs/design/frontend/tools/jsx-diff.mjs:34](</Users/silas/workspace/planloom/docs/design/frontend/tools/jsx-diff.mjs:34>)
- 修复建议。使用 Object.hasOwn 判断快照自有字段。以新增及删除相同名称画板验证分类、检查列表和退出结果。

### AUX-AI-007 · ECJ 异常后可能读取上次 XML 或用文件错误覆盖根因

- 状态和原始标识。成立 · `ecj_old_report`
- 证据。ECJ 写入固定的 before.xml 或 shared.xml。子进程返回后总会解析此路径。启动失败或没有生成新报告时，可能输出旧统计，或抛 FileNotFoundError 丢失编译诊断。 [server/.mvn/ecj-report.py:97](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:97>) · [server/.mvn/ecj-report.py:104](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:104>) · [server/.mvn/ecj-report.py:110](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:110>)
- 修复建议。为每次运行使用独立 XML，确认本次产物存在且可读后统计。失败时保留退出状态与日志位置。

### AUX-AI-008 · Python 契约工具把 Path Item 的所有字段当作 Operation

- 状态和原始标识。成立 · `contract_path_item_shape`
- 证据。两个工具都对 Path Item 的每个值取 operationId。加入路径级 parameters 列表时，会触发 Python TypeError，缺少路径字段诊断。直接漏传命令参数也只得到 traceback。 [docs/contracts/contract-checks.py:14](</Users/silas/workspace/planloom/docs/contracts/contract-checks.py:14>) · [docs/contracts/contract-checks.py:36](</Users/silas/workspace/planloom/docs/contracts/contract-checks.py:36>) · [docs/contracts/contract-checks-mutations.py:16](</Users/silas/workspace/planloom/docs/contracts/contract-checks-mutations.py:16>)
- 修复建议。只遍历已知 HTTP 方法；如果项目约定禁止层级字段，给出含 JSON Pointer 的诊断，同时校验命令参数和必要键。

### AUX-AI-009 · 运行时测试的首次清理失败会跳过之后的资源并覆盖原异常

- 状态和原始标识。成立 · `runtime_cleanup_errors`
- 证据。一个子进程 wait(timeout=10) 超时会跳过剩余进程、日志关闭和临时目录清理。一个 launchd 作业 unload 抛错也会跳过其余作业，finally 异常会覆盖原测试错误。 [server/src/test/runtime/setup_http.py:86](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:86>) · [server/src/test/runtime/setup_http.py:249](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:249>) · [server/src/test/runtime/workspace_startup.py:141](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:141>) · [server/src/test/runtime/workspace_startup.py:525](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:525>)
- 修复建议。对所有资源尝试清理，汇总清理错误并保留测试原异常。经过有界等待仍未退出的测试子进程应终止并确认退出。

### AUX-AI-010 · 业务时钟快照不符时跳过服务日志输出

- 状态和原始标识。成立 · `clock_snapshot_logs`
- 证据。快照失败抛 SystemExit，外层日志分支只捕获 Exception。常规快照回归失败因此缺少其他异常路径会提供的服务日志。 [server/src/test/runtime/setup_http.py:95](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:95>) · [server/src/test/runtime/setup_http.py:242](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:242>)
- 修复建议。使用专用测试异常，通过统一失败入口打印快照 diff 及对应子进程日志。

### AUX-AI-011 · 契约反向测试隐藏子进程异常和部分清理失败

- 状态和原始标识。成立 · `mutation_stderr_cleanup`
- 证据。脚本获取 stdout 和 stderr 后仅保留 stdout 的 ERROR 行。临时文件只在子进程调用返回后 unlink。若启动失败，文件残留；若校验器 traceback，输出只显示退出码。 [docs/contracts/contract-checks-mutations.py:65](</Users/silas/workspace/planloom/docs/contracts/contract-checks-mutations.py:65>) · [docs/contracts/contract-checks-mutations.py:67](</Users/silas/workspace/planloom/docs/contracts/contract-checks-mutations.py:67>) · [docs/contracts/contract-checks-mutations.py:69](</Users/silas/workspace/planloom/docs/contracts/contract-checks-mutations.py:69>)
- 修复建议。用临时目录上下文托管副本并为子进程设置超时；分别处理预期契约拒绝和工具故障，故障输出保留 stderr。

### AUX-AI-012 · 打包版业务时钟探针声明了无效的 --clock 选项

- 状态和原始标识。成立 · `clock_inert_flag`
- 证据。argparse 接受 --clock，verify.sh 传入该选项，但脚本没有读取 args.clock。是否传入该选项都运行相同的 verify_clock()。 [server/src/test/runtime/setup_http.py:20](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:20>) · [server/src/test/runtime/setup_http.py:242](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:242>) · [scripts/verify.sh:45](</Users/silas/workspace/planloom/scripts/verify.sh:45>)
- 修复建议。将业务时钟探针作为明确的命令入口并删除无效选项，或为多个实际路径接线并区分它们的输出。

