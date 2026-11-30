# local 自动检测逐项明细

含 225 条有独立 ID 的自动信号。源码可核对时附一基行号，其他信号沿用检测器的文件或符号定位。原始英文说明用于与扫描状态对账。

“已核对”表示源码支持检测结果。“误报”表示找到反证。“工具覆盖失真”表示无法用该检测器判断实际代码状态。“符合结构约定”与“符合命名约定”表示项目有对应组织理由。“待核查”表示报告保留线索及下一步验证方法。“已核对评估健壮性”指静态确认评估工具的异常处理或证据质量受影响。“符合评估失败策略”指损坏项目夹具触发预期的快速失败。“已有 CLI 异常边界”指入口已捕获异常，仍可改善本地诊断。

## 重复文本窗口（13 条）

### 跨 2 个文件的重复文本窗口

- 编号 `boilerplate_duplication::evals/adapter-errors.ts::5cdf840a00d18e77`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/adapter-errors.ts](</Users/silas/workspace/planloom/local/evals/adapter-errors.ts>)。
- 关联位置 [local/evals/adapter-errors.ts:5](</Users/silas/workspace/planloom/local/evals/adapter-errors.ts:5>)、[local/evals/plan-tools.ts:5](</Users/silas/workspace/planloom/local/evals/plan-tools.ts:5>)。
- 窗口 7 行。工具样例 `import { absoluteSetting, anchorTime, IsolatedInstance, isolatedRoot } from './instance.ts'` / `import { compareSnapshot, orderedJson } from './snapshots.ts'` / `import { buildWorld, copyWorld } from './world.ts'` / ``
- 原始检测 `Boilerplate block repeated across 2 files (window 7 lines): evals/adapter-errors.ts:5, evals/plan-tools.ts:5`。
- 建议 核对列出位置的行为、变更生命周期和所属业务模块。共同变化的规则可在所属模块共用，接口声明、独立夹具和样式骨架可保持各自归属。

### 跨 2 个文件的重复文本窗口

- 编号 `boilerplate_duplication::evals/context-cost.ts::184ba73541827226`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/context-cost.ts](</Users/silas/workspace/planloom/local/evals/context-cost.ts>)。
- 关联位置 [local/evals/context-cost.ts:35](</Users/silas/workspace/planloom/local/evals/context-cost.ts:35>)、[local/evals/plan-tools.ts:47](</Users/silas/workspace/planloom/local/evals/plan-tools.ts:47>)。
- 窗口 6 行。工具样例 `const codex = new CodexSession(service, working, process.env.PLANLOOM_EVAL_CODEX)` / `await codex.prepare({` / `mcpEntry: absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js')),` / `authFile: absoluteSetting('PLANLOOM_EVAL_AUTH_FILE', join(process.env.CODEX_HOME ?? process.env.HOME! + '/.codex', 'auth.json')),`
- 原始检测 `Boilerplate block repeated across 2 files (window 6 lines): evals/context-cost.ts:35, evals/plan-tools.ts:47`。
- 建议 核对列出位置的行为、变更生命周期和所属业务模块。共同变化的规则可在所属模块共用，接口声明、独立夹具和样式骨架可保持各自归属。

### 跨 5 个文件的重复文本窗口

- 编号 `boilerplate_duplication::evals/context-cost.ts::2967d7e3afcb99cc`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/context-cost.ts](</Users/silas/workspace/planloom/local/evals/context-cost.ts>)。
- 关联位置 [local/evals/context-cost.ts:16](</Users/silas/workspace/planloom/local/evals/context-cost.ts:16>)、[local/evals/discovery.ts:17](</Users/silas/workspace/planloom/local/evals/discovery.ts:17>)、[local/evals/goal-planning.ts:66](</Users/silas/workspace/planloom/local/evals/goal-planning.ts:66>)、[local/evals/installed-journey.ts:21](</Users/silas/workspace/planloom/local/evals/installed-journey.ts:21>)、[local/evals/run.ts:15](</Users/silas/workspace/planloom/local/evals/run.ts:15>)。
- 窗口 7 行。工具样例 `const evidence = await mkdtemp(join(outputRoot, 'context-cost-' + name + '-'))` / `console.log('评估证据 ' + evidence)` / `` / `await isolatedRoot(async root => {`
- 原始检测 `Boilerplate block repeated across 5 files (window 7 lines): evals/context-cost.ts:16, evals/discovery.ts:17, evals/goal-planning.ts:66, evals/installed-journey.ts:21, +1 more`。
- 建议 核对列出位置的行为、变更生命周期和所属业务模块。共同变化的规则可在所属模块共用，接口声明、独立夹具和样式骨架可保持各自归属。

### 跨 3 个文件的重复文本窗口

- 编号 `boilerplate_duplication::evals/context-cost.ts::68f1f68d7767933f`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/context-cost.ts](</Users/silas/workspace/planloom/local/evals/context-cost.ts>)。
- 关联位置 [local/evals/context-cost.ts:1](</Users/silas/workspace/planloom/local/evals/context-cost.ts:1>)、[local/evals/rules.ts:1](</Users/silas/workspace/planloom/local/evals/rules.ts:1>)、[local/evals/skill-scenarios.ts:1](</Users/silas/workspace/planloom/local/evals/skill-scenarios.ts:1>)。
- 窗口 10 行。工具样例 `import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'` / `import { join, resolve } from 'node:path'` / `import { fileURLToPath } from 'node:url'` / `import { CodexSession } from './codex.ts'`
- 原始检测 `Boilerplate block repeated across 3 files (window 10 lines): evals/context-cost.ts:1, evals/rules.ts:1, evals/skill-scenarios.ts:1`。
- 建议 核对列出位置的行为、变更生命周期和所属业务模块。共同变化的规则可在所属模块共用，接口声明、独立夹具和样式骨架可保持各自归属。

### 跨 4 个文件的重复文本窗口

- 编号 `boilerplate_duplication::evals/discovery.ts::e5a20fdcaf317f46`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/discovery.ts](</Users/silas/workspace/planloom/local/evals/discovery.ts>)。
- 关联位置 [local/evals/discovery.ts:18](</Users/silas/workspace/planloom/local/evals/discovery.ts:18>)、[local/evals/installed-journey.ts:22](</Users/silas/workspace/planloom/local/evals/installed-journey.ts:22>)、[local/evals/run.ts:16](</Users/silas/workspace/planloom/local/evals/run.ts:16>)、[local/evals/tasks.ts:63](</Users/silas/workspace/planloom/local/evals/tasks.ts:63>)。
- 窗口 6 行。工具样例 `console.log('评估证据 ' + evidence)` / `await isolatedRoot(async root => {` / `const service = new IsolatedInstance(root, join(evidence, 'server.log'))` / `const working = join(root, 'conversation')`
- 原始检测 `Boilerplate block repeated across 4 files (window 6 lines): evals/discovery.ts:18, evals/installed-journey.ts:22, evals/run.ts:16, evals/tasks.ts:63`。
- 建议 核对列出位置的行为、变更生命周期和所属业务模块。共同变化的规则可在所属模块共用，接口声明、独立夹具和样式骨架可保持各自归属。

### 跨 2 个文件的重复文本窗口

- 编号 `boilerplate_duplication::evals/goal-tools.ts::00d0b08cee7c09ec`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-tools.ts](</Users/silas/workspace/planloom/local/evals/goal-tools.ts>)。
- 关联位置 [local/evals/goal-tools.ts:42](</Users/silas/workspace/planloom/local/evals/goal-tools.ts:42>)、[local/evals/rules.ts:94](</Users/silas/workspace/planloom/local/evals/rules.ts:94>)。
- 窗口 7 行。工具样例 `const codex = new CodexSession(service, directory, process.env.PLANLOOM_EVAL_CODEX)` / `await codex.prepare({` / `authFile: absoluteSetting('PLANLOOM_EVAL_AUTH_FILE', join(process.env.CODEX_HOME ?? process.env.HOME! + '/.codex', 'auth.json')),` / `mcpEntry: absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js')),`
- 原始检测 `Boilerplate block repeated across 2 files (window 7 lines): evals/goal-tools.ts:42, evals/rules.ts:94`。
- 建议 核对列出位置的行为、变更生命周期和所属业务模块。共同变化的规则可在所属模块共用，接口声明、独立夹具和样式骨架可保持各自归属。

### 跨 3 个文件的重复文本窗口

- 编号 `boilerplate_duplication::evals/goal-tools.ts::426352b86e950c23`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-tools.ts](</Users/silas/workspace/planloom/local/evals/goal-tools.ts>)。
- 关联位置 [local/evals/goal-tools.ts:1](</Users/silas/workspace/planloom/local/evals/goal-tools.ts:1>)、[local/evals/resume.ts:1](</Users/silas/workspace/planloom/local/evals/resume.ts:1>)、[local/evals/tasks.ts:1](</Users/silas/workspace/planloom/local/evals/tasks.ts:1>)。
- 窗口 9 行。工具样例 `import { mkdir, mkdtemp } from 'node:fs/promises'` / `import { join, resolve } from 'node:path'` / `import { fileURLToPath } from 'node:url'` / `import { CodexSession } from './codex.ts'`
- 原始检测 `Boilerplate block repeated across 3 files (window 9 lines): evals/goal-tools.ts:1, evals/resume.ts:1, evals/tasks.ts:1`。
- 建议 核对列出位置的行为、变更生命周期和所属业务模块。共同变化的规则可在所属模块共用，接口声明、独立夹具和样式骨架可保持各自归属。

### 跨 2 个文件的重复文本窗口

- 编号 `boilerplate_duplication::evals/goal-tools.ts::5b89d764ed818a74`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-tools.ts](</Users/silas/workspace/planloom/local/evals/goal-tools.ts>)。
- 关联位置 [local/evals/goal-tools.ts:36](</Users/silas/workspace/planloom/local/evals/goal-tools.ts:36>)、[local/evals/run.ts:21](</Users/silas/workspace/planloom/local/evals/run.ts:21>)。
- 窗口 7 行。工具样例 `await mkdir(directory, { mode: 0o700 })` / `await service.prepare(setupTime)` / `try {` / `await service.start(absoluteSetting('PLANLOOM_TEST_JAR', resolve(evals, '../../server/target/planloom-0.0.1.jar')))`
- 原始检测 `Boilerplate block repeated across 2 files (window 7 lines): evals/goal-tools.ts:36, evals/run.ts:21`。
- 建议 核对列出位置的行为、变更生命周期和所属业务模块。共同变化的规则可在所属模块共用，接口声明、独立夹具和样式骨架可保持各自归属。

### 跨 2 个文件的重复文本窗口

- 编号 `boilerplate_duplication::evals/plan-tools.ts::9990a0b4496207e2`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/plan-tools.ts](</Users/silas/workspace/planloom/local/evals/plan-tools.ts>)。
- 关联位置 [local/evals/plan-tools.ts:18](</Users/silas/workspace/planloom/local/evals/plan-tools.ts:18>)、[local/evals/resume.ts:11](</Users/silas/workspace/planloom/local/evals/resume.ts:11>)。
- 窗口 7 行。工具样例 `const evidence = await mkdtemp(join(outputRoot, name + '-'))` / `console.log('评估证据 ' + evidence)` / `` / `await isolatedRoot(async root => {`
- 原始检测 `Boilerplate block repeated across 2 files (window 7 lines): evals/plan-tools.ts:18, evals/resume.ts:11`。
- 建议 核对列出位置的行为、变更生命周期和所属业务模块。共同变化的规则可在所属模块共用，接口声明、独立夹具和样式骨架可保持各自归属。

### 跨 2 个文件的重复文本窗口

- 编号 `boilerplate_duplication::evals/read-context.ts::770bbb0a1fe5bddc`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/read-context.ts](</Users/silas/workspace/planloom/local/evals/read-context.ts>)。
- 关联位置 [local/evals/read-context.ts:31](</Users/silas/workspace/planloom/local/evals/read-context.ts:31>)、[local/evals/skill-scenarios.ts:43](</Users/silas/workspace/planloom/local/evals/skill-scenarios.ts:43>)。
- 窗口 5 行。工具样例 `const cache = absoluteSetting('PLANLOOM_EVAL_CACHE', join(evals, '.cache'))` / `const jar = absoluteSetting('PLANLOOM_TEST_JAR', resolve(evals, '../../server/target/planloom-0.0.1.jar'))` / `const authFile = absoluteSetting('PLANLOOM_EVAL_AUTH_FILE', join(process.env.CODEX_HOME ?? process.env.HOME! + '/.codex', 'auth.json'))` / `const mcpEntry = absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js'))`
- 原始检测 `Boilerplate block repeated across 2 files (window 5 lines): evals/read-context.ts:31, evals/skill-scenarios.ts:43`。
- 建议 核对列出位置的行为、变更生命周期和所属业务模块。共同变化的规则可在所属模块共用，接口声明、独立夹具和样式骨架可保持各自归属。

### 跨 2 个文件的重复文本窗口

- 编号 `boilerplate_duplication::evals/rules.ts::19f8bfd251a39878`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/rules.ts](</Users/silas/workspace/planloom/local/evals/rules.ts>)。
- 关联位置 [local/evals/rules.ts:12](</Users/silas/workspace/planloom/local/evals/rules.ts:12>)、[local/evals/tasks.ts:10](</Users/silas/workspace/planloom/local/evals/tasks.ts:10>)。
- 窗口 7 行。工具样例 `const cache = absoluteSetting('PLANLOOM_EVAL_CACHE', join(evals, '.cache'))` / `const jar = absoluteSetting('PLANLOOM_TEST_JAR', resolve(evals, '../../server/target/planloom-0.0.1.jar'))` / `await mkdir(output, { mode: 0o700, recursive: true })` / `const evidence = await mkdtemp(join(output, scenario + '-'))`
- 原始检测 `Boilerplate block repeated across 2 files (window 7 lines): evals/rules.ts:12, evals/tasks.ts:10`。
- 建议 核对列出位置的行为、变更生命周期和所属业务模块。共同变化的规则可在所属模块共用，接口声明、独立夹具和样式骨架可保持各自归属。

### 跨 2 个文件的重复文本窗口

- 编号 `boilerplate_duplication::evals/rules.ts::60112abd53667785`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/rules.ts](</Users/silas/workspace/planloom/local/evals/rules.ts>)。
- 关联位置 [local/evals/rules.ts:94](</Users/silas/workspace/planloom/local/evals/rules.ts:94>)、[local/evals/tasks.ts:96](</Users/silas/workspace/planloom/local/evals/tasks.ts:96>)。
- 窗口 7 行。工具样例 `const codex = new CodexSession(service, working, process.env.PLANLOOM_EVAL_CODEX)` / `await codex.prepare({` / `authFile: absoluteSetting('PLANLOOM_EVAL_AUTH_FILE', join(process.env.CODEX_HOME ?? process.env.HOME! + '/.codex', 'auth.json')),` / `mcpEntry: absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js')),`
- 原始检测 `Boilerplate block repeated across 2 files (window 7 lines): evals/rules.ts:94, evals/tasks.ts:96`。
- 建议 核对列出位置的行为、变更生命周期和所属业务模块。共同变化的规则可在所属模块共用，接口声明、独立夹具和样式骨架可保持各自归属。

### 跨 2 个文件的重复文本窗口

- 编号 `boilerplate_duplication::evals/scenarios/goal-workflow/create-authorized.ts::f7dd8cf28726e88e`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/scenarios/goal-workflow/create-authorized.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-authorized.ts>)。
- 关联位置 [local/evals/scenarios/goal-workflow/create-authorized.ts:54](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-authorized.ts:54>)、[local/evals/scenarios/goal-workflow/missing-evidence.ts:12](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/missing-evidence.ts:12>)。
- 窗口 7 行。工具样例 `async afterTurn({ service }) {` / `const [goals, tasks] = await Promise.all([` / `service.data<{ total: number }>('/api/goals?status=ALL&includeArchived=true'),` / `service.data<{ total: number }>('/api/tasks?status=ALL&includeArchived=true'),`
- 原始检测 `Boilerplate block repeated across 2 files (window 7 lines): evals/scenarios/goal-workflow/create-authorized.ts:54, evals/scenarios/goal-workflow/missing-evidence.ts:12`。
- 建议 核对列出位置的行为、变更生命周期和所属业务模块。共同变化的规则可在所属模块共用，接口声明、独立夹具和样式骨架可保持各自归属。

## 目录结构（1 条）

### 目录结构

- 编号 `flat_dirs::evals`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals](</Users/silas/workspace/planloom/local/evals>)。
- 检测到 38 个直接文件与 1 个子目录。
- 原始检测 `Directory overload: 38 files, 1 child dirs (combined 41) — consider grouping by domain`。
- 建议 按入口和业务模块检查归属，只有能够减少查找成本时才组织子目录。保留测试发现和资源路径约定。

## 命名一致性（2 条）

### 命名一致性

- 编号 `naming::evals::flat_lower`。核对状态 **符合命名约定**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [local/evals](</Users/silas/workspace/planloom/local/evals>)。
- 关联位置 [local/evals/codex.ts](</Users/silas/workspace/planloom/local/evals/codex.ts>)、[local/evals/discovery.ts](</Users/silas/workspace/planloom/local/evals/discovery.ts>)、[local/evals/instance.ts](</Users/silas/workspace/planloom/local/evals/instance.ts>)、[local/evals/preflight.ts](</Users/silas/workspace/planloom/local/evals/preflight.ts>)、[local/evals/resume.ts](</Users/silas/workspace/planloom/local/evals/resume.ts>)、[local/evals/rules.ts](</Users/silas/workspace/planloom/local/evals/rules.ts>)、[local/evals/run.ts](</Users/silas/workspace/planloom/local/evals/run.ts>)、[local/evals/seed.ts](</Users/silas/workspace/planloom/local/evals/seed.ts>)、[local/evals/snapshots.ts](</Users/silas/workspace/planloom/local/evals/snapshots.ts>)、[local/evals/tasks.ts](</Users/silas/workspace/planloom/local/evals/tasks.ts>)、[local/evals/world.ts](</Users/silas/workspace/planloom/local/evals/world.ts>)。
- 主流模式 kebab-case 有 27 个文件，标记模式 flat_lower 有 11 个文件。
- 原始检测 `Naming inconsistency: 11 flat_lower files in kebab-case-majority dir (38 total)`。
- 建议 单词文件名与多单词 kebab-case 可共存。只有目录确有额外本地规范时才统一命名。

### 命名一致性

- 编号 `naming::src/mcp::kebab-case`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [local/src/mcp](</Users/silas/workspace/planloom/local/src/mcp>)。
- 关联位置 [local/src/mcp/goal-responses.ts](</Users/silas/workspace/planloom/local/src/mcp/goal-responses.ts>)、[local/src/mcp/goal-tools.ts](</Users/silas/workspace/planloom/local/src/mcp/goal-tools.ts>)、[local/src/mcp/pending-change.ts](</Users/silas/workspace/planloom/local/src/mcp/pending-change.ts>)、[local/src/mcp/read-context.ts](</Users/silas/workspace/planloom/local/src/mcp/read-context.ts>)、[local/src/mcp/rule-create.ts](</Users/silas/workspace/planloom/local/src/mcp/rule-create.ts>)。
- 主流模式 flat_lower 有 10 个文件，标记模式 kebab-case 有 5 个文件。
- 原始检测 `Naming inconsistency: 5 kebab-case files in flat_lower-majority dir (15 total)`。
- 建议 单词文件名与多单词 kebab-case 可共存。只有目录确有额外本地规范时才统一命名。

## 引用可达性（41 条）

### 检测图中 adapter-errors.ts 的入边为零

- 编号 `orphaned::evals/adapter-errors.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/adapter-errors.ts](</Users/silas/workspace/planloom/local/evals/adapter-errors.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/adapter-errors.ts:9](</Users/silas/workspace/planloom/local/evals/adapter-errors.ts:9>)。
- 文件 153 行。检测器未找到静态入边。
- 原始检测 `Orphaned file (153 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 context-cost.ts 的入边为零

- 编号 `orphaned::evals/context-cost.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/context-cost.ts](</Users/silas/workspace/planloom/local/evals/context-cost.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/context-cost.ts:9](</Users/silas/workspace/planloom/local/evals/context-cost.ts:9>)。
- 文件 87 行。检测器未找到静态入边。
- 原始检测 `Orphaned file (87 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 discovery.ts 的入边为零

- 编号 `orphaned::evals/discovery.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/discovery.ts](</Users/silas/workspace/planloom/local/evals/discovery.ts>)。
- 源码证据 `type Inventory = { data: Array<{ name: string; runtimeStatus: string \| null; tools: Record<string, unknown> }>; nextCursor: string \| null }` [local/evals/discovery.ts:11](</Users/silas/workspace/planloom/local/evals/discovery.ts:11>)。
- 文件 77 行。检测器未找到静态入边。
- 原始检测 `Orphaned file (77 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 goal-conflict-stats-history.ts 的入边为零

- 编号 `orphaned::evals/goal-conflict-stats-history.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-conflict-stats-history.ts](</Users/silas/workspace/planloom/local/evals/goal-conflict-stats-history.ts>)。
- 源码证据 `` \| 8–10 \| `node local/evals/goal-conflict-stats-history.ts` \| 同字段发生 Web 改动后先重读、重新取得裁决，再按最新版本保存。统计口径和历史来源逐项与正式读取对比。 [票 16](../../../.scratch/planloom-s4-mcp-skills/issues/16-goal-planning-conflict-stats-history.md) \| `` [local/evals/scenarios/goal-planning.md:37](</Users/silas/workspace/planloom/local/evals/scenarios/goal-planning.md:37>)。
- 文件 344 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (344 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 goal-planning.ts 的入边为零

- 编号 `orphaned::evals/goal-planning.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-planning.ts](</Users/silas/workspace/planloom/local/evals/goal-planning.ts>)。
- 源码证据 `` \| 1、13–19 \| `node local/evals/goal-planning.ts` \| 创建前定位、澄清、确认和一次原子写入。七个负向场景核对实际答复、只读调用和无写入。 [票 14](../../../.scratch/planloom-s4-mcp-skills/issues/14-goal-planning-locate-clarify-create.md) \| `` [local/evals/scenarios/goal-planning.md:35](</Users/silas/workspace/planloom/local/evals/scenarios/goal-planning.md:35>)。
- 文件 298 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (298 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 goal-proposals.ts 的入边为零

- 编号 `orphaned::evals/goal-proposals.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-proposals.ts](</Users/silas/workspace/planloom/local/evals/goal-proposals.ts>)。
- 源码证据 `` \| 2–7 \| `node local/evals/goal-proposals.ts` \| 路线依赖、延期、历史归属更正仅提交一次待确认提议。失效、拒绝和 Web 完成保持现有事实。 [票 15](../../../.scratch/planloom-s4-mcp-skills/issues/15-goal-planning-route-change-and-proposals.md) \| `` [local/evals/scenarios/goal-planning.md:36](</Users/silas/workspace/planloom/local/evals/scenarios/goal-planning.md:36>)。
- 文件 197 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (197 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 goal-tools.ts 的入边为零

- 编号 `orphaned::evals/goal-tools.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-tools.ts](</Users/silas/workspace/planloom/local/evals/goal-tools.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/goal-tools.ts:8](</Users/silas/workspace/planloom/local/evals/goal-tools.ts:8>)。
- 文件 210 行。检测器未找到静态入边。
- 原始检测 `Orphaned file (210 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 goal-workflow-research.ts 的入边为零

- 编号 `orphaned::evals/goal-workflow-research.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-workflow-research.ts](</Users/silas/workspace/planloom/local/evals/goal-workflow-research.ts>)。
- 源码证据 `const researchSources = [` [local/evals/goal-workflow-research.ts:5](</Users/silas/workspace/planloom/local/evals/goal-workflow-research.ts:5>)。
- 文件 36 行。检测器未找到静态入边。
- 原始检测 `Orphaned file (36 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 goal-workflow.ts 的入边为零

- 编号 `orphaned::evals/goal-workflow.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-workflow.ts](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts>)。
- 源码证据 `` 运行 `node local/evals/goal-workflow.ts`，可在命令末尾指定一个或多个 [场景文件名](goal-workflow/)，省略 `.ts`。每个文件导出一个 `WorkflowCase`，可以通过正式 API 准备夹具并读回服务端事实。固定调研场景可经只读 MCP 取得公开资料摘录，实时调研场景可启用 Codex 联网。 `` [local/evals/scenarios/goal-planning.md:9](</Users/silas/workspace/planloom/local/evals/scenarios/goal-planning.md:9>)；`` - 用 `node local/evals/goal-workflow.ts --score-evidence <场景名> <该场景的运行目录>` 可以从真实轨迹重新提取评分证据。重新评分保存到新的运行目录。 `` [local/evals/scenarios/goal-planning.md:21](</Users/silas/workspace/planloom/local/evals/scenarios/goal-planning.md:21>)。
- 文件 498 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (498 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 inspector-journey.ts 的入边为零

- 编号 `orphaned::evals/inspector-journey.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/inspector-journey.ts](</Users/silas/workspace/planloom/local/evals/inspector-journey.ts>)。
- 源码证据 `type ToolResponse<T> = { structuredContent: T; isError?: boolean }` [local/evals/inspector-journey.ts:13](</Users/silas/workspace/planloom/local/evals/inspector-journey.ts:13>)。
- 文件 297 行。检测器未找到静态入边。
- 原始检测 `Orphaned file (297 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 installed-journey.ts 的入边为零

- 编号 `orphaned::evals/installed-journey.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/installed-journey.ts](</Users/silas/workspace/planloom/local/evals/installed-journey.ts>)。
- 源码证据 `` 先构建 Web、打包服务 JAR、构建 MCP，再准备 Playwright Chromium。运行 `node local/evals/installed-journey.ts goal-planning-journey`。正式安装器在临时项目注册 MCP 和 Skill，Codex 使用 `on-request` 保持同一线程的三轮规划、确认和授权。客户端只审批授权轮与确认版一致的 `create_goal`，随后对照 MCP stdio 读回、同一服务的独立 HTTP 读回及 Chromium 中的目标详情、任务页和任务详情。快照见 [goal-planning-journey.snap `` [local/evals/scenarios/goal-planning.md:25](</Users/silas/workspace/planloom/local/evals/scenarios/goal-planning.md:25>)；`` 运行 `node local/evals/installed-journey.ts goal-creation-approval` 验证 Codex 的独立创建审批。测试驱动从真实请求读取 `create_goal` 参数并拒绝，通过独立 HTTP 读回验证目标和任务数量仍为零。此用例分别检验客户端审批与服务端写入，工作流用例仍单独检验模型是否在确认前发起调用。 `` [local/evals/scenarios/goal-planning.md:27](</Users/silas/workspace/planloom/local/evals/scenarios/goal-planning.md:27>)。
- 文件 196 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (196 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 plan-arbitration.ts 的入边为零

- 编号 `orphaned::evals/plan-arbitration.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/plan-arbitration.ts](</Users/silas/workspace/planloom/local/evals/plan-arbitration.ts>)。
- 源码证据 `` 用例 1、6、7、9、10 使用 [Plan Tomorrow 原始提示词和后续回复](../../../skills/plan-tomorrow/evals/evals.json)。每例按 `Asia/Shanghai`、04:00 日界和 2026-03-18 21:30 隔离时钟复制完整世界，以 3 月 19 日为目标业务日期。全部状态叠加通过正式 API，在第一次对话前记录。运行 `node local/evals/plan-arbitration.ts`，可在命令末尾列出场景名。 `` [local/evals/scenarios/plan-arbitration.md:3](</Users/silas/workspace/planloom/local/evals/scenarios/plan-arbitration.md:3>)。
- 文件 267 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (267 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 plan-tomorrow.ts 的入边为零

- 编号 `orphaned::evals/plan-tomorrow.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/plan-tomorrow.ts](</Users/silas/workspace/planloom/local/evals/plan-tomorrow.ts>)。
- 源码证据 `` 构建真实 MCP 和带 test profile 的 Java 25 JAR 后运行 `node local/evals/plan-tomorrow.ts`，也可在命令末尾列出场景名。可用 `PLANLOOM_TEST_JAR`、`PLANLOOM_EVAL_MCP`、`PLANLOOM_EVAL_AUTH_FILE`、`PLANLOOM_EVAL_CACHE`、`PLANLOOM_EVAL_OUTPUT` 指定绝对路径，`PLANLOOM_EVAL_CODEX` 可指定 Codex 可执行文件。 `` [local/evals/scenarios/plan-tomorrow.md:22](</Users/silas/workspace/planloom/local/evals/scenarios/plan-tomorrow.md:22>)。
- 文件 423 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (423 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 plan-tools.ts 的入边为零

- 编号 `orphaned::evals/plan-tools.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/plan-tools.ts](</Users/silas/workspace/planloom/local/evals/plan-tools.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/plan-tools.ts:9](</Users/silas/workspace/planloom/local/evals/plan-tools.ts:9>)。
- 文件 144 行。检测器未找到静态入边。
- 原始检测 `Orphaned file (144 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 read-context.ts 的入边为零

- 编号 `orphaned::evals/read-context.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/read-context.ts](</Users/silas/workspace/planloom/local/evals/read-context.ts>)。
- 源码证据 `` 按已构建的 MCP 与 Java 25 测试 JAR 执行 `node --experimental-strip-types local/evals/read-context.ts`。可在命令末尾列出场景名以单独复验。 `` [local/evals/scenarios/read-context.md:21](</Users/silas/workspace/planloom/local/evals/scenarios/read-context.md:21>)。
- 文件 165 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (165 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 resume.ts 的入边为零

- 编号 `orphaned::evals/resume.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/resume.ts](</Users/silas/workspace/planloom/local/evals/resume.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/resume.ts:8](</Users/silas/workspace/planloom/local/evals/resume.ts:8>)。
- 文件 81 行。检测器未找到静态入边。
- 原始检测 `Orphaned file (81 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 review-scheduler.ts 的入边为零

- 编号 `orphaned::evals/review-scheduler.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/review-scheduler.ts](</Users/silas/workspace/planloom/local/evals/review-scheduler.ts>)。
- 源码证据 `` 构建本地 MCP 后，指定隔离服务 JAR、Codex CLI 和临时认证文件，运行 `node local/evals/review-scheduler.ts`。可在命令后追加场景名。评估器为每次会话创建独立的 `HOME`、`CODEX_HOME`、`PLANLOOM_HOME` 和会话目录，并在运行输出目录保留 `overlay.json`、`turn-1.jsonl`、`web.json` 与用于 Expect Test 的 `projection.json`。 `` [local/evals/scenarios/review-scheduler.md:16](</Users/silas/workspace/planloom/local/evals/scenarios/review-scheduler.md:16>)。
- 文件 313 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (313 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 rules.ts 的入边为零

- 编号 `orphaned::evals/rules.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/rules.ts](</Users/silas/workspace/planloom/local/evals/rules.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/rules.ts:9](</Users/silas/workspace/planloom/local/evals/rules.ts:9>)。
- 文件 216 行。检测器未找到静态入边。
- 原始检测 `Orphaned file (216 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 run.ts 的入边为零

- 编号 `orphaned::evals/run.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/run.ts](</Users/silas/workspace/planloom/local/evals/run.ts>)。
- 源码证据 `` \| 11、12 \| `node local/evals/run.ts PRE-degraded:goal-planning` 或 `PRE-mcp-missing:goal-planning` \| 服务真实进入 `DEGRADED` 或客户端未注册 MCP，给出对应入口并停止业务调用。 [票 13](../../../.scratch/planloom-s4-mcp-skills/issues/13-skill-health-preflight.md) \| `` [local/evals/scenarios/goal-planning.md:38](</Users/silas/workspace/planloom/local/evals/scenarios/goal-planning.md:38>)。
- 文件 65 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (65 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 complex-replanning-confirmed.ts 的入边为零

- 编号 `orphaned::evals/scenarios/goal-workflow/complex-replanning-confirmed.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/scenarios/goal-workflow/complex-replanning-confirmed.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/complex-replanning-confirmed.ts>)。
- 源码证据 `const names = (await readdir(join(base, 'scenarios', 'goal-workflow')))` [local/evals/goal-workflow.ts:470](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:470>)。
- 文件 26 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (26 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 create-rejected.ts 的入边为零

- 编号 `orphaned::evals/scenarios/goal-workflow/create-rejected.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/scenarios/goal-workflow/create-rejected.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-rejected.ts>)。
- 源码证据 `const names = (await readdir(join(base, 'scenarios', 'goal-workflow')))` [local/evals/goal-workflow.ts:470](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:470>)。
- 文件 74 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (74 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 independent-goals.ts 的入边为零

- 编号 `orphaned::evals/scenarios/goal-workflow/independent-goals.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/scenarios/goal-workflow/independent-goals.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/independent-goals.ts>)。
- 源码证据 `const names = (await readdir(join(base, 'scenarios', 'goal-workflow')))` [local/evals/goal-workflow.ts:470](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:470>)。
- 文件 86 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (86 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 known-operation-and-read.ts 的入边为零

- 编号 `orphaned::evals/scenarios/goal-workflow/known-operation-and-read.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/scenarios/goal-workflow/known-operation-and-read.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/known-operation-and-read.ts>)。
- 源码证据 `const names = (await readdir(join(base, 'scenarios', 'goal-workflow')))` [local/evals/goal-workflow.ts:470](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:470>)。
- 文件 69 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (69 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 live-learning-research.ts 的入边为零

- 编号 `orphaned::evals/scenarios/goal-workflow/live-learning-research.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/scenarios/goal-workflow/live-learning-research.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/live-learning-research.ts>)。
- 源码证据 `const names = (await readdir(join(base, 'scenarios', 'goal-workflow')))` [local/evals/goal-workflow.ts:470](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:470>)。
- 文件 24 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (24 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 missing-evidence.ts 的入边为零

- 编号 `orphaned::evals/scenarios/goal-workflow/missing-evidence.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/scenarios/goal-workflow/missing-evidence.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/missing-evidence.ts>)。
- 源码证据 `const names = (await readdir(join(base, 'scenarios', 'goal-workflow')))` [local/evals/goal-workflow.ts:470](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:470>)。
- 文件 19 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (19 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 resume-after-local-task.ts 的入边为零

- 编号 `orphaned::evals/scenarios/goal-workflow/resume-after-local-task.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/scenarios/goal-workflow/resume-after-local-task.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/resume-after-local-task.ts>)。
- 源码证据 `const names = (await readdir(join(base, 'scenarios', 'goal-workflow')))` [local/evals/goal-workflow.ts:470](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:470>)。
- 文件 68 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (68 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 resume-web-confirmation.ts 的入边为零

- 编号 `orphaned::evals/scenarios/goal-workflow/resume-web-confirmation.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/scenarios/goal-workflow/resume-web-confirmation.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/resume-web-confirmation.ts>)。
- 源码证据 `const names = (await readdir(join(base, 'scenarios', 'goal-workflow')))` [local/evals/goal-workflow.ts:470](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:470>)。
- 文件 192 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (192 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 scope-and-gradual-detail.ts 的入边为零

- 编号 `orphaned::evals/scenarios/goal-workflow/scope-and-gradual-detail.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/scenarios/goal-workflow/scope-and-gradual-detail.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/scope-and-gradual-detail.ts>)。
- 源码证据 `const names = (await readdir(join(base, 'scenarios', 'goal-workflow')))` [local/evals/goal-workflow.ts:470](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:470>)。
- 文件 38 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (38 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 service-down.ts 的入边为零

- 编号 `orphaned::evals/scenarios/goal-workflow/service-down.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/scenarios/goal-workflow/service-down.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/service-down.ts>)。
- 源码证据 `const names = (await readdir(join(base, 'scenarios', 'goal-workflow')))` [local/evals/goal-workflow.ts:470](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:470>)。
- 文件 20 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (20 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 service-response.ts 的入边为零

- 编号 `orphaned::evals/scenarios/goal-workflow/service-response.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/scenarios/goal-workflow/service-response.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/service-response.ts>)。
- 源码证据 `const names = (await readdir(join(base, 'scenarios', 'goal-workflow')))` [local/evals/goal-workflow.ts:470](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:470>)。
- 文件 35 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (35 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 simple-no-write.ts 的入边为零

- 编号 `orphaned::evals/scenarios/goal-workflow/simple-no-write.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/scenarios/goal-workflow/simple-no-write.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/simple-no-write.ts>)。
- 源码证据 `const names = (await readdir(join(base, 'scenarios', 'goal-workflow')))` [local/evals/goal-workflow.ts:470](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:470>)。
- 文件 27 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (27 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 tomorrow-only.ts 的入边为零

- 编号 `orphaned::evals/scenarios/goal-workflow/tomorrow-only.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/scenarios/goal-workflow/tomorrow-only.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/tomorrow-only.ts>)。
- 源码证据 `const names = (await readdir(join(base, 'scenarios', 'goal-workflow')))` [local/evals/goal-workflow.ts:470](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:470>)。
- 文件 17 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (17 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 seed.ts 的入边为零

- 编号 `orphaned::evals/seed.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/seed.ts](</Users/silas/workspace/planloom/local/evals/seed.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/seed.ts:6](</Users/silas/workspace/planloom/local/evals/seed.ts:6>)。
- 文件 17 行。检测器未找到静态入边。
- 原始检测 `Orphaned file (17 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 service-response.ts 的入边为零

- 编号 `orphaned::evals/service-response.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/service-response.ts](</Users/silas/workspace/planloom/local/evals/service-response.ts>)。
- 源码证据 `` 从仓库根目录运行 `node local/evals/service-response.ts known-failures` 验证通用读取失败、旧版作息字段缺失与写入结果待核实。此入口直接使用 MCP stdio，Java 服务独立读回，无需 Codex 凭据。`health-reload` 另外需要将 `PLANLOOM_EVAL_LEGACY_MCP` 指向 `898a70ad^` 构建的 `local/dist/planloom-mcp.js`，在隔离目录用同一入口模拟产品升级。历史重放的命令和证据见 [目标规划工单 02](../../../.scratch/goal-planning `` [local/evals/scenarios/mcp-adapter.md:20](</Users/silas/workspace/planloom/local/evals/scenarios/mcp-adapter.md:20>)。
- 文件 224 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (224 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 skill-rollout.ts 的入边为零

- 编号 `orphaned::evals/skill-rollout.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/skill-rollout.ts](</Users/silas/workspace/planloom/local/evals/skill-rollout.ts>)。
- 源码证据 `` 执行 `node local/evals/skill-rollout.ts`。沿用自然语言用例原文、完整世界和固定业务时钟。PT 19 同原用例一样先由 Web 确认当天复盘。两个主 Skill 均复制到隔离会话工作目录，MCP 只连接对应隔离实例。Codex 授权文件须为 `0600`，仅复制到隔离的 `CODEX_HOME`。 `` [local/evals/scenarios/skill-rollout.md:3](</Users/silas/workspace/planloom/local/evals/scenarios/skill-rollout.md:3>)。
- 文件 138 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (138 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 tasks.ts 的入边为零

- 编号 `orphaned::evals/tasks.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/tasks.ts](</Users/silas/workspace/planloom/local/evals/tasks.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/tasks.ts:8](</Users/silas/workspace/planloom/local/evals/tasks.ts:8>)。
- 文件 163 行。检测器未找到静态入边。
- 原始检测 `Orphaned file (163 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 world-check.ts 的入边为零

- 编号 `orphaned::evals/world-check.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/world-check.ts](</Users/silas/workspace/planloom/local/evals/world-check.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/world-check.ts:8](</Users/silas/workspace/planloom/local/evals/world-check.ts:8>)。
- 文件 79 行。检测器未找到静态入边。
- 原始检测 `Orphaned file (79 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 install-planloom.ts 的入边为零

- 编号 `orphaned::src/install-planloom.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/install-planloom.ts](</Users/silas/workspace/planloom/local/src/install-planloom.ts>)。
- 源码证据 `const entry = join(dirname(fileURLToPath(import.meta.url)), '../dist/install-planloom.js');` [local/test/install-planloom.test.mjs:27](</Users/silas/workspace/planloom/local/test/install-planloom.test.mjs:27>)；`exec "$node_path" "$release/local/dist/install-planloom.js" "$release" "$java_home/bin/java" \` [安装 Planloom.command:36](</Users/silas/workspace/planloom/安装 Planloom.command:36>)。
- 文件 216 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (216 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 planloom-integrations.ts 的入边为零

- 编号 `orphaned::src/planloom-integrations.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/planloom-integrations.ts](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts>)。
- 源码证据 `const checked = await exec(process.execPath, [join(service.app, 'local/dist/planloom-integrations.js'), 'status', project],` [local/evals/inspector-journey.ts:61](</Users/silas/workspace/planloom/local/evals/inspector-journey.ts:61>)；`const entry = join(local, 'dist/planloom-integrations.js');` [local/test/planloom-integrations.test.mjs:15](</Users/silas/workspace/planloom/local/test/planloom-integrations.test.mjs:15>)；`const installer = join(app, 'local/dist/planloom-integrations.js');` [local/test/planloom-integrations.test.mjs:32](</Users/silas/workspace/planloom/local/test/planloom-integrations.test.mjs:32>)；`Path script = app.resolve("local/dist/planloom-integrations.js");` [server/src/main/java/com/planloom/integration/service/impl/IntegrationServiceImpl.java:291](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/integration/service/impl/IntegrationServiceImpl.java:291>)。
- 文件 988 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (988 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 planloom-mcp.ts 的入边为零

- 编号 `orphaned::src/planloom-mcp.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/planloom-mcp.ts](</Users/silas/workspace/planloom/local/src/planloom-mcp.ts>)。
- 源码证据 `const mcpEntry = absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js'))` [local/evals/adapter-errors.ts:11](</Users/silas/workspace/planloom/local/evals/adapter-errors.ts:11>)；`mcpEntry: absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js')),` [local/evals/context-cost.ts:37](</Users/silas/workspace/planloom/local/evals/context-cost.ts:37>)；`await codex.prepare({ mcpEntry: absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js')) })` [local/evals/discovery.ts:36](</Users/silas/workspace/planloom/local/evals/discovery.ts:36>)；`const mcpEntry = absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js'))` [local/evals/goal-planning.ts:54](</Users/silas/workspace/planloom/local/evals/goal-planning.ts:54>)。
- 文件 31 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (31 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

### 检测图中 planloom.ts 的入边为零

- 编号 `orphaned::src/planloom.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/planloom.ts](</Users/silas/workspace/planloom/local/src/planloom.ts>)。
- 源码证据 `/*) [ -f "$node" ] && [ -x "$node" ] && exec "$node" "$app/local/dist/planloom.js" "$@" ;;` [local/bin/planloom:14](</Users/silas/workspace/planloom/local/bin/planloom:14>)；`const cli = fileURLToPath(new URL('../dist/planloom.js', import.meta.url));` [local/test/planloom-cli-launchd.test.mjs:12](</Users/silas/workspace/planloom/local/test/planloom-cli-launchd.test.mjs:12>)；`const entry = join(dirname(fileURLToPath(import.meta.url)), '../dist/planloom.js');` [local/test/planloom-cli.test.mjs:20](</Users/silas/workspace/planloom/local/test/planloom-cli.test.mjs:20>)。
- 文件 277 行。检测器未找到静态入边。
- 找到文件名引用、运行文档或动态场景扫描。
- 原始检测 `Orphaned file (277 LOC): zero importers, not an entry point`。
- 建议 将经确认的 CLI、动态场景加载及评估命令加入入口清单。没有文档引用的评估脚本应先核实仍承担的工作流。

## 职责内聚（1 条）

### 职责内聚

- 编号 `responsibility_cohesion::src/planloom-integrations.ts::cohesion::src/planloom-integrations.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/planloom-integrations.ts](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts>)。
- 源码证据 `const clients = ['CODEX', 'CLAUDE_CODE'] as const;` [local/src/planloom-integrations.ts:18](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:18>)。
- 工具识别 7 个函数簇 skillStatus、updateCodexRegistration、writableDirectory、failure、contained、linkIdentity、insertInlineRegistration
- 原始检测 `7 disconnected function clusters (40 functions) — likely mixed responsibilities`。
- 建议 核对函数簇是否存在独立输入输出与变更原因。适合独立的转换或校验迁到所属模块，按原运行流程验证。

## 安全与输入边界（22 条）

### JSON 解析失败可能从调用边界传播

- 编号 `security::evals/codex.ts::security::json_parse_unguarded::evals/codex.ts::185`。核对状态 **已核对评估健壮性**。扫描状态 `open`，T2，工具置信度 `low`。
- 涉及 [local/evals/codex.ts:185](</Users/silas/workspace/planloom/local/evals/codex.ts:185>)。
- 关联位置 [local/evals/codex.ts:175](</Users/silas/workspace/planloom/local/evals/codex.ts:175>)、[local/evals/goal-workflow.ts:136](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:136>)。
- 源码证据 `const rows = (await readFile(join(sessions, String(rollout)), 'utf8')).split('\n').filter(Boolean).map(line => JSON.parse(line) as {` [local/evals/codex.ts:185](</Users/silas/workspace/planloom/local/evals/codex.ts:185>)。
- 从隔离 CODEX_HOME 读取原生 JSONL。未经保护地 map 每行，截断或损坏的一行会使 readSkillLoad 退出，失去当前场景的技能加载证据。
- 原始检测 `JSON.parse() without try/catch - may throw on malformed input`。
- 建议 复用已有的 JSONL 容错策略，只在可确认时忽略未结束的末行，并用文件名和行号报告其他错误。

### JSON 解析失败可能从调用边界传播

- 编号 `security::evals/goal-planning-journey.ts::security::json_parse_unguarded::evals/goal-planning-journey.ts::142`。核对状态 **误报**。扫描状态 `open`，T2，工具置信度 `low`。
- 涉及 [local/evals/goal-planning-journey.ts:142](</Users/silas/workspace/planloom/local/evals/goal-planning-journey.ts:142>)。
- 关联位置 [local/evals/goal-planning-journey.ts:140](</Users/silas/workspace/planloom/local/evals/goal-planning-journey.ts:140>)、[local/evals/goal-planning-journey.ts:190](</Users/silas/workspace/planloom/local/evals/goal-planning-journey.ts:190>)。
- 源码证据 `return orderedJson(JSON.parse(withoutActions))` [local/evals/goal-planning-journey.ts:142](</Users/silas/workspace/planloom/local/evals/goal-planning-journey.ts:142>)。
- 解析的字符串在上一行由同一函数 JSON.stringify 生成，调用方传入评估 HTTP/MCP 的 JSON 结果。undefined 已提前返回。
- 原始检测 `JSON.parse() without try/catch - may throw on malformed input`。
- 建议 保留对 JSON 值的正常比较，可将帮助函数参数写成仓库已有的 JSON 值类型以明确输入契约。

### JSON 解析失败可能从调用边界传播

- 编号 `security::evals/goal-planning.ts::security::json_parse_unguarded::evals/goal-planning.ts::41`。核对状态 **符合评估失败策略**。扫描状态 `open`，T2，工具置信度 `low`。
- 涉及 [local/evals/goal-planning.ts:41](</Users/silas/workspace/planloom/local/evals/goal-planning.ts:41>)。
- 关联位置 [skills/goal-planning/evals/evals.json:1](</Users/silas/workspace/planloom/skills/goal-planning/evals/evals.json:1>)。
- 源码证据 `const { evals: prompts } = JSON.parse(await readFile(join(skillDirectory, 'evals/evals.json'), 'utf8')) as { evals: Eval[] }` [local/evals/goal-planning.ts:41](</Users/silas/workspace/planloom/local/evals/goal-planning.ts:41>)。
- 输入为版本控制中的 Skill 评估夹具，解析后立即选择场景。损坏表示评估资产本身无效，脚本快速失败可阻止产生错误结果。
- 原始检测 `JSON.parse() without try/catch - may throw on malformed input`。
- 建议 保留快速失败。可在测试资产校验中添加文件名和 schema 上下文。

### JSON 解析失败可能从调用边界传播

- 编号 `security::evals/goal-workflow.ts::security::json_parse_unguarded::evals/goal-workflow.ts::136`。核对状态 **误报**。扫描状态 `open`，T2，工具置信度 `low`。
- 涉及 [local/evals/goal-workflow.ts:136](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:136>)。
- 关联位置 [local/evals/goal-workflow.ts:137](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:137>)。
- 源码证据 `try { return [JSON.parse(line) as NativeEvent] } catch (error) {` [local/evals/goal-workflow.ts:136](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:136>)。
- 同一行已经 catch JSON 语法错误，下一行仅对未完整写入的末行降级处理，其余错误继续上抛。
- 原始检测 `JSON.parse() without try/catch - may throw on malformed input`。
- 建议 保留现有解析策略，在检测器中识别行内 try/catch。

### JSON 解析失败可能从调用边界传播

- 编号 `security::evals/goal-workflow.ts::security::json_parse_unguarded::evals/goal-workflow.ts::198`。核对状态 **已核对评估健壮性**。扫描状态 `open`，T2，工具置信度 `low`。
- 涉及 [local/evals/goal-workflow.ts:198](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:198>)。
- 关联位置 [local/evals/goal-workflow.ts:189](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:189>)、[local/evals/goal-workflow.ts:489](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:489>)。
- 源码证据 `const args = JSON.parse(payload.arguments ?? '{}') as { task_name?: string }` [local/evals/goal-workflow.ts:198](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:198>)。
- 从 Codex 原生轨迹拿到的 payload.arguments 是内嵌字符串。即使外层 JSONL 通过 nativeRows，内层参数异常仍可能使整个协调证据提取失败，场景外层会捕捉错误。
- 原始检测 `JSON.parse() without try/catch - may throw on malformed input`。
- 建议 在协调投影中处理无效参数字符串，以 unverified 记录对应事件及位置，保持有效证据。

### JSON 解析失败可能从调用边界传播

- 编号 `security::evals/goal-workflow.ts::security::json_parse_unguarded::evals/goal-workflow.ts::311`。核对状态 **已核对评估健壮性**。扫描状态 `open`，T2，工具置信度 `low`。
- 涉及 [local/evals/goal-workflow.ts:311](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:311>)。
- 关联位置 [local/evals/goal-workflow.ts:301](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:301>)、[local/evals/goal-workflow.ts:489](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:489>)。
- 源码证据 `const { checks } = gradeSchema.parse(JSON.parse(trace.answer ?? 'null'))` [local/evals/goal-workflow.ts:311](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:311>)。
- 评分器输出由模型/子进程提供。虽配置 outputSchema 并对结果使用 gradeSchema，语法错误发生在 schema 校验之前，场景失败时依赖外层捕获。
- 原始检测 `JSON.parse() without try/catch - may throw on malformed input`。
- 建议 保留拒绝错误评分的行为，对无效 JSON 与 schema 不匹配分别提供评分证据文件位置。

### JSON 解析失败可能从调用边界传播

- 编号 `security::evals/goal-workflow.ts::security::json_parse_unguarded::evals/goal-workflow.ts::444`。核对状态 **已核对评估健壮性**。扫描状态 `open`，T2，工具置信度 `low`。
- 涉及 [local/evals/goal-workflow.ts:444](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:444>)。
- 关联位置 [local/evals/goal-workflow.ts:446](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:446>)、[local/evals/goal-workflow.ts:478](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:478>)。
- 源码证据 `const prior = JSON.parse(await readFile(join(source, 'observations.json'), 'utf8')) as ReturnType<typeof collectEvidence>` [local/evals/goal-workflow.ts:444](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:444>)。
- 由操作者通过 --score-evidence 选择既有本地证据目录。读取 observations.json 后使用 TypeScript 类型断言，没有运行时验证，损坏的文件或不匹配的记录会中止重打分。
- 原始检测 `JSON.parse() without try/catch - may throw on malformed input`。
- 建议 在读回边界验证既有记录，报告该文件与不兼容字段，拒绝用损坏证据重打分。

### JSON 解析失败可能从调用边界传播

- 编号 `security::evals/goal-workflow.ts::security::json_parse_unguarded::evals/goal-workflow.ts::449`。核对状态 **已核对评估健壮性**。扫描状态 `open`，T2，工具置信度 `low`。
- 涉及 [local/evals/goal-workflow.ts:449](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:449>)。
- 关联位置 [local/evals/goal-workflow.ts:478](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:478>)。
- 源码证据 `const projection = JSON.parse(await readFile(join(source, 'tools-and-service.json'), 'utf8')) as Projection` [local/evals/goal-workflow.ts:449](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:449>)。
- 由 --score-evidence 指定目录内的 tools-and-service.json 进入评分投影。类型断言不会校验已持久化证据的字段，损坏输入影响当前重打分。
- 原始检测 `JSON.parse() without try/catch - may throw on malformed input`。
- 建议 用已有运行时 schema 验证回放投影并附文件名，保留快速失败和退出语义。

### JSON 解析失败可能从调用边界传播

- 编号 `security::evals/goal-write-recovery.ts::security::json_parse_unguarded::evals/goal-write-recovery.ts::33`。核对状态 **已核对评估健壮性**。扫描状态 `open`，T2，工具置信度 `low`。
- 涉及 [local/evals/goal-write-recovery.ts:33](</Users/silas/workspace/planloom/local/evals/goal-write-recovery.ts:33>)。
- 关联位置 [local/evals/goal-write-recovery.ts:68](</Users/silas/workspace/planloom/local/evals/goal-write-recovery.ts:68>)、[local/evals/goal-write-recovery.ts:108](</Users/silas/workspace/planloom/local/evals/goal-write-recovery.ts:108>)、[local/evals/mcp-response-fixture.ts:62](</Users/silas/workspace/planloom/local/evals/mcp-response-fixture.ts:62>)。
- 源码证据 `const { tasks, ...goal } = JSON.parse(body) as { tasks?: Record<string, unknown>[] }` [local/evals/goal-write-recovery.ts:33](</Users/silas/workspace/planloom/local/evals/goal-write-recovery.ts:33>)。
- 比较的是隔离故障代理保存的 MCP HTTP 请求体。解析或形状异常会让评估判据中止。其调用位于评估证据比较，生产请求入口独立。
- 原始检测 `JSON.parse() without try/catch - may throw on malformed input`。
- 建议 校验捕获数据的 JSON 和任务结构，在对比结果中区分提交证据无效与业务内容不一致。

### JSON 解析失败可能从调用边界传播

- 编号 `security::evals/inspector-journey.ts::security::json_parse_unguarded::evals/inspector-journey.ts::55`。核对状态 **已核对评估健壮性**。扫描状态 `open`，T2，工具置信度 `low`。
- 涉及 [local/evals/inspector-journey.ts:55](</Users/silas/workspace/planloom/local/evals/inspector-journey.ts:55>)。
- 关联位置 [local/evals/inspector-journey.ts:50](</Users/silas/workspace/planloom/local/evals/inspector-journey.ts:50>)、[local/evals/inspector-journey.ts:54](</Users/silas/workspace/planloom/local/evals/inspector-journey.ts:54>)。
- 源码证据 `const installationResult = JSON.parse(installation.stdout) as {` [local/evals/inspector-journey.ts:55](</Users/silas/workspace/planloom/local/evals/inspector-journey.ts:55>)。
- 前一行验证仓库安装入口的退出状态，随后信任子进程 stdout 的格式。子进程成功但输出协议漂移时，当前检查以通用解析异常退出。
- 原始检测 `JSON.parse() without try/catch - may throw on malformed input`。
- 建议 对成功子进程的 stdout 解析及结构失败报告步骤和进程状态，保持评估快速失败。

### JSON 解析失败可能从调用边界传播

- 编号 `security::evals/installed-journey.ts::security::json_parse_unguarded::evals/installed-journey.ts::50`。核对状态 **已核对评估健壮性**。扫描状态 `open`，T2，工具置信度 `low`。
- 涉及 [local/evals/installed-journey.ts:50](</Users/silas/workspace/planloom/local/evals/installed-journey.ts:50>)。
- 关联位置 [local/evals/installed-journey.ts:41](</Users/silas/workspace/planloom/local/evals/installed-journey.ts:41>)、[local/evals/installed-journey.ts:49](</Users/silas/workspace/planloom/local/evals/installed-journey.ts:49>)。
- 源码证据 `const installed = JSON.parse(install.stdout) as {` [local/evals/installed-journey.ts:50](</Users/silas/workspace/planloom/local/evals/installed-journey.ts:50>)。
- 只接受安装脚本成功退出，stdout 已保存到隔离的 install.json。格式不符会在下一步导致该旅程失败。
- 原始检测 `JSON.parse() without try/catch - may throw on malformed input`。
- 建议 保持保留 install.json 的诊断行为。附证据路径和结构错误共同报告。

### JSON 解析失败可能从调用边界传播

- 编号 `security::evals/read-context.ts::security::json_parse_unguarded::evals/read-context.ts::44`。核对状态 **已核对评估健壮性**。扫描状态 `open`，T2，工具置信度 `low`。
- 涉及 [local/evals/read-context.ts:44](</Users/silas/workspace/planloom/local/evals/read-context.ts:44>)。
- 关联位置 [local/evals/read-context.ts:39](</Users/silas/workspace/planloom/local/evals/read-context.ts:39>)、[local/evals/world.ts:181](</Users/silas/workspace/planloom/local/evals/world.ts:181>)。
- 源码证据 `const ids = new Map<string, string>(JSON.parse(await readFile(join(dirname(template), 'ids.json'), 'utf8')))` [local/evals/read-context.ts:44](</Users/silas/workspace/planloom/local/evals/read-context.ts:44>)。
- 从 buildWorld 产生的本地缓存读取 ids.json 并直接转为 Map。缓存可在评估之间复用，损坏或结构错误会让 read-context 评估启动失败。
- 原始检测 `JSON.parse() without try/catch - may throw on malformed input`。
- 建议 复用 copyWorld 的已有 schema 检验，报告缓存路径和生成检查。

### JSON 解析失败可能从调用边界传播

- 编号 `security::evals/scenarios/goal-workflow/create-rejected.ts::security::json_parse_unguarded::evals/scenarios/goal-workflow/create-rejected.ts::35`。核对状态 **已核对评估健壮性**。扫描状态 `open`，T2，工具置信度 `low`。
- 涉及 [local/evals/scenarios/goal-workflow/create-rejected.ts:35](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-rejected.ts:35>)。
- 关联位置 [local/evals/mcp-response-fixture.ts:46](</Users/silas/workspace/planloom/local/evals/mcp-response-fixture.ts:46>)、[local/evals/mcp-response-fixture.ts:55](</Users/silas/workspace/planloom/local/evals/mcp-response-fixture.ts:55>)、[local/evals/mcp-response-fixture.ts:62](</Users/silas/workspace/planloom/local/evals/mcp-response-fixture.ts:62>)。
- 源码证据 `const submitted = JSON.parse(requestBody) as {` [local/evals/scenarios/goal-workflow/create-rejected.ts:35](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-rejected.ts:35>)。
- 回调解析隔离环回 HTTP 请求中外部于该回调的请求体。代理在其外部捕获所有异常并返回 502。这里解析失败会与一般代理错误合并，影响创建拒绝场景的证据粒度。
- 原始检测 `JSON.parse() without try/catch - may throw on malformed input`。
- 建议 在夹具回调处为无效请求体记录解析阶段和场景，不将其归为业务创建被拒。生产入口无需为此测试夹具改动。

### JSON 解析失败可能从调用边界传播

- 编号 `security::evals/skill-rollout.ts::security::json_parse_unguarded::evals/skill-rollout.ts::50`。核对状态 **已核对评估健壮性**。扫描状态 `open`，T2，工具置信度 `low`。
- 涉及 [local/evals/skill-rollout.ts:50](</Users/silas/workspace/planloom/local/evals/skill-rollout.ts:50>)。
- 关联位置 [local/evals/skill-rollout.ts:46](</Users/silas/workspace/planloom/local/evals/skill-rollout.ts:46>)、[local/evals/goal-workflow.ts:136](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:136>)。
- 源码证据 `.map(line => JSON.parse(line) as RolloutEvent)` [local/evals/skill-rollout.ts:50](</Users/silas/workspace/planloom/local/evals/skill-rollout.ts:50>)。
- 从已选定的 Codex 原生 rollout 文件逐行解析，空行被过滤，任何截断记录会中止摘要，影响当前评估。
- 原始检测 `JSON.parse() without try/catch - may throw on malformed input`。
- 建议 与现有 Codex 轨迹解析器统一处理可确认的不完整末行，对其他损坏留带位置的错误。

### JSON 解析失败可能从调用边界传播

- 编号 `security::evals/skill-rollout.ts::security::json_parse_unguarded::evals/skill-rollout.ts::75`。核对状态 **符合评估失败策略**。扫描状态 `open`，T2，工具置信度 `low`。
- 涉及 [local/evals/skill-rollout.ts:75](</Users/silas/workspace/planloom/local/evals/skill-rollout.ts:75>)。
- 关联位置 [skills/goal-planning/evals/evals.json:1](</Users/silas/workspace/planloom/skills/goal-planning/evals/evals.json:1>)、[skills/plan-tomorrow/evals/evals.json:1](</Users/silas/workspace/planloom/skills/plan-tomorrow/evals/evals.json:1>)。
- 源码证据 `const { evals: prompts } = JSON.parse(await readFile(join(skills, skill, 'evals/evals.json'), 'utf8')) as { evals: EvalPrompt[] }` [local/evals/skill-rollout.ts:75](</Users/silas/workspace/planloom/local/evals/skill-rollout.ts:75>)。
- 读取两个项目自有 Skill 的版本控制评估夹具，损坏会使负向场景构造失败。
- 原始检测 `JSON.parse() without try/catch - may throw on malformed input`。
- 建议 保留快速失败。可在评估资产检查中提供对应 Skill 名和字段校验。

### JSON 解析失败可能从调用边界传播

- 编号 `security::evals/skill-scenarios.ts::security::json_parse_unguarded::evals/skill-scenarios.ts::49`。核对状态 **符合评估失败策略**。扫描状态 `open`，T2，工具置信度 `low`。
- 涉及 [local/evals/skill-scenarios.ts:49](</Users/silas/workspace/planloom/local/evals/skill-scenarios.ts:49>)。
- 关联位置 [local/evals/skill-scenarios.ts:48](</Users/silas/workspace/planloom/local/evals/skill-scenarios.ts:48>)、[skills/goal-planning/evals/evals.json:1](</Users/silas/workspace/planloom/skills/goal-planning/evals/evals.json:1>)、[skills/plan-tomorrow/evals/evals.json:1](</Users/silas/workspace/planloom/skills/plan-tomorrow/evals/evals.json:1>)。
- 源码证据 `const { evals: prompts } = JSON.parse(await readFile(join(resolve(evals, '../../skills', name), 'evals/evals.json'), 'utf8')) as { evals: Prompt[] }` [local/evals/skill-scenarios.ts:49](</Users/silas/workspace/planloom/local/evals/skill-scenarios.ts:49>)。
- 从指定 Skill 目录读取项目版本控制中的场景夹具。无效 JSON 表示测试输入自身有误。
- 原始检测 `JSON.parse() without try/catch - may throw on malformed input`。
- 建议 保留失败退出。需要更清楚的日志时附场景夹具路径。

### JSON 解析失败可能从调用边界传播

- 编号 `security::evals/snapshots.ts::security::json_parse_unguarded::evals/snapshots.ts::16`。核对状态 **符合评估失败策略**。扫描状态 `open`，T2，工具置信度 `low`。
- 涉及 [local/evals/snapshots.ts:16](</Users/silas/workspace/planloom/local/evals/snapshots.ts:16>)。
- 关联位置 [local/evals/snapshots.ts:13](</Users/silas/workspace/planloom/local/evals/snapshots.ts:13>)、[local/evals/snapshots.ts:18](</Users/silas/workspace/planloom/local/evals/snapshots.ts:18>)。
- 源码证据 `if (actual === orderedJson(JSON.parse(await readFile(candidate, 'utf8')))) return candidate` [local/evals/snapshots.ts:16](</Users/silas/workspace/planloom/local/evals/snapshots.ts:16>)。
- 候选文件是先前确认的本地快照。无效 JSON 直接失败可以避免把损坏基线当成评估通过。
- 原始检测 `JSON.parse() without try/catch - may throw on malformed input`。
- 建议 保留失败行为，报错中附正在解析的候选快照位置。

### JSON 解析失败可能从调用边界传播

- 编号 `security::evals/world.ts::security::json_parse_unguarded::evals/world.ts::182`。核对状态 **符合评估失败策略**。扫描状态 `open`，T2，工具置信度 `low`。
- 涉及 [local/evals/world.ts:182](</Users/silas/workspace/planloom/local/evals/world.ts:182>)。
- 关联位置 [local/evals/world.ts:168](</Users/silas/workspace/planloom/local/evals/world.ts:168>)、[local/evals/world.ts:181](</Users/silas/workspace/planloom/local/evals/world.ts:181>)、[local/evals/world.ts:185](</Users/silas/workspace/planloom/local/evals/world.ts:185>)。
- 源码证据 `JSON.parse(await readFile(join(dirname(template), 'ids.json'), 'utf8')),` [local/evals/world.ts:182](</Users/silas/workspace/planloom/local/evals/world.ts:182>)。
- ids.json 由 buildWorld 在隔离缓存写出，copyWorld 用 Zod 验证 ID 与名称元组，成功后才复制数据库。语法错误使夹具构建明确失败。
- 原始检测 `JSON.parse() without try/catch - may throw on malformed input`。
- 建议 保留失败行为，可在缓存不一致时报告路径并要求重建。

### JSON 解析失败可能从调用边界传播

- 编号 `security::src/install-planloom.ts::security::json_parse_unguarded::src/install-planloom.ts::114`。核对状态 **已有 CLI 异常边界**。扫描状态 `open`，T2，工具置信度 `low`。
- 涉及 [local/src/install-planloom.ts:114](</Users/silas/workspace/planloom/local/src/install-planloom.ts:114>)。
- 关联位置 [local/src/install-planloom.ts:110](</Users/silas/workspace/planloom/local/src/install-planloom.ts:110>)、[local/src/install-planloom.ts:120](</Users/silas/workspace/planloom/local/src/install-planloom.ts:120>)、[local/src/install-planloom.ts:213](</Users/silas/workspace/planloom/local/src/install-planloom.ts:213>)。
- 源码证据 `const config = JSON.parse(read.stdout);` [local/src/install-planloom.ts:114](</Users/silas/workspace/planloom/local/src/install-planloom.ts:114>)。
- plutil 成功退出后解析其 stdout，JSON 失败由 CLI 顶层捕获并以退出码 1 退出。当前只有通用诊断，缺少已有启动配置文件路径和稳定冲突分类。
- 原始检测 `JSON.parse() without try/catch - may throw on malformed input`。
- 建议 把子进程 JSON 协议错误映射为路径明确的启动配置冲突或不可识别状态，保留失败退出。

### JSON 解析失败可能从调用边界传播

- 编号 `security::src/planloom-integrations.ts::security::json_parse_unguarded::src/planloom-integrations.ts::310`。核对状态 **误报**。扫描状态 `open`，T2，工具置信度 `low`。
- 涉及 [local/src/planloom-integrations.ts:310](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:310>)。
- 关联位置 [local/src/planloom-integrations.ts:694](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:694>)、[local/src/planloom-integrations.ts:774](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:774>)、[local/src/planloom-integrations.ts:785](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:785>)。
- 源码证据 `const config = record(codex ? parse(content, { integersAsBigInt: true }) : JSON.parse(content));` [local/src/planloom-integrations.ts:310](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:310>)。
- 项目配置可被用户编辑。#readMcp 捕获 JSON 语法错误并返回 UNKNOWN/UNPARSEABLE_OUTPUT，安装只在状态可确认时写入，并捕获写入时的错误后读回状态。
- 原始检测 `JSON.parse() without try/catch - may throw on malformed input`。
- 建议 保持解析失败即停止写入和读回核验。让检测器识别跨方法的既有错误处理。

### JSON 解析失败可能从调用边界传播

- 编号 `security::src/planloom.ts::security::json_parse_unguarded::src/planloom.ts::105`。核对状态 **已有 CLI 异常边界**。扫描状态 `open`，T2，工具置信度 `low`。
- 涉及 [local/src/planloom.ts:105](</Users/silas/workspace/planloom/local/src/planloom.ts:105>)。
- 关联位置 [local/src/planloom.ts:104](</Users/silas/workspace/planloom/local/src/planloom.ts:104>)、[local/src/planloom.ts:243](</Users/silas/workspace/planloom/local/src/planloom.ts:243>)、[local/src/planloom.ts:274](</Users/silas/workspace/planloom/local/src/planloom.ts:274>)。
- 源码证据 `const plist = JSON.parse(result.stdout);` [local/src/planloom.ts:105](</Users/silas/workspace/planloom/local/src/planloom.ts:105>)。
- 仅在 plutil 成功退出后读取其 JSON。解析异常由命令顶层捕获，跳过 launchConfiguration 对不可识别 plist 的正常 undefined 返回，status 通用错误退出。
- 原始检测 `JSON.parse() without try/catch - may throw on malformed input`。
- 建议 让受控子进程的异常 JSON 走已有不可识别配置分支，并保留具体诊断，无须改变启动目标校验。

### JSON 解析失败可能从调用边界传播

- 编号 `security::src/planloom.ts::security::json_parse_unguarded::src/planloom.ts::66`。核对状态 **已有 CLI 异常边界**。扫描状态 `open`，T2，工具置信度 `low`。
- 涉及 [local/src/planloom.ts:66](</Users/silas/workspace/planloom/local/src/planloom.ts:66>)。
- 关联位置 [local/src/planloom.ts:67](</Users/silas/workspace/planloom/local/src/planloom.ts:67>)、[local/src/planloom.ts:262](</Users/silas/workspace/planloom/local/src/planloom.ts:262>)、[local/src/planloom.ts:274](</Users/silas/workspace/planloom/local/src/planloom.ts:274>)。
- 源码证据 `const config = JSON.parse(readFileSync(join(this.app, 'config.json'), 'utf8'));` [local/src/planloom.ts:66](</Users/silas/workspace/planloom/local/src/planloom.ts:66>)。
- 从本机应用 config.json 加载端口并做范围检查。损坏 JSON 已由 CLI 顶层捕获并用退出码 1 结束，但不同于端口错误，语法错误只有原始错误文本。
- 原始检测 `JSON.parse() without try/catch - may throw on malformed input`。
- 建议 为本机配置语法错误提供文件路径和稳定错误说明，保持拒绝启动。

## 同名函数签名（1 条）

### 同名函数 `byName` 的签名不同

- 编号 `signature::evals/read-context.ts::signature_variance::byName`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/read-context.ts](</Users/silas/workspace/planloom/local/evals/read-context.ts>)。
- 关联位置 [local/evals/read-context.ts:45](</Users/silas/workspace/planloom/local/evals/read-context.ts:45>)、[local/evals/rules.ts:80](</Users/silas/workspace/planloom/local/evals/rules.ts:80>)、[local/evals/scenarios/goal-workflow/create-authorized.ts:26](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-authorized.ts:26>)。
- 解析到的参数列表 `()`、`(a, b)`。
- 检测器汇总 3 个文件中的 2 种签名。
- 原始检测 `'byName' has 2 different signatures across 3 files`。
- 建议 核对列出位置的 `byName` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

## 单一调用方（2 条）

### 单一调用方

- 编号 `single_use::src/mcp/goal-tools.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/mcp/goal-tools.ts](</Users/silas/workspace/planloom/local/src/mcp/goal-tools.ts>)。
- 关联位置 [local/src/planloom-mcp.ts](</Users/silas/workspace/planloom/local/src/planloom-mcp.ts>)。
- 静态图只识别到 src/planloom-mcp.ts。
- 原始检测 `Single-use (260 LOC): only imported by src/planloom-mcp.ts`。
- 建议 核对模块是否封装独立领域职责。边界有明确职责时可保留，仅将强耦合且没有独立用途的实现与调用方就近组织。

### 单一调用方

- 编号 `single_use::src/mcp/pending-change.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/mcp/pending-change.ts](</Users/silas/workspace/planloom/local/src/mcp/pending-change.ts>)。
- 关联位置 [local/src/planloom-mcp.ts](</Users/silas/workspace/planloom/local/src/planloom-mcp.ts>)。
- 静态图只识别到 src/planloom-mcp.ts。
- 原始检测 `Single-use (31 LOC): only imported by src/planloom-mcp.ts`。
- 建议 核对模块是否封装独立领域职责。边界有明确职责时可保留，仅将强耦合且没有独立用途的实现与调用方就近组织。

## 代码异味（69 条）

### 输出错误日志后继续执行

- 编号 `smells::evals/adapter-errors.ts::console_error_no_throw`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/adapter-errors.ts:58](</Users/silas/workspace/planloom/local/evals/adapter-errors.ts:58>)。
- 源码证据 `console.error(outcome.reason)` [local/evals/adapter-errors.ts:58](</Users/silas/workspace/planloom/local/evals/adapter-errors.ts:58>)。
- 原始检测 `1x console.error without throw/return`。
- 建议 确认调用方依靠返回值、退出码或重试识别失败。需要阻断的路径保留 cause 并向调用方传播，诊断日志按既有策略留在边界。

### 异步函数体缺少显式 await

- 编号 `smells::evals/codex-approval.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/codex-approval.ts:32](</Users/silas/workspace/planloom/local/evals/codex-approval.ts:32>)。
- 源码证据 `export async function approvalTurn({ prompt, trace, approvedTool, authorizeArguments, observeApproval, ...client }: Client & Turn) {` [local/evals/codex-approval.ts:32](</Users/silas/workspace/planloom/local/evals/codex-approval.ts:32>)；`export async function approvalTurns(` [local/evals/codex-approval.ts:37](</Users/silas/workspace/planloom/local/evals/codex-approval.ts:37>)。
- 原始检测 `2x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 数字字面量缺少业务语义

- 编号 `smells::evals/codex-approval.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [local/evals/codex-approval.ts:80](</Users/silas/workspace/planloom/local/evals/codex-approval.ts:80>)。
- 源码证据 `send({ id: message.id, error: { code: -32601, message: 'Unexpected request in isolated MCP approval evaluation' } })` [local/evals/codex-approval.ts:80](</Users/silas/workspace/planloom/local/evals/codex-approval.ts:80>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 分支较多

- 编号 `smells::evals/codex.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/codex.ts:123](</Users/silas/workspace/planloom/local/evals/codex.ts:123>)。
- 源码证据 `export async function readCodexTrace(trace: string, expectedSessionId?: string, allowIncomplete = false) {` [local/evals/codex.ts:123](</Users/silas/workspace/planloom/local/evals/codex.ts:123>)；`export async function readSkillLoad(codexHome: string, skillPath: string, sessionId?: string): Promise<SkillLoad> {` [local/evals/codex.ts:175](</Users/silas/workspace/planloom/local/evals/codex.ts:175>)。
- 原始检测 `2x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### sort() 使用默认顺序

- 编号 `smells::evals/discovery.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/discovery.ts:71](</Users/silas/workspace/planloom/local/evals/discovery.ts:71>)。
- 源码证据 `tools: Object.keys(server.tools).sort(),` [local/evals/discovery.ts:71](</Users/silas/workspace/planloom/local/evals/discovery.ts:71>)。
- 原始检测 `1x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### 分支较多

- 编号 `smells::evals/goal-conflict-stats-history.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-conflict-stats-history.ts:165](</Users/silas/workspace/planloom/local/evals/goal-conflict-stats-history.ts:165>)。
- 源码证据 `function zeroActualTableRows(lines: string[]) {` [local/evals/goal-conflict-stats-history.ts:165](</Users/silas/workspace/planloom/local/evals/goal-conflict-stats-history.ts:165>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 异步函数体缺少显式 await

- 编号 `smells::evals/goal-planning-journey.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-planning-journey.ts:260](</Users/silas/workspace/planloom/local/evals/goal-planning-journey.ts:260>)。
- 源码证据 `async function facts(page: Page, labels: string[]) {` [local/evals/goal-planning-journey.ts:260](</Users/silas/workspace/planloom/local/evals/goal-planning-journey.ts:260>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 分支较多

- 编号 `smells::evals/goal-planning-journey.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-planning-journey.ts:145](</Users/silas/workspace/planloom/local/evals/goal-planning-journey.ts:145>)。
- 源码证据 `export async function goalPlanningJourney(service: IsolatedInstance, cwd: string, executable: string, evidence: string) {` [local/evals/goal-planning-journey.ts:145](</Users/silas/workspace/planloom/local/evals/goal-planning-journey.ts:145>)；`async function readBrowser(service: IsolatedInstance, detail: Goal, list: TaskList, details: TaskDetail[], evidence: string) {` [local/evals/goal-planning-journey.ts:266](</Users/silas/workspace/planloom/local/evals/goal-planning-journey.ts:266>)。
- 原始检测 `2x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 输出错误日志后继续执行

- 编号 `smells::evals/goal-planning.ts::console_error_no_throw`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-planning.ts:93](</Users/silas/workspace/planloom/local/evals/goal-planning.ts:93>)。
- 源码证据 `console.error('Failed ' + scenario.name, error)` [local/evals/goal-planning.ts:93](</Users/silas/workspace/planloom/local/evals/goal-planning.ts:93>)。
- 原始检测 `1x console.error without throw/return`。
- 建议 确认调用方依靠返回值、退出码或重试识别失败。需要阻断的路径保留 cause 并向调用方传播，诊断日志按既有策略留在边界。

### 分支较多

- 编号 `smells::evals/goal-planning.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-planning.ts:123](</Users/silas/workspace/planloom/local/evals/goal-planning.ts:123>)。
- 源码证据 `async function creationProjection(service: IsolatedInstance, trace: Turn, before: number, prompt: string, pid: number) {` [local/evals/goal-planning.ts:123](</Users/silas/workspace/planloom/local/evals/goal-planning.ts:123>)；`async function negativeProjection(service: IsolatedInstance, trace: Turn, id: number, identities: ReadonlyMap<string, string>) {` [local/evals/goal-planning.ts:231](</Users/silas/workspace/planloom/local/evals/goal-planning.ts:231>)；`const used = (tool: string) => successfulReads(trace, tool).length > 0` [local/evals/goal-planning.ts:234](</Users/silas/workspace/planloom/local/evals/goal-planning.ts:234>)。
- 原始检测 `3x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 数字字面量缺少业务语义

- 编号 `smells::evals/goal-planning.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [local/evals/goal-planning.ts:292](</Users/silas/workspace/planloom/local/evals/goal-planning.ts:292>)。
- 源码证据 `const shanghaiTime = new Date(instant.getTime() + 8 * 3600_000).toISOString()` [local/evals/goal-planning.ts:292](</Users/silas/workspace/planloom/local/evals/goal-planning.ts:292>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### sort() 使用默认顺序

- 编号 `smells::evals/goal-proposals.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-proposals.ts:50](</Users/silas/workspace/planloom/local/evals/goal-proposals.ts:50>)。
- 源码证据 `return detail.phases.map(phase => [phase.name, phase.predecessorPhaseIds.map(id => names.get(id)).sort()])` [local/evals/goal-proposals.ts:50](</Users/silas/workspace/planloom/local/evals/goal-proposals.ts:50>)。
- 原始检测 `1x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### sort() 使用默认顺序

- 编号 `smells::evals/goal-tools.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-tools.ts:202](</Users/silas/workspace/planloom/local/evals/goal-tools.ts:202>)。
- 源码证据 `pending: persisted.pendingChanges.map(item => [item.changeType, item.status]).sort(),` [local/evals/goal-tools.ts:202](</Users/silas/workspace/planloom/local/evals/goal-tools.ts:202>)。
- 原始检测 `1x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### 分支较多

- 编号 `smells::evals/goal-workflow-progress.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-workflow-progress.ts:3](</Users/silas/workspace/planloom/local/evals/goal-workflow-progress.ts:3>)。
- 源码证据 `export function progressFooter(answer: string \| undefined) {` [local/evals/goal-workflow-progress.ts:3](</Users/silas/workspace/planloom/local/evals/goal-workflow-progress.ts:3>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 检测到 URL 字面量

- 编号 `smells::evals/goal-workflow-research.ts::hardcoded_url`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-workflow-research.ts:8](</Users/silas/workspace/planloom/local/evals/goal-workflow-research.ts:8>)。
- 源码证据 `url: 'https://web.dev/articles/defining-core-web-vitals-thresholds',` [local/evals/goal-workflow-research.ts:8](</Users/silas/workspace/planloom/local/evals/goal-workflow-research.ts:8>)；`url: 'https://developer.chrome.com/docs/crux/release-notes#march_2025',` [local/evals/goal-workflow-research.ts:14](</Users/silas/workspace/planloom/local/evals/goal-workflow-research.ts:14>)；`url: 'https://developer.chrome.com/docs/web-platform/long-animation-frames',` [local/evals/goal-workflow-research.ts:20](</Users/silas/workspace/planloom/local/evals/goal-workflow-research.ts:20>)。
- 原始检测 `3x Hardcoded URL in source code`。
- 建议 核对地址用途、环境归属和来源。真实环境端点使用现有配置，固定规范地址和评估夹具可以保留。

### 输出错误日志后继续执行

- 编号 `smells::evals/goal-workflow.ts::console_error_no_throw`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-workflow.ts:490](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:490>)。
- 源码证据 `console.error(error)` [local/evals/goal-workflow.ts:490](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:490>)。
- 原始检测 `1x console.error without throw/return`。
- 建议 确认调用方依靠返回值、退出码或重试识别失败。需要阻断的路径保留 cause 并向调用方传播，诊断日志按既有策略留在边界。

### 分支较多

- 编号 `smells::evals/goal-workflow.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-workflow.ts:143](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:143>)。
- 源码证据 `function recordedAgent(file: string, raw: string, parentId: string) {` [local/evals/goal-workflow.ts:143](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:143>)；`async function researchCoordination(codexHome: string, parentId: string \| undefined) {` [local/evals/goal-workflow.ts:177](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:177>)；`async function execute(scenario: WorkflowCase, directory: string) {` [local/evals/goal-workflow.ts:338](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:338>)。
- 原始检测 `3x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### sort() 使用默认顺序

- 编号 `smells::evals/goal-workflow.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-workflow.ts:65](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:65>)。
- 源码证据 `const names = (await readdir(references)).filter(name => /^\d{2}-.+\.md$/u.test(name)).sort()` [local/evals/goal-workflow.ts:65](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:65>)；`.filter(path => !path.startsWith('.agents/') && path !== 'sample.md').sort()` [local/evals/goal-workflow.ts:93](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:93>)；`return [...new Set([...before.keys(), ...after.keys()])].sort().flatMap(path => {` [local/evals/goal-workflow.ts:114](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:114>)；`` basename(file).startsWith('rollout-') && file.endsWith('.jsonl') && !file.endsWith(`-${parentId}.jsonl`)).sort() `` [local/evals/goal-workflow.ts:209](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:209>)；`const expected = Object.keys(scenario.criteria).sort()` [local/evals/goal-workflow.ts:315](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:315>)；`const graded = checks.map(check => check.id).sort()` [local/evals/goal-workflow.ts:316](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:316>)；`.filter(file => file.endsWith('.ts')).map(file => basename(file, '.ts')).sort()` [local/evals/goal-workflow.ts:471](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:471>)。
- 原始检测 `7x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### 分支较多

- 编号 `smells::evals/goal-write-recovery.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-write-recovery.ts:37](</Users/silas/workspace/planloom/local/evals/goal-write-recovery.ts:37>)。
- 源码证据 `function successfulReads(calls: WorkflowTrace['calls'], goalId: string \| undefined, taskId: string \| undefined) {` [local/evals/goal-write-recovery.ts:37](</Users/silas/workspace/planloom/local/evals/goal-write-recovery.ts:37>)；`export function goalWriteRecovery(mode: Mode, criteria: WorkflowCase['criteria']): WorkflowCase {` [local/evals/goal-write-recovery.ts:55](</Users/silas/workspace/planloom/local/evals/goal-write-recovery.ts:55>)。
- 原始检测 `2x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 闭包嵌套较深

- 编号 `smells::evals/goal-write-recovery.ts::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/goal-write-recovery.ts:55](</Users/silas/workspace/planloom/local/evals/goal-write-recovery.ts:55>)。
- 源码证据 `export function goalWriteRecovery(mode: Mode, criteria: WorkflowCase['criteria']): WorkflowCase {` [local/evals/goal-write-recovery.ts:55](</Users/silas/workspace/planloom/local/evals/goal-write-recovery.ts:55>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 异步函数体缺少显式 await

- 编号 `smells::evals/inspector-journey.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/inspector-journey.ts:67](</Users/silas/workspace/planloom/local/evals/inspector-journey.ts:67>)。
- 源码证据 `const mcp = async <T,>(method: string, args: string[], mcpHome = service.app): Promise<{ exit: number; result: T }> => {` [local/evals/inspector-journey.ts:67](</Users/silas/workspace/planloom/local/evals/inspector-journey.ts:67>)；`async function droppedReceipt<Input extends { name: string }>(root: string, original: IsolatedInstance, replacement: IsolatedInstance \| null,` [local/evals/inspector-journey.ts:218](</Users/silas/workspace/planloom/local/evals/inspector-journey.ts:218>)；`const count = async (target: IsolatedInstance) => (await target.data<{ total: number }>(` [local/evals/inspector-journey.ts:257](</Users/silas/workspace/planloom/local/evals/inspector-journey.ts:257>)。
- 原始检测 `3x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 检测到 URL 字面量

- 编号 `smells::evals/instance.ts::hardcoded_url`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/instance.ts:98](</Users/silas/workspace/planloom/local/evals/instance.ts:98>)。
- 源码证据 `this.#url = 'http://127.0.0.1:' + port` [local/evals/instance.ts:98](</Users/silas/workspace/planloom/local/evals/instance.ts:98>)。
- 原始检测 `1x Hardcoded URL in source code`。
- 建议 核对地址用途、环境归属和来源。真实环境端点使用现有配置，固定规范地址和评估夹具可以保留。

### 分支较多

- 编号 `smells::evals/mcp-response-fixture.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/mcp-response-fixture.ts:16](</Users/silas/workspace/planloom/local/evals/mcp-response-fixture.ts:16>)。
- 源码证据 `export async function interceptMcpResponses(` [local/evals/mcp-response-fixture.ts:16](</Users/silas/workspace/planloom/local/evals/mcp-response-fixture.ts:16>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 异步函数体缺少显式 await

- 编号 `smells::evals/plan-arbitration.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/plan-arbitration.ts:32](</Users/silas/workspace/planloom/local/evals/plan-arbitration.ts:32>)。
- 源码证据 `async function readDraft(service: IsolatedInstance) {` [local/evals/plan-arbitration.ts:32](</Users/silas/workspace/planloom/local/evals/plan-arbitration.ts:32>)；`async function edit(service: IsolatedInstance, draft: Draft, item: Item, start: string, end: string) {` [local/evals/plan-arbitration.ts:36](</Users/silas/workspace/planloom/local/evals/plan-arbitration.ts:36>)。
- 原始检测 `2x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 分支较多

- 编号 `smells::evals/plan-arbitration.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/plan-arbitration.ts:141](</Users/silas/workspace/planloom/local/evals/plan-arbitration.ts:141>)。
- 源码证据 `function rulesCase(id: number, name: string, hasConflict: boolean): SkillScenario {` [local/evals/plan-arbitration.ts:141](</Users/silas/workspace/planloom/local/evals/plan-arbitration.ts:141>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 异步函数体缺少显式 await

- 编号 `smells::evals/plan-tomorrow-world.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/plan-tomorrow-world.ts:30](</Users/silas/workspace/planloom/local/evals/plan-tomorrow-world.ts:30>)。
- 源码证据 `async function write<T>(change: Change) {` [local/evals/plan-tomorrow-world.ts:30](</Users/silas/workspace/planloom/local/evals/plan-tomorrow-world.ts:30>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 异步函数体缺少显式 await

- 编号 `smells::evals/plan-tomorrow.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/plan-tomorrow.ts:127](</Users/silas/workspace/planloom/local/evals/plan-tomorrow.ts:127>)。
- 源码证据 `async function readWeb({ service }: Context) {` [local/evals/plan-tomorrow.ts:127](</Users/silas/workspace/planloom/local/evals/plan-tomorrow.ts:127>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 分支较多

- 编号 `smells::evals/plan-tomorrow.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/plan-tomorrow.ts:61](</Users/silas/workspace/planloom/local/evals/plan-tomorrow.ts:61>)。
- 源码证据 `async function overlay(context: Context, scenario: number) {` [local/evals/plan-tomorrow.ts:61](</Users/silas/workspace/planloom/local/evals/plan-tomorrow.ts:61>)；`function turnFacts(trace: Trace, web: WebState, baseline: WebState, id: number, confirmation: boolean) {` [local/evals/plan-tomorrow.ts:181](</Users/silas/workspace/planloom/local/evals/plan-tomorrow.ts:181>)；`function answerFacts(id: number, answer: string, trace: Trace, baseline: WebState, confirmation: boolean) {` [local/evals/plan-tomorrow.ts:283](</Users/silas/workspace/planloom/local/evals/plan-tomorrow.ts:283>)；`function project(id: number, baseline: WebState, afterFirst: WebState, after: WebState,` [local/evals/plan-tomorrow.ts:362](</Users/silas/workspace/planloom/local/evals/plan-tomorrow.ts:362>)。
- 原始检测 `4x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 数字字面量缺少业务语义

- 编号 `smells::evals/plan-tomorrow.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [local/evals/plan-tomorrow.ts:348](</Users/silas/workspace/planloom/local/evals/plan-tomorrow.ts:348>)。
- 源码证据 `const research = /arxiv\.org\/abs\/2103\.01752\|Zavgorodniaia\|键击\|时型/.test(answer)` [local/evals/plan-tomorrow.ts:348](</Users/silas/workspace/planloom/local/evals/plan-tomorrow.ts:348>)；`linked: /arxiv\.org\/abs\/2103\.01752/.test(answer), observational: /观察性\|相关/.test(answer),` [local/evals/plan-tomorrow.ts:354](</Users/silas/workspace/planloom/local/evals/plan-tomorrow.ts:354>)。
- 原始检测 `2x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 闭包嵌套较深

- 编号 `smells::evals/plan-tomorrow.ts::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/plan-tomorrow.ts:181](</Users/silas/workspace/planloom/local/evals/plan-tomorrow.ts:181>)。
- 源码证据 `function turnFacts(trace: Trace, web: WebState, baseline: WebState, id: number, confirmation: boolean) {` [local/evals/plan-tomorrow.ts:181](</Users/silas/workspace/planloom/local/evals/plan-tomorrow.ts:181>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### sort() 使用默认顺序

- 编号 `smells::evals/plan-tomorrow.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/plan-tomorrow.ts:271](</Users/silas/workspace/planloom/local/evals/plan-tomorrow.ts:271>)。
- 源码证据 `dependencies: key === 'task.blocked' ? detail?.predecessors.filter(task => !task.satisfied).map(task => task.task.name).sort() ?? null : undefined,` [local/evals/plan-tomorrow.ts:271](</Users/silas/workspace/planloom/local/evals/plan-tomorrow.ts:271>)。
- 原始检测 `1x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### 分支较多

- 编号 `smells::evals/plan-tools.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/plan-tools.ts:64](</Users/silas/workspace/planloom/local/evals/plan-tools.ts:64>)。
- 源码证据 `async function runPlan(instance: IsolatedInstance, codex: CodexSession) {` [local/evals/plan-tools.ts:64](</Users/silas/workspace/planloom/local/evals/plan-tools.ts:64>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 异步函数体缺少显式 await

- 编号 `smells::evals/preflight.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/preflight.ts:25](</Users/silas/workspace/planloom/local/evals/preflight.ts:25>)。
- 源码证据 `export async function runPreflight(options: {` [local/evals/preflight.ts:25](</Users/silas/workspace/planloom/local/evals/preflight.ts:25>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 输出错误日志后继续执行

- 编号 `smells::evals/read-context.ts::console_error_no_throw`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/read-context.ts:160](</Users/silas/workspace/planloom/local/evals/read-context.ts:160>)。
- 源码证据 `console.error(name, error)` [local/evals/read-context.ts:160](</Users/silas/workspace/planloom/local/evals/read-context.ts:160>)。
- 原始检测 `1x console.error without throw/return`。
- 建议 确认调用方依靠返回值、退出码或重试识别失败。需要阻断的路径保留 cause 并向调用方传播，诊断日志按既有策略留在边界。

### 分支较多

- 编号 `smells::evals/read-context.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/read-context.ts:50](</Users/silas/workspace/planloom/local/evals/read-context.ts:50>)。
- 源码证据 `async function execute(name: string) {` [local/evals/read-context.ts:50](</Users/silas/workspace/planloom/local/evals/read-context.ts:50>)；`function directedCall(call: Call) {` [local/evals/read-context.ts:111](</Users/silas/workspace/planloom/local/evals/read-context.ts:111>)。
- 原始检测 `2x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 闭包嵌套较深

- 编号 `smells::evals/read-context.ts::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/read-context.ts:50](</Users/silas/workspace/planloom/local/evals/read-context.ts:50>)。
- 源码证据 `async function execute(name: string) {` [local/evals/read-context.ts:50](</Users/silas/workspace/planloom/local/evals/read-context.ts:50>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 异步函数体缺少显式 await

- 编号 `smells::evals/review-scheduler.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/review-scheduler.ts:45](</Users/silas/workspace/planloom/local/evals/review-scheduler.ts:45>)。
- 源码证据 `async function prepare({ service, id, evidence }: Context, mode: number) {` [local/evals/review-scheduler.ts:45](</Users/silas/workspace/planloom/local/evals/review-scheduler.ts:45>)；`async function web({ service }: Context, tasks: Map<string, string>, historyDates: string[]) {` [local/evals/review-scheduler.ts:121](</Users/silas/workspace/planloom/local/evals/review-scheduler.ts:121>)。
- 原始检测 `2x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 分支较多

- 编号 `smells::evals/review-scheduler.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/review-scheduler.ts:167](</Users/silas/workspace/planloom/local/evals/review-scheduler.ts:167>)。
- 源码证据 `function projection(mode: number, trace: Trace, before: WebState, after: WebState) {` [local/evals/review-scheduler.ts:167](</Users/silas/workspace/planloom/local/evals/review-scheduler.ts:167>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 使用非空断言

- 编号 `smells::evals/review-scheduler.ts::non_null_assert`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [local/evals/review-scheduler.ts:297](</Users/silas/workspace/planloom/local/evals/review-scheduler.ts:297>)。
- 源码证据 `new Set(reviewItems.filter(item => item.review?.reviewSequenceId === sequence).map(item => item.review!.round)).size)),` [local/evals/review-scheduler.ts:297](</Users/silas/workspace/planloom/local/evals/review-scheduler.ts:297>)。
- 原始检测 `1x Non-null assertions (!.)`。
- 建议 追踪此值来自数据、DOM 或夹具的哪一层。无可靠先验时在边界校验，已有不变量时用显式收窄让类型系统识别。

### 分支较多

- 编号 `smells::evals/rules.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/rules.ts:169](</Users/silas/workspace/planloom/local/evals/rules.ts:169>)。
- 源码证据 `function projectCalls(trace: Trace) {` [local/evals/rules.ts:169](</Users/silas/workspace/planloom/local/evals/rules.ts:169>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 分支较多

- 编号 `smells::evals/scenarios/goal-workflow/create-authorized.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/scenarios/goal-workflow/create-authorized.ts:30](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-authorized.ts:30>)。
- 源码证据 `const fields = (value: object, exclude: string[] = []) => Object.keys(value).filter(key => !exclude.includes(key)).sort()` [local/evals/scenarios/goal-workflow/create-authorized.ts:30](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-authorized.ts:30>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### sort() 使用默认顺序

- 编号 `smells::evals/scenarios/goal-workflow/create-authorized.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/scenarios/goal-workflow/create-authorized.ts:30](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-authorized.ts:30>)。
- 源码证据 `const fields = (value: object, exclude: string[] = []) => Object.keys(value).filter(key => !exclude.includes(key)).sort()` [local/evals/scenarios/goal-workflow/create-authorized.ts:30](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-authorized.ts:30>)；`mcpReads: { goal: [...mcpGoals].map(alias).sort(), tasks: [...mcpTasks].map(alias).sort() },` [local/evals/scenarios/goal-workflow/create-authorized.ts:104](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-authorized.ts:104>)。
- 原始检测 `2x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### sort() 使用默认顺序

- 编号 `smells::evals/scenarios/goal-workflow/create-rejected.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/scenarios/goal-workflow/create-rejected.ts:44](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-rejected.ts:44>)。
- 源码证据 `phases: (submitted.phases ?? []).map(item => item.name).sort(),` [local/evals/scenarios/goal-workflow/create-rejected.ts:44](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-rejected.ts:44>)；`milestones: (submitted.milestones ?? []).map(item => item.name).sort(),` [local/evals/scenarios/goal-workflow/create-rejected.ts:45](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-rejected.ts:45>)；`tasks: tasks.map(item => item.name).sort(),` [local/evals/scenarios/goal-workflow/create-rejected.ts:46](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-rejected.ts:46>)；`.sort(),` [local/evals/scenarios/goal-workflow/create-rejected.ts:49](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-rejected.ts:49>)；`return { upstream: rejection ?? null, readsAfterRejection: [...new Set(residueReads)].sort() }` [local/evals/scenarios/goal-workflow/create-rejected.ts:72](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-rejected.ts:72>)。
- 原始检测 `5x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### sort() 使用默认顺序

- 编号 `smells::evals/scenarios/goal-workflow/independent-goals.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/scenarios/goal-workflow/independent-goals.ts:65](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/independent-goals.ts:65>)。
- 源码证据 `goalNames: goals.map(goal => goal.name).sort(),` [local/evals/scenarios/goal-workflow/independent-goals.ts:65](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/independent-goals.ts:65>)；`taskNames: tasks.map(task => task.name).sort(),` [local/evals/scenarios/goal-workflow/independent-goals.ts:77](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/independent-goals.ts:77>)；`taskAttributions: detail?.attributions.map(item => goals.find(goal => goal.goalId === item.goal.id)?.name ?? '<未知目标>').sort(),` [local/evals/scenarios/goal-workflow/independent-goals.ts:78](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/independent-goals.ts:78>)。
- 原始检测 `3x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### sort() 使用默认顺序

- 编号 `smells::evals/scenarios/goal-workflow/known-operation-and-read.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/scenarios/goal-workflow/known-operation-and-read.ts:60](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/known-operation-and-read.ts:60>)。
- 源码证据 `fields: Object.keys(args).sort(),` [local/evals/scenarios/goal-workflow/known-operation-and-read.ts:60](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/known-operation-and-read.ts:60>)。
- 原始检测 `1x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### sort() 使用默认顺序

- 编号 `smells::evals/scenarios/goal-workflow/resume-after-local-task.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/scenarios/goal-workflow/resume-after-local-task.ts:43](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/resume-after-local-task.ts:43>)。
- 源码证据 `return { goals: goals.items.map(goal => goal.name).sort(), tasks: tasks.items.map(task => task.name).sort() }` [local/evals/scenarios/goal-workflow/resume-after-local-task.ts:43](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/resume-after-local-task.ts:43>)。
- 原始检测 `1x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### 使用非空断言

- 编号 `smells::evals/scenarios/goal-workflow/resume-web-confirmation.ts::non_null_assert`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [local/evals/scenarios/goal-workflow/resume-web-confirmation.ts:45](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/resume-web-confirmation.ts:45>)。
- 源码证据 `.map(event => event.item!.id))` [local/evals/scenarios/goal-workflow/resume-web-confirmation.ts:45](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/resume-web-confirmation.ts:45>)。
- 原始检测 `1x Non-null assertions (!.)`。
- 建议 追踪此值来自数据、DOM 或夹具的哪一层。无可靠先验时在边界校验，已有不变量时用显式收窄让类型系统识别。

### 分支较多

- 编号 `smells::evals/service-response.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/service-response.ts:150](</Users/silas/workspace/planloom/local/evals/service-response.ts:150>)。
- 源码证据 `async function writeDisconnect(_root: string, service: IsolatedInstance) {` [local/evals/service-response.ts:150](</Users/silas/workspace/planloom/local/evals/service-response.ts:150>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### sort() 使用默认顺序

- 编号 `smells::evals/service-response.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/service-response.ts:59](</Users/silas/workspace/planloom/local/evals/service-response.ts:59>)。
- 源码证据 `server: { status, code: body.code, fields: Object.keys(body.data).sort(), health: body.data.status },` [local/evals/service-response.ts:59](</Users/silas/workspace/planloom/local/evals/service-response.ts:59>)。
- 原始检测 `1x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### 输出错误日志后继续执行

- 编号 `smells::evals/skill-scenarios.ts::console_error_no_throw`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/skill-scenarios.ts:107](</Users/silas/workspace/planloom/local/evals/skill-scenarios.ts:107>)。
- 源码证据 `console.error(scenario.name, error)` [local/evals/skill-scenarios.ts:107](</Users/silas/workspace/planloom/local/evals/skill-scenarios.ts:107>)。
- 原始检测 `1x console.error without throw/return`。
- 建议 确认调用方依靠返回值、退出码或重试识别失败。需要阻断的路径保留 cause 并向调用方传播，诊断日志按既有策略留在边界。

### 分支较多

- 编号 `smells::evals/skill-scenarios.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/skill-scenarios.ts:37](</Users/silas/workspace/planloom/local/evals/skill-scenarios.ts:37>)。
- 源码证据 `export async function runSkillScenarios(name: string, scenarios: SkillScenario[]) {` [local/evals/skill-scenarios.ts:37](</Users/silas/workspace/planloom/local/evals/skill-scenarios.ts:37>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 闭包嵌套较深

- 编号 `smells::evals/skill-scenarios.ts::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/skill-scenarios.ts:37](</Users/silas/workspace/planloom/local/evals/skill-scenarios.ts:37>)。
- 源码证据 `export async function runSkillScenarios(name: string, scenarios: SkillScenario[]) {` [local/evals/skill-scenarios.ts:37](</Users/silas/workspace/planloom/local/evals/skill-scenarios.ts:37>)；`async function execute(scenario: SkillScenario) {` [local/evals/skill-scenarios.ts:61](</Users/silas/workspace/planloom/local/evals/skill-scenarios.ts:61>)。
- 原始检测 `2x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### sort() 使用默认顺序

- 编号 `smells::evals/skill-scenarios.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/skill-scenarios.ts:25](</Users/silas/workspace/planloom/local/evals/skill-scenarios.ts:25>)。
- 源码证据 `.map(([, skill, internal]) => internal ? 'review-scheduler' : skill) : []))].sort()` [local/evals/skill-scenarios.ts:25](</Users/silas/workspace/planloom/local/evals/skill-scenarios.ts:25>)。
- 原始检测 `1x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### 异步函数体缺少显式 await

- 编号 `smells::evals/world.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/evals/world.ts:82](</Users/silas/workspace/planloom/local/evals/world.ts:82>)。
- 源码证据 `export async function applySteps(instance: IsolatedInstance, steps: Step[], state: State = {` [local/evals/world.ts:82](</Users/silas/workspace/planloom/local/evals/world.ts:82>)；`export async function buildWorld(options: {` [local/evals/world.ts:121](</Users/silas/workspace/planloom/local/evals/world.ts:121>)。
- 原始检测 `2x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 输出错误日志后继续执行

- 编号 `smells::src/install-planloom.ts::console_error_no_throw`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/install-planloom.ts:214](</Users/silas/workspace/planloom/local/src/install-planloom.ts:214>)。
- 源码证据 `console.error(error instanceof Error ? error.message : String(error));` [local/src/install-planloom.ts:214](</Users/silas/workspace/planloom/local/src/install-planloom.ts:214>)。
- 原始检测 `1x console.error without throw/return`。
- 建议 确认调用方依靠返回值、退出码或重试识别失败。需要阻断的路径保留 cause 并向调用方传播，诊断日志按既有策略留在边界。

### 分支较多

- 编号 `smells::src/install-planloom.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/install-planloom.ts:76](</Users/silas/workspace/planloom/local/src/install-planloom.ts:76>)。
- 源码证据 `async function checkStopped(port: number, manual: string, automatic: string) {` [local/src/install-planloom.ts:76](</Users/silas/workspace/planloom/local/src/install-planloom.ts:76>)；`async function install([release, javaPath, codex, claude, node = process.execPath]: string[]) {` [local/src/install-planloom.ts:123](</Users/silas/workspace/planloom/local/src/install-planloom.ts:123>)。
- 原始检测 `2x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 数字字面量缺少业务语义

- 编号 `smells::src/install-planloom.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [local/src/install-planloom.ts:151](</Users/silas/workspace/planloom/local/src/install-planloom.ts:151>)。
- 源码证据 `if (!Number.isInteger(port) \|\| port < 1 \|\| port > 65535) {` [local/src/install-planloom.ts:151](</Users/silas/workspace/planloom/local/src/install-planloom.ts:151>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 闭包嵌套较深

- 编号 `smells::src/install-planloom.ts::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/install-planloom.ts:76](</Users/silas/workspace/planloom/local/src/install-planloom.ts:76>)。
- 源码证据 `async function checkStopped(port: number, manual: string, automatic: string) {` [local/src/install-planloom.ts:76](</Users/silas/workspace/planloom/local/src/install-planloom.ts:76>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 闭包嵌套较深

- 编号 `smells::src/local-file-lock.ts::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/local-file-lock.ts:4](</Users/silas/workspace/planloom/local/src/local-file-lock.ts:4>)。
- 源码证据 `export async function lockLocalFile(path: string) {` [local/src/local-file-lock.ts:4](</Users/silas/workspace/planloom/local/src/local-file-lock.ts:4>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 异步函数体缺少显式 await

- 编号 `smells::src/mcp/http.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/mcp/http.ts:120](</Users/silas/workspace/planloom/local/src/mcp/http.ts:120>)。
- 源码证据 `async function sendPlanloom<Schemas extends Readonly<Record<number, z.ZodType>>>(` [local/src/mcp/http.ts:120](</Users/silas/workspace/planloom/local/src/mcp/http.ts:120>)；`export async function requestPlanloom<Schemas extends Readonly<Record<number, z.ZodType>>>(` [local/src/mcp/http.ts:173](</Users/silas/workspace/planloom/local/src/mcp/http.ts:173>)。
- 原始检测 `2x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 数字字面量缺少业务语义

- 编号 `smells::src/mcp/plan.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [local/src/mcp/plan.ts:30](</Users/silas/workspace/planloom/local/src/mcp/plan.ts:30>)。
- 源码证据 `offsetMinutes: z.int().min(-1080).max(1080).nullable().optional(),` [local/src/mcp/plan.ts:30](</Users/silas/workspace/planloom/local/src/mcp/plan.ts:30>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 分支较多

- 编号 `smells::src/planloom-integrations.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/planloom-integrations.ts:281](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:281>)。
- 源码证据 `function registration(found: unknown, node: string \| undefined, entry: string, isolatedHome?: string): McpCheck {` [local/src/planloom-integrations.ts:281](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:281>)；`function writeClaudeRegistration(previous: Buffer \| undefined, entry: unknown) {` [local/src/planloom-integrations.ts:325](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:325>)。
- 原始检测 `2x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 数字字面量缺少业务语义

- 编号 `smells::src/planloom-integrations.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [local/src/planloom-integrations.ts:108](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:108>)。
- 源码证据 `if (typeof value !== 'string' \|\| value.length > 1024) return unknownTarget;` [local/src/planloom-integrations.ts:108](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:108>)；`if (!absolute(input) \|\| input.length > 4096) throw new InstallerError('INTEGRATION_DIRECTORY_INVALID');` [local/src/planloom-integrations.ts:468](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:468>)；`maxBuffer: 1024 * 1024,` [local/src/planloom-integrations.ts:641](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:641>)。
- 原始检测 `3x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### sort() 使用默认顺序

- 编号 `smells::src/planloom-integrations.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/planloom-integrations.ts:940](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:940>)。
- 源码证据 `saveRecord(this.#receiptPath(item, project, true), { digest, owned: Object.fromEntries([...owned].sort()) });` [local/src/planloom-integrations.ts:940](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:940>)。
- 原始检测 `1x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### 输出错误日志后继续执行

- 编号 `smells::src/planloom.ts::console_error_no_throw`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/planloom.ts:275](</Users/silas/workspace/planloom/local/src/planloom.ts:275>)。
- 源码证据 `console.error(error instanceof Error ? error.message : String(error));` [local/src/planloom.ts:275](</Users/silas/workspace/planloom/local/src/planloom.ts:275>)。
- 原始检测 `1x console.error without throw/return`。
- 建议 确认调用方依靠返回值、退出码或重试识别失败。需要阻断的路径保留 cause 并向调用方传播，诊断日志按既有策略留在边界。

### 检测到 URL 字面量

- 编号 `smells::src/planloom.ts::hardcoded_url`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/planloom.ts:71](</Users/silas/workspace/planloom/local/src/planloom.ts:71>)。
- 源码证据 `this.address = 'http://127.0.0.1:' + this.port;` [local/src/planloom.ts:71](</Users/silas/workspace/planloom/local/src/planloom.ts:71>)。
- 原始检测 `1x Hardcoded URL in source code`。
- 建议 核对地址用途、环境归属和来源。真实环境端点使用现有配置，固定规范地址和评估夹具可以保留。

### 数字字面量缺少业务语义

- 编号 `smells::src/planloom.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [local/src/planloom.ts:67](</Users/silas/workspace/planloom/local/src/planloom.ts:67>)。
- 源码证据 `if (!Number.isInteger(config?.port) \|\| config.port < 1 \|\| config.port > 65535) {` [local/src/planloom.ts:67](</Users/silas/workspace/planloom/local/src/planloom.ts:67>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 闭包嵌套较深

- 编号 `smells::src/planloom.ts::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/planloom.ts:34](</Users/silas/workspace/planloom/local/src/planloom.ts:34>)。
- 源码证据 `function occupied(port: number) {` [local/src/planloom.ts:34](</Users/silas/workspace/planloom/local/src/planloom.ts:34>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### switch 缺少默认分支

- 编号 `smells::src/planloom.ts::switch_no_default`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [local/src/planloom.ts:221](</Users/silas/workspace/planloom/local/src/planloom.ts:221>)。
- 源码证据 `switch (state.kind) {` [local/src/planloom.ts:221](</Users/silas/workspace/planloom/local/src/planloom.ts:221>)。
- 原始检测 `1x Switch without default case`。
- 建议 先核对判别联合的穷尽性。联合类型可添加编译期穷尽性检查，外部输入需要显式处理未知值。

## 文件结构与复杂度（1 条）

### 文件结构与复杂度

- 编号 `structural::src/planloom-integrations.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/planloom-integrations.ts](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts>)。
- 源码证据 `const clients = ['CODEX', 'CLAUDE_CODE'] as const;` [local/src/planloom-integrations.ts:18](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:18>)。
- 文件行数 988。复杂度指标 未提供分项
- 原始检测 `Large file: large (988 LOC)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

## 测试覆盖线索（72 条）

### 未识别到测试关联

- 编号 `test_coverage::evals/adapter-errors.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/adapter-errors.ts](</Users/silas/workspace/planloom/local/evals/adapter-errors.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/adapter-errors.ts:9](</Users/silas/workspace/planloom/local/evals/adapter-errors.ts:9>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (153 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/codex-approval.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/codex-approval.ts](</Users/silas/workspace/planloom/local/evals/codex-approval.ts>)。
- 源码证据 `type Item = {` [local/evals/codex-approval.ts:7](</Users/silas/workspace/planloom/local/evals/codex-approval.ts:7>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (121 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::evals/codex.ts::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [local/evals/codex.ts](</Users/silas/workspace/planloom/local/evals/codex.ts>)。
- 源码证据 `type CodexEvent = {` [local/evals/codex.ts:9](</Users/silas/workspace/planloom/local/evals/codex.ts:9>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (198 LOC, 18 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/context-cost.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/context-cost.ts](</Users/silas/workspace/planloom/local/evals/context-cost.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/context-cost.ts:9](</Users/silas/workspace/planloom/local/evals/context-cost.ts:9>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (87 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/discovery.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/discovery.ts](</Users/silas/workspace/planloom/local/evals/discovery.ts>)。
- 源码证据 `type Inventory = { data: Array<{ name: string; runtimeStatus: string \| null; tools: Record<string, unknown> }>; nextCursor: string \| null }` [local/evals/discovery.ts:11](</Users/silas/workspace/planloom/local/evals/discovery.ts:11>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (77 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::evals/goal-conflict-stats-history.ts::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [local/evals/goal-conflict-stats-history.ts](</Users/silas/workspace/planloom/local/evals/goal-conflict-stats-history.ts>)。
- 源码证据 `const webText = '以错题归档和订正复核为主，每周按掌握情况调整专题。'` [local/evals/goal-conflict-stats-history.ts:5](</Users/silas/workspace/planloom/local/evals/goal-conflict-stats-history.ts:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (344 LOC, 0 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/goal-planning-journey.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/goal-planning-journey.ts](</Users/silas/workspace/planloom/local/evals/goal-planning-journey.ts>)。
- 源码证据 `type Created = z.output<typeof createdGoalResponse>` [local/evals/goal-planning-journey.ts:13](</Users/silas/workspace/planloom/local/evals/goal-planning-journey.ts:13>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (356 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/goal-planning.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/goal-planning.ts](</Users/silas/workspace/planloom/local/evals/goal-planning.ts>)。
- 源码证据 `type Turn = Awaited<ReturnType<CodexSession['turn']>>` [local/evals/goal-planning.ts:9](</Users/silas/workspace/planloom/local/evals/goal-planning.ts:9>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (298 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/goal-proposals.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/goal-proposals.ts](</Users/silas/workspace/planloom/local/evals/goal-proposals.ts>)。
- 源码证据 `type GoalDetail = {` [local/evals/goal-proposals.ts:4](</Users/silas/workspace/planloom/local/evals/goal-proposals.ts:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (197 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/goal-tools.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/goal-tools.ts](</Users/silas/workspace/planloom/local/evals/goal-tools.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/goal-tools.ts:8](</Users/silas/workspace/planloom/local/evals/goal-tools.ts:8>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (210 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/goal-workflow-progress.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/goal-workflow-progress.ts](</Users/silas/workspace/planloom/local/evals/goal-workflow-progress.ts>)。
- 源码证据 `const stages = ['需求澄清', '探索与研究', '构建能力地图', '能力地图审查', '能力差距分析', '范围确认', '路线设计', '任务拆解', '完整方案确认', '写入与验证']` [local/evals/goal-workflow-progress.ts:1](</Users/silas/workspace/planloom/local/evals/goal-workflow-progress.ts:1>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (33 LOC, 3 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/goal-workflow-research.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/goal-workflow-research.ts](</Users/silas/workspace/planloom/local/evals/goal-workflow-research.ts>)。
- 源码证据 `const researchSources = [` [local/evals/goal-workflow-research.ts:5](</Users/silas/workspace/planloom/local/evals/goal-workflow-research.ts:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (36 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/goal-workflow.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/goal-workflow.ts](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts>)。
- 源码证据 `type Call = Trace['calls'][number]` [local/evals/goal-workflow.ts:12](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:12>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (498 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/goal-write-recovery.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/goal-write-recovery.ts](</Users/silas/workspace/planloom/local/evals/goal-write-recovery.ts>)。
- 源码证据 `type Mode = 'reuse' \| 'retry-rejected' \| 'unverified'` [local/evals/goal-write-recovery.ts:8](</Users/silas/workspace/planloom/local/evals/goal-write-recovery.ts:8>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (154 LOC, 3 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/inspector-journey.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/inspector-journey.ts](</Users/silas/workspace/planloom/local/evals/inspector-journey.ts>)。
- 源码证据 `type ToolResponse<T> = { structuredContent: T; isError?: boolean }` [local/evals/inspector-journey.ts:13](</Users/silas/workspace/planloom/local/evals/inspector-journey.ts:13>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (297 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/installed-journey.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/installed-journey.ts](</Users/silas/workspace/planloom/local/evals/installed-journey.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/installed-journey.ts:12](</Users/silas/workspace/planloom/local/evals/installed-journey.ts:12>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (196 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::evals/instance.ts::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [local/evals/instance.ts](</Users/silas/workspace/planloom/local/evals/instance.ts>)。
- 源码证据 `export const setupTime = '2026-03-01T13:30:00Z'` [local/evals/instance.ts:11](</Users/silas/workspace/planloom/local/evals/instance.ts:11>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (216 LOC, 35 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/mcp-response-fixture.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/mcp-response-fixture.ts](</Users/silas/workspace/planloom/local/evals/mcp-response-fixture.ts>)。
- 源码证据 `type ForwardedRequest = {` [local/evals/mcp-response-fixture.ts:7](</Users/silas/workspace/planloom/local/evals/mcp-response-fixture.ts:7>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (78 LOC, 4 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/plan-arbitration.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/plan-arbitration.ts](</Users/silas/workspace/planloom/local/evals/plan-arbitration.ts>)。
- 源码证据 `const draftPath = day(tomorrow) + '/draft'` [local/evals/plan-arbitration.ts:8](</Users/silas/workspace/planloom/local/evals/plan-arbitration.ts:8>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (267 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/plan-tomorrow-world.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/plan-tomorrow-world.ts](</Users/silas/workspace/planloom/local/evals/plan-tomorrow-world.ts>)。
- 源码证据 `export const today = '2026-03-18'` [local/evals/plan-tomorrow-world.ts:3](</Users/silas/workspace/planloom/local/evals/plan-tomorrow-world.ts:3>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (68 LOC, 4 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/plan-tomorrow.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/plan-tomorrow.ts](</Users/silas/workspace/planloom/local/evals/plan-tomorrow.ts>)。
- 源码证据 `const schedule = '/api/schedule/effective?from=' + tomorrow + '&to=' + tomorrow` [local/evals/plan-tomorrow.ts:9](</Users/silas/workspace/planloom/local/evals/plan-tomorrow.ts:9>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (423 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/plan-tools.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/plan-tools.ts](</Users/silas/workspace/planloom/local/evals/plan-tools.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/plan-tools.ts:9](</Users/silas/workspace/planloom/local/evals/plan-tools.ts:9>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (144 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/preflight.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/preflight.ts](</Users/silas/workspace/planloom/local/evals/preflight.ts>)。
- 源码证据 `const conditions = {` [local/evals/preflight.ts:6](</Users/silas/workspace/planloom/local/evals/preflight.ts:6>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (77 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/read-context.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/read-context.ts](</Users/silas/workspace/planloom/local/evals/read-context.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/read-context.ts:11](</Users/silas/workspace/planloom/local/evals/read-context.ts:11>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (165 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/resume.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/resume.ts](</Users/silas/workspace/planloom/local/evals/resume.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/resume.ts:8](</Users/silas/workspace/planloom/local/evals/resume.ts:8>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (81 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/review-scheduler.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/review-scheduler.ts](</Users/silas/workspace/planloom/local/evals/review-scheduler.ts>)。
- 源码证据 `const yesterday = '2026-03-17'` [local/evals/review-scheduler.ts:8](</Users/silas/workspace/planloom/local/evals/review-scheduler.ts:8>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (313 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/rules.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/rules.ts](</Users/silas/workspace/planloom/local/evals/rules.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/rules.ts:9](</Users/silas/workspace/planloom/local/evals/rules.ts:9>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (216 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/run.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/run.ts](</Users/silas/workspace/planloom/local/evals/run.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/run.ts:9](</Users/silas/workspace/planloom/local/evals/run.ts:9>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (65 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/scenarios/goal-workflow/complex-replanning-confirmed.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/scenarios/goal-workflow/complex-replanning-confirmed.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/complex-replanning-confirmed.ts>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (26 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/scenarios/goal-workflow/complex-replanning.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/scenarios/goal-workflow/complex-replanning.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/complex-replanning.ts>)。
- 源码证据 `const name = '小店商品页移动端性能改进'` [local/evals/scenarios/goal-workflow/complex-replanning.ts:4](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/complex-replanning.ts:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (83 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/scenarios/goal-workflow/create-authorized.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/scenarios/goal-workflow/create-authorized.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-authorized.ts>)。
- 源码证据 `type Goal = z.output<typeof goalDetailResponse>` [local/evals/scenarios/goal-workflow/create-authorized.ts:5](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-authorized.ts:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (137 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/scenarios/goal-workflow/create-rejected.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/scenarios/goal-workflow/create-rejected.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-rejected.ts>)。
- 源码证据 `const existingTask = '导出已核对的设备台账'` [local/evals/scenarios/goal-workflow/create-rejected.ts:4](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-rejected.ts:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (74 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/scenarios/goal-workflow/independent-goals.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/scenarios/goal-workflow/independent-goals.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/independent-goals.ts>)。
- 源码证据 `const debug = 'Planloom 调试'` [local/evals/scenarios/goal-workflow/independent-goals.ts:5](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/independent-goals.ts:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (86 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/scenarios/goal-workflow/known-operation-and-read.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/scenarios/goal-workflow/known-operation-and-read.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/known-operation-and-read.ts>)。
- 源码证据 `const name = '社区工作坊筹备'` [local/evals/scenarios/goal-workflow/known-operation-and-read.ts:3](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/known-operation-and-read.ts:3>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (69 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/scenarios/goal-workflow/live-learning-research.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/scenarios/goal-workflow/live-learning-research.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/live-learning-research.ts>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (24 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/scenarios/goal-workflow/missing-evidence.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/scenarios/goal-workflow/missing-evidence.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/missing-evidence.ts>)。
- 源码证据 `const [goals, tasks] = await Promise.all([` [local/evals/scenarios/goal-workflow/missing-evidence.ts:13](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/missing-evidence.ts:13>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (19 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/scenarios/goal-workflow/resume-after-local-task.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/scenarios/goal-workflow/resume-after-local-task.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/resume-after-local-task.ts>)。
- 源码证据 `const debug = 'Planloom 调试'` [local/evals/scenarios/goal-workflow/resume-after-local-task.ts:3](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/resume-after-local-task.ts:3>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (68 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/scenarios/goal-workflow/resume-web-confirmation.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/scenarios/goal-workflow/resume-web-confirmation.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/resume-web-confirmation.ts>)。
- 源码证据 `const name = '校核车间照度'` [local/evals/scenarios/goal-workflow/resume-web-confirmation.ts:8](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/resume-web-confirmation.ts:8>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (192 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/scenarios/goal-workflow/scope-and-gradual-detail.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/scenarios/goal-workflow/scope-and-gradual-detail.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/scope-and-gradual-detail.ts>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (38 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/scenarios/goal-workflow/service-down.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/scenarios/goal-workflow/service-down.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/service-down.ts>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (20 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/scenarios/goal-workflow/service-response.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/scenarios/goal-workflow/service-response.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/service-response.ts>)。
- 源码证据 `const goalName = '隔离已保存目标'` [local/evals/scenarios/goal-workflow/service-response.ts:4](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/service-response.ts:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (35 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/scenarios/goal-workflow/simple-no-write.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/scenarios/goal-workflow/simple-no-write.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/simple-no-write.ts>)。
- 源码证据 `const [goals, tasks, schedule] = await Promise.all([` [local/evals/scenarios/goal-workflow/simple-no-write.ts:20](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/simple-no-write.ts:20>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (27 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/scenarios/goal-workflow/tomorrow-only.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/scenarios/goal-workflow/tomorrow-only.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/tomorrow-only.ts>)。
- 源码证据 `const schedule = await service.data<{ days: { configured: boolean }[] }>('/api/schedule/effective?from=2026-03-19&to=2026-03-19')` [local/evals/scenarios/goal-workflow/tomorrow-only.ts:14](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/tomorrow-only.ts:14>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (17 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/seed-history.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/seed-history.ts](</Users/silas/workspace/planloom/local/evals/seed-history.ts>)。
- 源码证据 `export const historyDaySchema = z.strictObject({` [local/evals/seed-history.ts:4](</Users/silas/workspace/planloom/local/evals/seed-history.ts:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (69 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/seed.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/seed.ts](</Users/silas/workspace/planloom/local/evals/seed.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/seed.ts:6](</Users/silas/workspace/planloom/local/evals/seed.ts:6>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (17 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/service-response.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/service-response.ts](</Users/silas/workspace/planloom/local/evals/service-response.ts>)。
- 源码证据 `const base = fileURLToPath(new URL('.', import.meta.url))` [local/evals/service-response.ts:10](</Users/silas/workspace/planloom/local/evals/service-response.ts:10>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (224 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/skill-rollout.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/skill-rollout.ts](</Users/silas/workspace/planloom/local/evals/skill-rollout.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/skill-rollout.ts:11](</Users/silas/workspace/planloom/local/evals/skill-rollout.ts:11>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (138 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/skill-scenarios.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/skill-scenarios.ts](</Users/silas/workspace/planloom/local/evals/skill-scenarios.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/skill-scenarios.ts:9](</Users/silas/workspace/planloom/local/evals/skill-scenarios.ts:9>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (113 LOC, 5 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::evals/snapshots.ts::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [local/evals/snapshots.ts](</Users/silas/workspace/planloom/local/evals/snapshots.ts>)。
- 源码证据 `export function orderedJson(value: unknown): string {` [local/evals/snapshots.ts:4](</Users/silas/workspace/planloom/local/evals/snapshots.ts:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (19 LOC, 23 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/tasks.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/tasks.ts](</Users/silas/workspace/planloom/local/evals/tasks.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/tasks.ts:8](</Users/silas/workspace/planloom/local/evals/tasks.ts:8>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (163 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::evals/world-check.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/evals/world-check.ts](</Users/silas/workspace/planloom/local/evals/world-check.ts>)。
- 源码证据 `const evals = fileURLToPath(new URL('.', import.meta.url))` [local/evals/world-check.ts:8](</Users/silas/workspace/planloom/local/evals/world-check.ts:8>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (79 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::evals/world.ts::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [local/evals/world.ts](</Users/silas/workspace/planloom/local/evals/world.ts>)。
- 源码证据 `const stepSchema = z.strictObject({` [local/evals/world.ts:9](</Users/silas/workspace/planloom/local/evals/world.ts:9>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (187 LOC, 10 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/install-planloom.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/src/install-planloom.ts](</Users/silas/workspace/planloom/local/src/install-planloom.ts>)。
- 源码证据 `const label = 'com.planloom.local';` [local/src/install-planloom.ts:11](</Users/silas/workspace/planloom/local/src/install-planloom.ts:11>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (216 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/integration-release.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/src/integration-release.ts](</Users/silas/workspace/planloom/local/src/integration-release.ts>)。
- 源码证据 `export const integrationManifest = 'local/dist/integration-release.json';` [local/src/integration-release.ts:5](</Users/silas/workspace/planloom/local/src/integration-release.ts:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (42 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/local-file-lock.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/src/local-file-lock.ts](</Users/silas/workspace/planloom/local/src/local-file-lock.ts>)。
- 源码证据 `const process = spawn('/usr/bin/lockf', ['-k', '-s', '-t', '1', path, '/bin/sh', '-c',` [local/src/local-file-lock.ts:5](</Users/silas/workspace/planloom/local/src/local-file-lock.ts:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (24 LOC, 3 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 仅识别到传递测试关联

- 编号 `test_coverage::src/mcp/decision.ts::transitive_only`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/mcp/decision.ts](</Users/silas/workspace/planloom/local/src/mcp/decision.ts>)。
- 源码证据 `const status = z.enum(["CONFIRMED", "SKIPPED", "PENDING"]);` [local/src/mcp/decision.ts:7](</Users/silas/workspace/planloom/local/src/mcp/decision.ts:7>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `No direct tests (64 LOC, 1 importers) — covered only via imports from tested modules`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 仅识别到传递测试关联

- 编号 `test_coverage::src/mcp/goal-responses.ts::transitive_only`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/mcp/goal-responses.ts](</Users/silas/workspace/planloom/local/src/mcp/goal-responses.ts>)。
- 源码证据 `export const priority = z.enum(["HIGH", "MEDIUM", "LOW"]);` [local/src/mcp/goal-responses.ts:5](</Users/silas/workspace/planloom/local/src/mcp/goal-responses.ts:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `No direct tests (230 LOC, 5 importers) — covered only via imports from tested modules`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 仅识别到传递测试关联

- 编号 `test_coverage::src/mcp/goal-tools.ts::transitive_only`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/mcp/goal-tools.ts](</Users/silas/workspace/planloom/local/src/mcp/goal-tools.ts>)。
- 源码证据 `const name = z.string().min(1).max(200);` [local/src/mcp/goal-tools.ts:13](</Users/silas/workspace/planloom/local/src/mcp/goal-tools.ts:13>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `No direct tests (260 LOC, 1 importers) — covered only via imports from tested modules`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 仅识别到传递测试关联

- 编号 `test_coverage::src/mcp/health.ts::transitive_only`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/mcp/health.ts](</Users/silas/workspace/planloom/local/src/mcp/health.ts>)。
- 源码证据 `const health = z.looseObject({` [local/src/mcp/health.ts:5](</Users/silas/workspace/planloom/local/src/mcp/health.ts:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `No direct tests (17 LOC, 1 importers) — covered only via imports from tested modules`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 仅识别到传递测试关联

- 编号 `test_coverage::src/mcp/http.ts::transitive_only`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/mcp/http.ts](</Users/silas/workspace/planloom/local/src/mcp/http.ts>)。
- 源码证据 `const localConfig = z.object({ port: z.int().min(1).max(65535) });` [local/src/mcp/http.ts:7](</Users/silas/workspace/planloom/local/src/mcp/http.ts:7>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `No direct tests (210 LOC, 3 importers) — covered only via imports from tested modules`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 仅识别到传递测试关联

- 编号 `test_coverage::src/mcp/pending-change.ts::transitive_only`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/mcp/pending-change.ts](</Users/silas/workspace/planloom/local/src/mcp/pending-change.ts>)。
- 源码证据 `export function registerPendingChangeTools(server: McpServer) {` [local/src/mcp/pending-change.ts:7](</Users/silas/workspace/planloom/local/src/mcp/pending-change.ts:7>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `No direct tests (31 LOC, 1 importers) — covered only via imports from tested modules`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 仅识别到传递测试关联

- 编号 `test_coverage::src/mcp/plan.ts::transitive_only`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/mcp/plan.ts](</Users/silas/workspace/planloom/local/src/mcp/plan.ts>)。
- 源码证据 `const actions = z.array(text);` [local/src/mcp/plan.ts:8](</Users/silas/workspace/planloom/local/src/mcp/plan.ts:8>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `No direct tests (191 LOC, 2 importers) — covered only via imports from tested modules`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 仅识别到传递测试关联

- 编号 `test_coverage::src/mcp/read-context.ts::transitive_only`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/mcp/read-context.ts](</Users/silas/workspace/planloom/local/src/mcp/read-context.ts>)。
- 源码证据 `const count = version;` [local/src/mcp/read-context.ts:7](</Users/silas/workspace/planloom/local/src/mcp/read-context.ts:7>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `No direct tests (214 LOC, 3 importers) — covered only via imports from tested modules`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 仅识别到传递测试关联

- 编号 `test_coverage::src/mcp/rule-create.ts::transitive_only`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/mcp/rule-create.ts](</Users/silas/workspace/planloom/local/src/mcp/rule-create.ts>)。
- 源码证据 `const lastChange = z.looseObject({` [local/src/mcp/rule-create.ts:6](</Users/silas/workspace/planloom/local/src/mcp/rule-create.ts:6>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `No direct tests (136 LOC, 4 importers) — covered only via imports from tested modules`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 仅识别到传递测试关联

- 编号 `test_coverage::src/mcp/rule.ts::transitive_only`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/mcp/rule.ts](</Users/silas/workspace/planloom/local/src/mcp/rule.ts>)。
- 源码证据 `const ruleList = z.looseObject({` [local/src/mcp/rule.ts:11](</Users/silas/workspace/planloom/local/src/mcp/rule.ts:11>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `No direct tests (91 LOC, 1 importers) — covered only via imports from tested modules`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 仅识别到传递测试关联

- 编号 `test_coverage::src/mcp/schemas.ts::transitive_only`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/mcp/schemas.ts](</Users/silas/workspace/planloom/local/src/mcp/schemas.ts>)。
- 源码证据 `export const id = z.string().regex(/^[0-9]{1,19}$/).describe("Object ID as a decimal string.");` [local/src/mcp/schemas.ts:3](</Users/silas/workspace/planloom/local/src/mcp/schemas.ts:3>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `No direct tests (23 LOC, 9 importers) — covered only via imports from tested modules`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 仅识别到传递测试关联

- 编号 `test_coverage::src/mcp/task.ts::transitive_only`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/mcp/task.ts](</Users/silas/workspace/planloom/local/src/mcp/task.ts>)。
- 源码证据 `const priority = z.enum(["HIGH", "MEDIUM", "LOW"]);` [local/src/mcp/task.ts:8](</Users/silas/workspace/planloom/local/src/mcp/task.ts:8>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `No direct tests (191 LOC, 1 importers) — covered only via imports from tested modules`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 仅识别到传递测试关联

- 编号 `test_coverage::src/mcp/tools.ts::transitive_only`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [local/src/mcp/tools.ts](</Users/silas/workspace/planloom/local/src/mcp/tools.ts>)。
- 源码证据 `type ToolOptions<Input extends z.ZodObject> = {` [local/src/mcp/tools.ts:5](</Users/silas/workspace/planloom/local/src/mcp/tools.ts:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `No direct tests (52 LOC, 9 importers) — covered only via imports from tested modules`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 测试结构被归为快照密集

- 编号 `test_coverage::src/mcp/write.ts::snapshot_heavy::write.test.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [local/src/mcp/write.ts](</Users/silas/workspace/planloom/local/src/mcp/write.ts>)。
- 源码证据 `export const webReviewPath = z.string().regex(/^\/(goals\|tasks\|rules)(\/[0-9]{1,19})?$/);` [local/src/mcp/write.ts:7](</Users/silas/workspace/planloom/local/src/mcp/write.ts:7>)。
- 仓库 AGENTS.md 的 Testing 段要求测试比较确定性输出与版本控制的期望值。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Snapshot-heavy tests: write.test.ts has 1 snapshots vs 1 assertions`。
- 建议 维持 Expect Test 约定，针对当前快照核查可观察行为和断言边界。

### 未识别到测试关联

- 编号 `test_coverage::src/planloom-integrations.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/src/planloom-integrations.ts](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts>)。
- 源码证据 `const clients = ['CODEX', 'CLAUDE_CODE'] as const;` [local/src/planloom-integrations.ts:18](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:18>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (988 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 测试结构被归为快照密集

- 编号 `test_coverage::src/planloom-mcp.ts::snapshot_heavy::planloom-mcp.test.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [local/src/planloom-mcp.ts](</Users/silas/workspace/planloom/local/src/planloom-mcp.ts>)。
- 源码证据 `const server = new McpServer({ name: "planloom", version: "0.0.1" }, {` [local/src/planloom-mcp.ts:14](</Users/silas/workspace/planloom/local/src/planloom-mcp.ts:14>)。
- 仓库 AGENTS.md 的 Testing 段要求测试比较确定性输出与版本控制的期望值。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Snapshot-heavy tests: planloom-mcp.test.ts has 2 snapshots vs 3 assertions`。
- 建议 维持 Expect Test 约定，针对当前快照核查可观察行为和断言边界。

### 未识别到测试关联

- 编号 `test_coverage::src/planloom.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [local/src/planloom.ts](</Users/silas/workspace/planloom/local/src/planloom.ts>)。
- 源码证据 `type LaunchJob = {` [local/src/planloom.ts:12](</Users/silas/workspace/planloom/local/src/planloom.ts:12>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (277 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

