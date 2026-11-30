# web 自动检测逐项明细

含 464 条有独立 ID 的自动信号。源码可核对时附一基行号，其他信号沿用检测器的文件或符号定位。原始英文说明用于与扫描状态对账。

“已核对”表示源码支持检测结果。“误报”表示找到反证。“工具覆盖失真”表示无法用该检测器判断实际代码状态。“符合结构约定”与“符合命名约定”表示项目有对应组织理由。“待核查”表示报告保留线索及下一步验证方法。“已核对评估健壮性”指静态确认评估工具的异常处理或证据质量受影响。“符合评估失败策略”指损坏项目夹具触发预期的快速失败。“已有 CLI 异常边界”指入口已捕获异常，仍可改善本地诊断。

## 重复文本窗口（5 条）

### 跨 2 个文件的重复文本窗口

- 编号 `boilerplate_duplication::src/components/common/DesignFeedback.tsx::aa37d1f799be0d35`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/components/common/DesignFeedback.tsx](</Users/silas/workspace/planloom/web/src/components/common/DesignFeedback.tsx>)。
- 关联位置 [web/src/components/common/DesignFeedback.tsx:74](</Users/silas/workspace/planloom/web/src/components/common/DesignFeedback.tsx:74>)、[web/src/features/goal/pages/GoalDetailPage.tsx:275](</Users/silas/workspace/planloom/web/src/features/goal/pages/GoalDetailPage.tsx:275>)。
- 窗口 8 行。工具样例 `export function DesignLoading() {` / `const [showSkeleton, setShowSkeleton] = useState(false);` / `useEffect(() => {` / `const timer = window.setTimeout(() => setShowSkeleton(true), 300);`
- 原始检测 `Boilerplate block repeated across 2 files (window 8 lines): src/components/common/DesignFeedback.tsx:74, src/features/goal/pages/GoalDetailPage.tsx:275`。
- 建议 核对列出位置的行为、变更生命周期和所属业务模块。共同变化的规则可在所属模块共用，接口声明、独立夹具和样式骨架可保持各自归属。

### 跨 2 个文件的重复文本窗口

- 编号 `boilerplate_duplication::src/features/audit/components/EntityHistory.tsx::77c9cc3c4440c743`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/audit/components/EntityHistory.tsx](</Users/silas/workspace/planloom/web/src/features/audit/components/EntityHistory.tsx>)。
- 关联位置 [web/src/features/audit/components/EntityHistory.tsx:61](</Users/silas/workspace/planloom/web/src/features/audit/components/EntityHistory.tsx:61>)、[web/src/features/rule/components/RuleHistoryDialog.tsx:30](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleHistoryDialog.tsx:30>)。
- 窗口 7 行。工具样例 `{items.map(entry => <HistoryLine key={entry.operationId} entry={entry} expanded rule={rule} />)}` / `</ol>` / `{history.error && <Feedback error={history.error} retry={() => {` / `if (history.isFetchNextPageError) loadMore();`
- 原始检测 `Boilerplate block repeated across 2 files (window 7 lines): src/features/audit/components/EntityHistory.tsx:61, src/features/rule/components/RuleHistoryDialog.tsx:30`。
- 建议 核对列出位置的行为、变更生命周期和所属业务模块。共同变化的规则可在所属模块共用，接口声明、独立夹具和样式骨架可保持各自归属。

### 跨 2 个文件的重复文本窗口

- 编号 `boilerplate_duplication::src/features/goal/components/GoalCompletionAction.tsx::f0204de16ab3e1a4`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/components/GoalCompletionAction.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalCompletionAction.tsx>)。
- 关联位置 [web/src/features/goal/components/GoalCompletionAction.tsx:4](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalCompletionAction.tsx:4>)、[web/src/features/goal/components/GoalLifecycleActions.tsx:7](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalLifecycleActions.tsx:7>)。
- 窗口 8 行。工具样例 `import { Feedback } from '../../../components/common/Feedback';` / `import { Button } from '../../../components/ui/button';` / `import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';` / `import { Skeleton } from '../../../components/ui/skeleton';`
- 原始检测 `Boilerplate block repeated across 2 files (window 8 lines): src/features/goal/components/GoalCompletionAction.tsx:4, src/features/goal/components/GoalLifecycleActions.tsx:7`。
- 建议 核对列出位置的行为、变更生命周期和所属业务模块。共同变化的规则可在所属模块共用，接口声明、独立夹具和样式骨架可保持各自归属。

### 跨 2 个文件的重复文本窗口

- 编号 `boilerplate_duplication::src/features/pendingchange/components/PendingChangeCard.tsx::5f1d39c8f64dffb4`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/pendingchange/components/PendingChangeCard.tsx](</Users/silas/workspace/planloom/web/src/features/pendingchange/components/PendingChangeCard.tsx>)。
- 关联位置 [web/src/features/pendingchange/components/PendingChangeCard.tsx:82](</Users/silas/workspace/planloom/web/src/features/pendingchange/components/PendingChangeCard.tsx:82>)、[web/src/features/rule/components/RuleProposalCard.tsx:113](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleProposalCard.tsx:113>)。
- 窗口 13 行。工具样例 `key.clear();` / `} catch (failure) {` / `setError(failure);` / `if (failure instanceof ProblemError && failure.problem.status === 409) api.refresh();`
- 原始检测 `Boilerplate block repeated across 2 files (window 13 lines): src/features/pendingchange/components/PendingChangeCard.tsx:82, src/features/rule/components/RuleProposalCard.tsx:113`。
- 建议 核对列出位置的行为、变更生命周期和所属业务模块。共同变化的规则可在所属模块共用，接口声明、独立夹具和样式骨架可保持各自归属。

### 跨 2 个文件的重复文本窗口

- 编号 `boilerplate_duplication::src/features/stats/components/StatsMainChart.tsx::4307c896358a1ffa`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/stats/components/StatsMainChart.tsx](</Users/silas/workspace/planloom/web/src/features/stats/components/StatsMainChart.tsx>)。
- 关联位置 [web/src/features/stats/components/StatsMainChart.tsx:77](</Users/silas/workspace/planloom/web/src/features/stats/components/StatsMainChart.tsx:77>)、[web/src/features/stats/components/StatsTrend.tsx:60](</Users/silas/workspace/planloom/web/src/features/stats/components/StatsTrend.tsx:60>)。
- 窗口 5 行。工具样例 `tick={{ fill: 'var(--color-muted-foreground)', fontSize: 12 }} height={24} />` / `<YAxis width={56} ticks={ticks} domain={[0, top * 1.04]} axisLine={false} tickLine={false}` / `` tickFormatter={value => value ? `${value / 3600} 小时` : '0'} `` / `tick={{ fill: 'var(--color-muted-foreground)', fontSize: 12 }} />`
- 原始检测 `Boilerplate block repeated across 2 files (window 5 lines): src/features/stats/components/StatsMainChart.tsx:77, src/features/stats/components/StatsTrend.tsx:60`。
- 建议 核对列出位置的行为、变更生命周期和所属业务模块。共同变化的规则可在所属模块共用，接口声明、独立夹具和样式骨架可保持各自归属。

## 依赖环（3 条）

### 2 个文件处于同一循环依赖组

- 编号 `cycles::src/features/dayplan/components/DayDialog.tsx::src/features/dayplan/components/DayDialog.tsx::src/features/dayplan/hooks/useDayCommandRecovery.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/dayplan/components/DayDialog.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayDialog.tsx>)。
- 关联位置 [web/src/features/dayplan/components/DayDialog.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayDialog.tsx>)、[web/src/features/dayplan/hooks/useDayCommandRecovery.ts](</Users/silas/workspace/planloom/web/src/features/dayplan/hooks/useDayCommandRecovery.ts>)。
- 源码证据 `import type { DayFields, DayForm } from '../components/DayDialog';` [web/src/features/dayplan/hooks/useDayCommandRecovery.ts:6](</Users/silas/workspace/planloom/web/src/features/dayplan/hooks/useDayCommandRecovery.ts:6>)。
- 原始检测 `Import cycle (2 files): src/features/dayplan/components/DayDialog.tsx -> src/features/dayplan/hooks/useDayCommandRecovery.ts`。
- 建议 标注各边为编译期类型依赖或运行期导入。对运行期环先下移共享值或改变依赖方向，保留公开入口。类型边按模块所有权决定是否整理。

### 12 个文件处于同一循环依赖组

- 编号 `cycles::src/features/dayplan/types/dayplan.ts::src/features/dayplan/types/dayplan.ts::src/features/execution/types/execution.ts::src/features/goal/api/route-deletion.ts::src/features/goal/types/goal.ts::+8`。核对状态 **待核查**。扫描状态 `open`，T4，工具置信度 `high`。
- 涉及 [web/src/features/dayplan/types/dayplan.ts](</Users/silas/workspace/planloom/web/src/features/dayplan/types/dayplan.ts>)。
- 关联位置 [web/src/features/dayplan/types/dayplan.ts](</Users/silas/workspace/planloom/web/src/features/dayplan/types/dayplan.ts>)、[web/src/features/execution/types/execution.ts](</Users/silas/workspace/planloom/web/src/features/execution/types/execution.ts>)、[web/src/features/goal/api/route-deletion.ts](</Users/silas/workspace/planloom/web/src/features/goal/api/route-deletion.ts>)、[web/src/features/goal/types/goal.ts](</Users/silas/workspace/planloom/web/src/features/goal/types/goal.ts>)、[web/src/features/goal/types/lifecycle.ts](</Users/silas/workspace/planloom/web/src/features/goal/types/lifecycle.ts>)、[web/src/features/goal/types/pending-changes.ts](</Users/silas/workspace/planloom/web/src/features/goal/types/pending-changes.ts>)、[web/src/features/repetition/types/repetition.ts](</Users/silas/workspace/planloom/web/src/features/repetition/types/repetition.ts>)、[web/src/features/schedule/types/schedule.ts](</Users/silas/workspace/planloom/web/src/features/schedule/types/schedule.ts>)、[web/src/features/setup/api/setup.ts](</Users/silas/workspace/planloom/web/src/features/setup/api/setup.ts>)、[web/src/features/task/types/task.ts](</Users/silas/workspace/planloom/web/src/features/task/types/task.ts>)、[web/src/lib/http.ts](</Users/silas/workspace/planloom/web/src/lib/http.ts>)、[web/src/types/api.ts](</Users/silas/workspace/planloom/web/src/types/api.ts>)。
- 源码证据 `import type { TaskPredecessor } from '../../task/types/task';` [web/src/features/dayplan/types/dayplan.ts:2](</Users/silas/workspace/planloom/web/src/features/dayplan/types/dayplan.ts:2>)；`import type { ExecutionFact, ExecutionSegmentVO, ExecutionStatusCountsVO, PlanItemExecutionVO, UnplannedActivityVO } from '../../execution/types/execution';` [web/src/features/dayplan/types/dayplan.ts:4](</Users/silas/workspace/planloom/web/src/features/dayplan/types/dayplan.ts:4>)；`import type { ActivityTagRefVO, ScheduleExceptionVO } from '../../schedule/types/schedule';` [web/src/features/dayplan/types/dayplan.ts:5](</Users/silas/workspace/planloom/web/src/features/dayplan/types/dayplan.ts:5>)；`import type { TaskPredecessor } from '../../task/types/task';` [web/src/features/execution/types/execution.ts:3](</Users/silas/workspace/planloom/web/src/features/execution/types/execution.ts:3>)；`import type { ResidualTextMatch } from '../../goal/api/route-deletion';` [web/src/features/execution/types/execution.ts:4](</Users/silas/workspace/planloom/web/src/features/execution/types/execution.ts:4>)；`import type { ReviewRoundVO, TaskRefVO } from '../../dayplan/types/dayplan';` [web/src/features/execution/types/execution.ts:5](</Users/silas/workspace/planloom/web/src/features/execution/types/execution.ts:5>)；`import type { ActivityTagRefVO } from '../../schedule/types/schedule';` [web/src/features/execution/types/execution.ts:6](</Users/silas/workspace/planloom/web/src/features/execution/types/execution.ts:6>)；`import { ProblemError, request } from '../../../lib/http';` [web/src/features/goal/api/route-deletion.ts:2](</Users/silas/workspace/planloom/web/src/features/goal/api/route-deletion.ts:2>)；`import { getPlanningSpace } from '../../setup/api/setup';` [web/src/features/goal/api/route-deletion.ts:3](</Users/silas/workspace/planloom/web/src/features/goal/api/route-deletion.ts:3>)；`import type { TaskDetail } from '../../task/types/task';` [web/src/features/goal/api/route-deletion.ts:4](</Users/silas/workspace/planloom/web/src/features/goal/api/route-deletion.ts:4>)；`import type { GoalDetail, Reference } from '../types/goal';` [web/src/features/goal/api/route-deletion.ts:5](</Users/silas/workspace/planloom/web/src/features/goal/api/route-deletion.ts:5>)；`export type DeletionTarget = { kind: 'phase' \| 'milestone' \| 'goal' \| 'task'; id: string; name: string };` [web/src/features/goal/api/route-deletion.ts:7](</Users/silas/workspace/planloom/web/src/features/goal/api/route-deletion.ts:7>)；`export function useRouteDeletion(goalId?: string) {` [web/src/features/goal/api/route-deletion.ts:45](</Users/silas/workspace/planloom/web/src/features/goal/api/route-deletion.ts:45>)；`import type { TaskUnmetPredecessor } from '../../task/types/task';` [web/src/features/goal/types/goal.ts:2](</Users/silas/workspace/planloom/web/src/features/goal/types/goal.ts:2>)；`import type { GoalPendingChange } from './pending-changes';` [web/src/features/goal/types/goal.ts:3](</Users/silas/workspace/planloom/web/src/features/goal/types/goal.ts:3>)；`import type { GoalStatus, Reference, milestoneStatuses } from './goal';` [web/src/features/goal/types/lifecycle.ts:1](</Users/silas/workspace/planloom/web/src/features/goal/types/lifecycle.ts:1>)；`export const goalPendingChangeLabels = {` [web/src/features/goal/types/lifecycle.ts:5](</Users/silas/workspace/planloom/web/src/features/goal/types/lifecycle.ts:5>)；`import type { Reference } from './goal';` [web/src/features/goal/types/pending-changes.ts:2](</Users/silas/workspace/planloom/web/src/features/goal/types/pending-changes.ts:2>)；`import type { LifecycleProposal } from './lifecycle';` [web/src/features/goal/types/pending-changes.ts:3](</Users/silas/workspace/planloom/web/src/features/goal/types/pending-changes.ts:3>)；`import type { TaskDetail } from '../../task/types/task';` [web/src/features/repetition/types/repetition.ts:1](</Users/silas/workspace/planloom/web/src/features/repetition/types/repetition.ts:1>)；`import type { RepetitionSettingsVO } from '../../repetition/types/repetition';` [web/src/features/schedule/types/schedule.ts:1](</Users/silas/workspace/planloom/web/src/features/schedule/types/schedule.ts:1>)；`import { request, servicePidHeader } from '../../../lib/http';` [web/src/features/setup/api/setup.ts:3](</Users/silas/workspace/planloom/web/src/features/setup/api/setup.ts:3>)；`export const planningSpaceQueryKey = ['/api/settings/planning-space'] as const;` [web/src/features/setup/api/setup.ts:6](</Users/silas/workspace/planloom/web/src/features/setup/api/setup.ts:6>)；`export function scheduleRelocation(input: RelocationVO & { confirmation?: string }, pid: number) {` [web/src/features/setup/api/setup.ts:31](</Users/silas/workspace/planloom/web/src/features/setup/api/setup.ts:31>)；`import type { ReviewSequence } from '../../repetition/types/repetition';` [web/src/features/task/types/task.ts:2](</Users/silas/workspace/planloom/web/src/features/task/types/task.ts:2>)；`import type { DueHint, Priority, GoalStatus, phaseStatuses, milestoneStatuses } from '../../goal/types/goal';` [web/src/features/task/types/task.ts:4](</Users/silas/workspace/planloom/web/src/features/task/types/task.ts:4>)；`import type { ExecutionSegmentVO, ExecutionStatus, QuickFeedbackVO, UnplannedActivityVO } from '../../execution/types/execution';` [web/src/features/task/types/task.ts:6](</Users/silas/workspace/planloom/web/src/features/task/types/task.ts:6>)；`import type { ActivityTagRefVO } from '../../schedule/types/schedule';` [web/src/features/task/types/task.ts:7](</Users/silas/workspace/planloom/web/src/features/task/types/task.ts:7>)；`import type { ApiResponse, Problem, Result } from '../types/api';` [web/src/lib/http.ts:3](</Users/silas/workspace/planloom/web/src/lib/http.ts:3>)；`export const healthQueryKey = ['/api/health'] as const;` [web/src/lib/http.ts:5](</Users/silas/workspace/planloom/web/src/lib/http.ts:5>)；`import type { SchedulingConflictVO } from '../features/dayplan/types/dayplan';` [web/src/types/api.ts:1](</Users/silas/workspace/planloom/web/src/types/api.ts:1>)；`import type { TaskPredecessor } from '../features/task/types/task';` [web/src/types/api.ts:2](</Users/silas/workspace/planloom/web/src/types/api.ts:2>)。
- 原始检测 `Import cycle (12 files): src/features/dayplan/types/dayplan.ts -> src/features/execution/types/execution.ts -> src/features/goal/api/route-deletion.ts -> src/features/goal/types/goal.ts -> src/features/goal/types/lifecycle.ts -> +7`。
- 建议 标注各边为编译期类型依赖或运行期导入。对运行期环先下移共享值或改变依赖方向，保留公开入口。类型边按模块所有权决定是否整理。

### 2 个文件处于同一循环依赖组

- 编号 `cycles::src/features/settings/pages/SettingsPage.tsx::src/features/settings/pages/SettingsPage.tsx::src/routes/settings.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/settings/pages/SettingsPage.tsx](</Users/silas/workspace/planloom/web/src/features/settings/pages/SettingsPage.tsx>)。
- 关联位置 [web/src/features/settings/pages/SettingsPage.tsx](</Users/silas/workspace/planloom/web/src/features/settings/pages/SettingsPage.tsx>)、[web/src/routes/settings.tsx](</Users/silas/workspace/planloom/web/src/routes/settings.tsx>)。
- 源码证据 `import { Route, type SettingsCategory } from '../../../routes/settings';` [web/src/features/settings/pages/SettingsPage.tsx:12](</Users/silas/workspace/planloom/web/src/features/settings/pages/SettingsPage.tsx:12>)；`import { SettingsPage } from '../features/settings/pages/SettingsPage';` [web/src/routes/settings.tsx:2](</Users/silas/workspace/planloom/web/src/routes/settings.tsx:2>)。
- 原始检测 `Import cycle (2 files): src/features/settings/pages/SettingsPage.tsx -> src/routes/settings.tsx`。
- 建议 标注各边为编译期类型依赖或运行期导入。对运行期环先下移共享值或改变依赖方向，保留公开入口。类型边按模块所有权决定是否整理。

## 转导出文件（1 条）

### 转导出文件

- 编号 `facade::src/features/dayplan/components/DaySidebar.tsx`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `medium`。
- 涉及 [web/src/features/dayplan/components/DaySidebar.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DaySidebar.tsx>)。
- 共 1 行，4 处导入。目标 ../../../components/common/StickySidebar
- 原始检测 `Re-export facade (1 LOC): imports from ../../../components/common/StickySidebar (4 importers)`。
- 建议 核对这一别名是否表达业务角色或稳定接口。若只有原样透传，让调用方直接依赖其已有归属。

## 目录结构（1 条）

### 目录结构

- 编号 `flat_dirs::tests`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests](</Users/silas/workspace/planloom/web/tests>)。
- 检测到 92 个直接文件与 0 个子目录。
- 原始检测 `Directory overload: 92 files, 0 child dirs (combined 92) — consider grouping by domain`。
- 建议 按入口和业务模块检查归属，只有能够减少查找成本时才组织子目录。保留测试发现和资源路径约定。

## 引用可达性（12 条）

### 检测图中 playwright.config.ts 的入边为零

- 编号 `orphaned::playwright.config.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/playwright.config.ts](</Users/silas/workspace/planloom/web/playwright.config.ts>)。
- 源码证据 `"test:e2e": "playwright test",` [web/package.json:10](</Users/silas/workspace/planloom/web/package.json:10>)。
- 文件 18 行。检测器未找到静态入边。
- Playwright CLI 按约定加载此配置。
- 原始检测 `Orphaned file (18 LOC): zero importers, not an entry point`。
- 建议 将文件加入分析器的框架入口清单。

### 检测图中 DetailList.tsx 的入边为零

- 编号 `orphaned::src/components/common/DetailList.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/components/common/DetailList.tsx](</Users/silas/workspace/planloom/web/src/components/common/DetailList.tsx>)。
- 源码证据 `export function DetailList({ expandLabel, collapseLabel, children }: {` [web/src/components/common/DetailList.tsx:4](</Users/silas/workspace/planloom/web/src/components/common/DetailList.tsx:4>)。
- 文件 15 行。检测器未找到静态入边。
- 原始检测 `Orphaned file (15 LOC): zero importers, not an entry point`。
- 建议 查找 JSX、重导出、动态导入与样式消费者，并核对相同职责的组件。确认无人引用再考虑连同独占样式清理。

### 检测图中 Segmented.tsx 的入边为零

- 编号 `orphaned::src/components/common/Segmented.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/components/common/Segmented.tsx](</Users/silas/workspace/planloom/web/src/components/common/Segmented.tsx>)。
- 源码证据 `type Segment<T> = { value: T; label: string };` [web/src/components/common/Segmented.tsx:4](</Users/silas/workspace/planloom/web/src/components/common/Segmented.tsx:4>)。
- 文件 28 行。检测器未找到静态入边。
- 原始检测 `Orphaned file (28 LOC): zero importers, not an entry point`。
- 建议 查找 JSX、重导出、动态导入与样式消费者，并核对相同职责的组件。确认无人引用再考虑连同独占样式清理。

### 检测图中 StatusBadge.tsx 的入边为零

- 编号 `orphaned::src/components/common/StatusBadge.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/components/common/StatusBadge.tsx](</Users/silas/workspace/planloom/web/src/components/common/StatusBadge.tsx>)。
- 源码证据 `type Status = 'ACTIVE' \| 'IN_PROGRESS' \| 'TODO' \| 'PAUSED' \| 'ACHIEVED' \| 'COMPLETED'` [web/src/components/common/StatusBadge.tsx:4](</Users/silas/workspace/planloom/web/src/components/common/StatusBadge.tsx:4>)。
- 文件 31 行。检测器未找到静态入边。
- 原始检测 `Orphaned file (31 LOC): zero importers, not an entry point`。
- 建议 查找 JSX、重导出、动态导入与样式消费者，并核对相同职责的组件。确认无人引用再考虑连同独占样式清理。

### 检测图中 day.$date.tsx 的入边为零

- 编号 `orphaned::src/routes/day.$date.tsx`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/routes/day.$date.tsx](</Users/silas/workspace/planloom/web/src/routes/day.$date.tsx>)。
- 源码证据 `plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: false }), react(), tailwind()],` [web/vite.config.ts:11](</Users/silas/workspace/planloom/web/vite.config.ts:11>)；`import { routeTree } from '../routeTree.gen';` [web/src/app/router.ts:2](</Users/silas/workspace/planloom/web/src/app/router.ts:2>)。
- 文件 11 行。检测器未找到静态入边。
- TanStack Router 插件扫描路由文件并生成路由树。
- 原始检测 `Orphaned file (11 LOC): zero importers, not an entry point`。
- 建议 将文件加入分析器的框架入口清单。

### 检测图中 day.$date_.draft.tsx 的入边为零

- 编号 `orphaned::src/routes/day.$date_.draft.tsx`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/routes/day.$date_.draft.tsx](</Users/silas/workspace/planloom/web/src/routes/day.$date_.draft.tsx>)。
- 源码证据 `plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: false }), react(), tailwind()],` [web/vite.config.ts:11](</Users/silas/workspace/planloom/web/vite.config.ts:11>)；`import { routeTree } from '../routeTree.gen';` [web/src/app/router.ts:2](</Users/silas/workspace/planloom/web/src/app/router.ts:2>)。
- 文件 11 行。检测器未找到静态入边。
- TanStack Router 插件扫描路由文件并生成路由树。
- 原始检测 `Orphaned file (11 LOC): zero importers, not an entry point`。
- 建议 将文件加入分析器的框架入口清单。

### 检测图中 day.$date_.review.tsx 的入边为零

- 编号 `orphaned::src/routes/day.$date_.review.tsx`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/routes/day.$date_.review.tsx](</Users/silas/workspace/planloom/web/src/routes/day.$date_.review.tsx>)。
- 源码证据 `plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: false }), react(), tailwind()],` [web/vite.config.ts:11](</Users/silas/workspace/planloom/web/vite.config.ts:11>)；`import { routeTree } from '../routeTree.gen';` [web/src/app/router.ts:2](</Users/silas/workspace/planloom/web/src/app/router.ts:2>)。
- 文件 11 行。检测器未找到静态入边。
- TanStack Router 插件扫描路由文件并生成路由树。
- 原始检测 `Orphaned file (11 LOC): zero importers, not an entry point`。
- 建议 将文件加入分析器的框架入口清单。

### 检测图中 goals.$goalId.tsx 的入边为零

- 编号 `orphaned::src/routes/goals.$goalId.tsx`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/routes/goals.$goalId.tsx](</Users/silas/workspace/planloom/web/src/routes/goals.$goalId.tsx>)。
- 源码证据 `plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: false }), react(), tailwind()],` [web/vite.config.ts:11](</Users/silas/workspace/planloom/web/vite.config.ts:11>)；`import { routeTree } from '../routeTree.gen';` [web/src/app/router.ts:2](</Users/silas/workspace/planloom/web/src/app/router.ts:2>)。
- 文件 15 行。检测器未找到静态入边。
- TanStack Router 插件扫描路由文件并生成路由树。
- 原始检测 `Orphaned file (15 LOC): zero importers, not an entry point`。
- 建议 将文件加入分析器的框架入口清单。

### 检测图中 goals.index.tsx 的入边为零

- 编号 `orphaned::src/routes/goals.index.tsx`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/routes/goals.index.tsx](</Users/silas/workspace/planloom/web/src/routes/goals.index.tsx>)。
- 源码证据 `plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: false }), react(), tailwind()],` [web/vite.config.ts:11](</Users/silas/workspace/planloom/web/vite.config.ts:11>)；`import { routeTree } from '../routeTree.gen';` [web/src/app/router.ts:2](</Users/silas/workspace/planloom/web/src/app/router.ts:2>)。
- 文件 16 行。检测器未找到静态入边。
- TanStack Router 插件扫描路由文件并生成路由树。
- 原始检测 `Orphaned file (16 LOC): zero importers, not an entry point`。
- 建议 将文件加入分析器的框架入口清单。

### 检测图中 rules.tsx 的入边为零

- 编号 `orphaned::src/routes/rules.tsx`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/routes/rules.tsx](</Users/silas/workspace/planloom/web/src/routes/rules.tsx>)。
- 源码证据 `plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: false }), react(), tailwind()],` [web/vite.config.ts:11](</Users/silas/workspace/planloom/web/vite.config.ts:11>)；`import { routeTree } from '../routeTree.gen';` [web/src/app/router.ts:2](</Users/silas/workspace/planloom/web/src/app/router.ts:2>)。
- 文件 23 行。检测器未找到静态入边。
- TanStack Router 插件扫描路由文件并生成路由树。
- 原始检测 `Orphaned file (23 LOC): zero importers, not an entry point`。
- 建议 将文件加入分析器的框架入口清单。

### 检测图中 tasks.$taskId.tsx 的入边为零

- 编号 `orphaned::src/routes/tasks.$taskId.tsx`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/routes/tasks.$taskId.tsx](</Users/silas/workspace/planloom/web/src/routes/tasks.$taskId.tsx>)。
- 源码证据 `plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: false }), react(), tailwind()],` [web/vite.config.ts:11](</Users/silas/workspace/planloom/web/vite.config.ts:11>)；`import { routeTree } from '../routeTree.gen';` [web/src/app/router.ts:2](</Users/silas/workspace/planloom/web/src/app/router.ts:2>)。
- 文件 12 行。检测器未找到静态入边。
- TanStack Router 插件扫描路由文件并生成路由树。
- 原始检测 `Orphaned file (12 LOC): zero importers, not an entry point`。
- 建议 将文件加入分析器的框架入口清单。

### 检测图中 tasks.index.tsx 的入边为零

- 编号 `orphaned::src/routes/tasks.index.tsx`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/routes/tasks.index.tsx](</Users/silas/workspace/planloom/web/src/routes/tasks.index.tsx>)。
- 源码证据 `plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: false }), react(), tailwind()],` [web/vite.config.ts:11](</Users/silas/workspace/planloom/web/vite.config.ts:11>)；`import { routeTree } from '../routeTree.gen';` [web/src/app/router.ts:2](</Users/silas/workspace/planloom/web/src/app/router.ts:2>)。
- 文件 16 行。检测器未找到静态入边。
- TanStack Router 插件扫描路由文件并生成路由树。
- 原始检测 `Orphaned file (16 LOC): zero importers, not an entry point`。
- 建议 将文件加入分析器的框架入口清单。

## 组件参数（1 条）

### 组件参数

- 编号 `props::src/features/task/components/TaskComparisonTable.tsx::ComparisonProps`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/task/components/TaskComparisonTable.tsx:108](</Users/silas/workspace/planloom/web/src/features/task/components/TaskComparisonTable.tsx:108>)。
- 源码证据 `type ComparisonProps = {` [web/src/features/task/components/TaskComparisonTable.tsx:108](</Users/silas/workspace/planloom/web/src/features/task/components/TaskComparisonTable.tsx:108>)。
- 组件参数类型包含 19 个字段。
- 原始检测 `Bloated props: ComparisonProps (19 fields)`。
- 建议 从比较输入、呈现配置和交互回调中识别总是一起传递的字段，使用清晰的现有业务输入类型，避免仅因数量增加一层透传。

## React 状态（11 条）

### React 状态

- 编号 `react::src/components/common/BusinessDatePicker.tsx::setDraft`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/components/common/BusinessDatePicker.tsx:37](</Users/silas/workspace/planloom/web/src/components/common/BusinessDatePicker.tsx:37>)。
- 源码证据 `useEffect(() => { setDraft(undefined); }, [value]);` [web/src/components/common/BusinessDatePicker.tsx:37](</Users/silas/workspace/planloom/web/src/components/common/BusinessDatePicker.tsx:37>)。
- 涉及状态 setDraft
- 原始检测 `State sync anti-pattern: useEffect only calls setDraft`。
- 建议 核实草稿何时追随受控值、何时保留用户编辑。如果可由当前输入派生，直接计算。如果涉及显式重置，把重置与相应交互绑定。

### React 状态

- 编号 `react::src/features/dayplan/components/DayDialog.tsx::bool_state::(mixed)`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/dayplan/components/DayDialog.tsx:119](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayDialog.tsx:119>)。
- 源码证据 `const [saving, setSaving] = useState(false);` [web/src/features/dayplan/components/DayDialog.tsx:119](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayDialog.tsx:119>)。
- 涉及状态 saving, leaving, discard, timerReplayRejected
- 原始检测 `Boolean state explosion: 4 boolean useState hooks (saving, leaving, discard, timerReplayRejected)`。
- 建议 明确列出的布尔值哪些互斥、哪些独立。用已有业务操作的明确状态表达互斥阶段，保留独立的 UI 状态，覆盖错误与重试转换。

### React 状态

- 编号 `react::src/features/execution/components/UnplannedActivityDeletion.tsx::bool_state::(mixed)`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/execution/components/UnplannedActivityDeletion.tsx:33](</Users/silas/workspace/planloom/web/src/features/execution/components/UnplannedActivityDeletion.tsx:33>)。
- 源码证据 `const [open, setOpen] = useState(false);` [web/src/features/execution/components/UnplannedActivityDeletion.tsx:33](</Users/silas/workspace/planloom/web/src/features/execution/components/UnplannedActivityDeletion.tsx:33>)。
- 涉及状态 open, sending, preparing, outdated, readBack
- 原始检测 `Boolean state explosion: 5 boolean useState hooks (open, sending, preparing, outdated, readBack)`。
- 建议 明确列出的布尔值哪些互斥、哪些独立。用已有业务操作的明确状态表达互斥阶段，保留独立的 UI 状态，覆盖错误与重试转换。

### React 状态

- 编号 `react::src/features/goal/components/GoalCompletionAction.tsx::bool_state::(mixed)`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/goal/components/GoalCompletionAction.tsx:34](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalCompletionAction.tsx:34>)。
- 源码证据 `const [open, setOpen] = useState(false);` [web/src/features/goal/components/GoalCompletionAction.tsx:34](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalCompletionAction.tsx:34>)。
- 涉及状态 open, loading, saving, stale
- 原始检测 `Boolean state explosion: 4 boolean useState hooks (open, loading, saving, stale)`。
- 建议 明确列出的布尔值哪些互斥、哪些独立。用已有业务操作的明确状态表达互斥阶段，保留独立的 UI 状态，覆盖错误与重试转换。

### React 状态

- 编号 `react::src/features/goal/components/GoalDeletionDialog.tsx::bool_state::(mixed)`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/goal/components/GoalDeletionDialog.tsx:37](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalDeletionDialog.tsx:37>)。
- 源码证据 `const [open, setOpen] = useState(false);` [web/src/features/goal/components/GoalDeletionDialog.tsx:37](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalDeletionDialog.tsx:37>)。
- 涉及状态 open, preparing, sending, outdated
- 原始检测 `Boolean state explosion: 4 boolean useState hooks (open, preparing, sending, outdated)`。
- 建议 明确列出的布尔值哪些互斥、哪些独立。用已有业务操作的明确状态表达互斥阶段，保留独立的 UI 状态，覆盖错误与重试转换。

### React 状态

- 编号 `react::src/features/goal/components/GoalLifecycleActions.tsx::bool_state::(mixed)`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/goal/components/GoalLifecycleActions.tsx:43](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalLifecycleActions.tsx:43>)。
- 源码证据 `const [open, setOpen] = useState(false);` [web/src/features/goal/components/GoalLifecycleActions.tsx:43](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalLifecycleActions.tsx:43>)。
- 涉及状态 open, busy, refreshing, outdated
- 原始检测 `Boolean state explosion: 4 boolean useState hooks (open, busy, refreshing, outdated)`。
- 建议 明确列出的布尔值哪些互斥、哪些独立。用已有业务操作的明确状态表达互斥阶段，保留独立的 UI 状态，覆盖错误与重试转换。

### React 状态

- 编号 `react::src/features/goal/components/RouteDeletionDialog.tsx::bool_state::(mixed)`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/goal/components/RouteDeletionDialog.tsx:73](</Users/silas/workspace/planloom/web/src/features/goal/components/RouteDeletionDialog.tsx:73>)。
- 源码证据 `const [open, setOpen] = useState(false);` [web/src/features/goal/components/RouteDeletionDialog.tsx:73](</Users/silas/workspace/planloom/web/src/features/goal/components/RouteDeletionDialog.tsx:73>)。
- 涉及状态 open, preparing, sending, outdated
- 原始检测 `Boolean state explosion: 4 boolean useState hooks (open, preparing, sending, outdated)`。
- 建议 明确列出的布尔值哪些互斥、哪些独立。用已有业务操作的明确状态表达互斥阶段，保留独立的 UI 状态，覆盖错误与重试转换。

### React 状态

- 编号 `react::src/features/pendingchange/components/PendingChangeCard.tsx::bool_state::(mixed)`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/pendingchange/components/PendingChangeCard.tsx:23](</Users/silas/workspace/planloom/web/src/features/pendingchange/components/PendingChangeCard.tsx:23>)。
- 源码证据 `const [rejecting, setRejecting] = useState(false);` [web/src/features/pendingchange/components/PendingChangeCard.tsx:23](</Users/silas/workspace/planloom/web/src/features/pendingchange/components/PendingChangeCard.tsx:23>)。
- 涉及状态 rejecting, checking, hideToast, toastFocused
- 原始检测 `Boolean state explosion: 4 boolean useState hooks (rejecting, checking, hideToast, toastFocused)`。
- 建议 明确列出的布尔值哪些互斥、哪些独立。用已有业务操作的明确状态表达互斥阶段，保留独立的 UI 状态，覆盖错误与重试转换。

### React 状态

- 编号 `react::src/features/schedule/components/SchedulePreferencesDialog.tsx::bool_state::(mixed)`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/schedule/components/SchedulePreferencesDialog.tsx:55](</Users/silas/workspace/planloom/web/src/features/schedule/components/SchedulePreferencesDialog.tsx:55>)。
- 源码证据 `const [saving, setSaving] = useState(false);` [web/src/features/schedule/components/SchedulePreferencesDialog.tsx:55](</Users/silas/workspace/planloom/web/src/features/schedule/components/SchedulePreferencesDialog.tsx:55>)。
- 涉及状态 saving, readingConflict, settingsSaved, repetitionSaved
- 原始检测 `Boolean state explosion: 4 boolean useState hooks (saving, readingConflict, settingsSaved, repetitionSaved)`。
- 建议 明确列出的布尔值哪些互斥、哪些独立。用已有业务操作的明确状态表达互斥阶段，保留独立的 UI 状态，覆盖错误与重试转换。

### React 状态

- 编号 `react::src/features/task/components/TaskAttributionCorrection.tsx::bool_state::(mixed)`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/task/components/TaskAttributionCorrection.tsx:24](</Users/silas/workspace/planloom/web/src/features/task/components/TaskAttributionCorrection.tsx:24>)。
- 源码证据 `const [open, setOpen] = useState(false);` [web/src/features/task/components/TaskAttributionCorrection.tsx:24](</Users/silas/workspace/planloom/web/src/features/task/components/TaskAttributionCorrection.tsx:24>)。
- 涉及状态 open, applied, fromValid, toValid, saving
- 原始检测 `Boolean state explosion: 5 boolean useState hooks (open, applied, fromValid, toValid, saving)`。
- 建议 明确列出的布尔值哪些互斥、哪些独立。用已有业务操作的明确状态表达互斥阶段，保留独立的 UI 状态，覆盖错误与重试转换。

### React 状态

- 编号 `react::src/features/task/components/TaskCompletionDialog.tsx::bool_state::(mixed)`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/task/components/TaskCompletionDialog.tsx:93](</Users/silas/workspace/planloom/web/src/features/task/components/TaskCompletionDialog.tsx:93>)。
- 源码证据 `const [showImpact, setShowImpact] = useState(false);` [web/src/features/task/components/TaskCompletionDialog.tsx:93](</Users/silas/workspace/planloom/web/src/features/task/components/TaskCompletionDialog.tsx:93>)。
- 涉及状态 showImpact, busy, alsoTask, readBackPending
- 原始检测 `Boolean state explosion: 4 boolean useState hooks (showImpact, busy, alsoTask, readBackPending)`。
- 建议 明确列出的布尔值哪些互斥、哪些独立。用已有业务操作的明确状态表达互斥阶段，保留独立的 UI 状态，覆盖错误与重试转换。

## 职责内聚（3 条）

### 职责内聚

- 编号 `responsibility_cohesion::src/features/dayplan/components/DayDialog.tsx::cohesion::src/features/dayplan/components/DayDialog.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/dayplan/components/DayDialog.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayDialog.tsx>)。
- 源码证据 `type DayCommandRecovery, type DayRequest,` [web/src/features/dayplan/components/DayDialog.tsx:21](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayDialog.tsx:21>)。
- 工具识别 8 个函数簇 inputName、timeInput、RangeFields、idempotencyHeaders、DayTextarea、DayRecoveryNotice、TagField、TemporalInput
- 原始检测 `8 disconnected function clusters (22 functions) — likely mixed responsibilities`。
- 建议 核对函数簇是否存在独立输入输出与变更原因。适合独立的转换或校验迁到所属模块，按原运行流程验证。

### 职责内聚

- 编号 `responsibility_cohesion::src/features/schedule/components/templateGrid.ts::cohesion::src/features/schedule/components/templateGrid.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/schedule/components/templateGrid.ts](</Users/silas/workspace/planloom/web/src/features/schedule/components/templateGrid.ts>)。
- 源码证据 `export type GridActivity = {` [web/src/features/schedule/components/templateGrid.ts:3](</Users/silas/workspace/planloom/web/src/features/schedule/components/templateGrid.ts:3>)。
- 工具识别 8 个函数簇 mergeGridColumn、clockTime、restoreHours、resizeCell、mergeAdjacentCell、gridBoundaries、reanchorColumn、setGridColumn
- 原始检测 `8 disconnected function clusters (25 functions) — likely mixed responsibilities`。
- 建议 核对函数簇是否存在独立输入输出与变更原因。适合独立的转换或校验迁到所属模块，按原运行流程验证。

### 职责内聚

- 编号 `responsibility_cohesion::tests/day-review.spec.ts::cohesion::tests/day-review.spec.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/day-review.spec.ts](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts>)。
- 源码证据 `const confirmationNow = '2026-11-16T14:25:00Z';` [web/tests/day-review.spec.ts:12](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts:12>)。
- 工具识别 7 个函数簇 read、sweep、compareConfirmation、compareReview、compareEditDialog、selectBoardItem、open
- 原始检测 `7 disconnected function clusters (17 functions) — likely mixed responsibilities`。
- 建议 核对函数簇是否存在独立输入输出与变更原因。适合独立的转换或校验迁到所属模块，按原运行流程验证。

## 安全与输入边界（1 条）

### Fetch 的 credentials 选项触发秘密字面量规则

- 编号 `security::src/lib/http.ts::security::hardcoded_secret_name::src/lib/http.ts::60`。核对状态 **误报**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [web/src/lib/http.ts:60](</Users/silas/workspace/planloom/web/src/lib/http.ts:60>)。
- 源码证据 `response = await fetch(url, { ...init, body, headers, credentials: 'same-origin' });` [web/src/lib/http.ts:60](</Users/silas/workspace/planloom/web/src/lib/http.ts:60>)。
- `same-origin` 为 Fetch 的凭据发送模式。
- 原始检测 `Hardcoded secret in variable 'credentials'`。
- 建议 保留当前模式，检测规则应排除这种合法的 Fetch 选项。

## 同名函数签名（27 条）

### 同名函数 `DeletionImpact` 的签名不同

- 编号 `signature::src/features/execution/components/UnplannedActivityDeletion.tsx::signature_variance::DeletionImpact`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/execution/components/UnplannedActivityDeletion.tsx](</Users/silas/workspace/planloom/web/src/features/execution/components/UnplannedActivityDeletion.tsx>)。
- 关联位置 [web/src/features/execution/components/UnplannedActivityDeletion.tsx:173](</Users/silas/workspace/planloom/web/src/features/execution/components/UnplannedActivityDeletion.tsx:173>)、[web/src/features/goal/components/GoalDeletionDialog.tsx:186](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalDeletionDialog.tsx:186>)、[web/src/features/goal/components/RouteDeletionDialog.tsx:259](</Users/silas/workspace/planloom/web/src/features/goal/components/RouteDeletionDialog.tsx:259>)。
- 解析到的参数列表 `()`、`(preview, label, targetId, name)`、`(preview, name)`。
- 检测器汇总 3 个文件中的 3 种签名。
- 原始检测 `'DeletionImpact' has 3 different signatures across 3 files`。
- 建议 核对列出位置的 `DeletionImpact` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `path` 的签名不同

- 编号 `signature::src/features/goal/api/route-deletion.ts::signature_variance::path`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/api/route-deletion.ts](</Users/silas/workspace/planloom/web/src/features/goal/api/route-deletion.ts>)。
- 关联位置 [web/src/features/goal/api/route-deletion.ts:41](</Users/silas/workspace/planloom/web/src/features/goal/api/route-deletion.ts:41>)、[web/src/features/task/api/attribution-correction.ts:17](</Users/silas/workspace/planloom/web/src/features/task/api/attribution-correction.ts:17>)、[web/tests/workspace-recovery.spec.ts:305](</Users/silas/workspace/planloom/web/tests/workspace-recovery.spec.ts:305>)。
- 解析到的参数列表 `()`、`(target)`、`(taskId)`。
- 检测器汇总 3 个文件中的 3 种签名。
- 原始检测 `'path' has 3 different signatures across 3 files`。
- 建议 核对列出位置的 `path` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `shortDate` 的签名不同

- 编号 `signature::src/features/repetition/components/TaskReviewPanel.tsx::signature_variance::shortDate`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/repetition/components/TaskReviewPanel.tsx](</Users/silas/workspace/planloom/web/src/features/repetition/components/TaskReviewPanel.tsx>)。
- 关联位置 [web/src/features/repetition/components/TaskReviewPanel.tsx:18](</Users/silas/workspace/planloom/web/src/features/repetition/components/TaskReviewPanel.tsx:18>)、[web/src/features/rule/components/RuleScope.tsx:13](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleScope.tsx:13>)、[web/src/features/task/pages/TaskDetailPage.tsx:290](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskDetailPage.tsx:290>)。
- 解析到的参数列表 `(date)`、`(value)`。
- 检测器汇总 3 个文件中的 2 种签名。
- 原始检测 `'shortDate' has 2 different signatures across 3 files`。
- 建议 核对列出位置的 `shortDate` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `position` 的签名不同

- 编号 `signature::src/features/schedule/components/ScheduleWeekMatrix.tsx::signature_variance::position`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/schedule/components/ScheduleWeekMatrix.tsx](</Users/silas/workspace/planloom/web/src/features/schedule/components/ScheduleWeekMatrix.tsx>)。
- 关联位置 [web/src/features/schedule/components/ScheduleWeekMatrix.tsx:27](</Users/silas/workspace/planloom/web/src/features/schedule/components/ScheduleWeekMatrix.tsx:27>)、[web/tests/draft-task.spec.ts:407](</Users/silas/workspace/planloom/web/tests/draft-task.spec.ts:407>)、[web/tests/settings-sections.spec.ts:234](</Users/silas/workspace/planloom/web/tests/settings-sections.spec.ts:234>)、[web/tests/settings-sections.spec.ts:348](</Users/silas/workspace/planloom/web/tests/settings-sections.spec.ts:348>)。
- 解析到的参数列表 `()`、`(before)`、`(start, end)`。
- 检测器汇总 3 个文件中的 3 种签名。
- 原始检测 `'position' has 3 different signatures across 3 files`。
- 建议 核对列出位置的 `position` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `overflow` 的签名不同

- 编号 `signature::tests/business-day-settings.spec.ts::signature_variance::overflow`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/business-day-settings.spec.ts](</Users/silas/workspace/planloom/web/tests/business-day-settings.spec.ts>)。
- 关联位置 [web/tests/business-day-settings.spec.ts:123](</Users/silas/workspace/planloom/web/tests/business-day-settings.spec.ts:123>)、[web/tests/cross-site-consistency.spec.ts:16](</Users/silas/workspace/planloom/web/tests/cross-site-consistency.spec.ts:16>)、[web/tests/day-view-return.spec.ts:80](</Users/silas/workspace/planloom/web/tests/day-view-return.spec.ts:80>)、[web/tests/dayplan-schedule.spec.ts:87](</Users/silas/workspace/planloom/web/tests/dayplan-schedule.spec.ts:87>)、[web/tests/dayplan-visual.spec.ts:216](</Users/silas/workspace/planloom/web/tests/dayplan-visual.spec.ts:216>)、[web/tests/decisions.spec.ts:296](</Users/silas/workspace/planloom/web/tests/decisions.spec.ts:296>)、[web/tests/draft-versions-visual.spec.ts:71](</Users/silas/workspace/planloom/web/tests/draft-versions-visual.spec.ts:71>)、[web/tests/goal-archive-browser.spec.ts:407](</Users/silas/workspace/planloom/web/tests/goal-archive-browser.spec.ts:407>)、[web/tests/goal-completion.spec.ts:142](</Users/silas/workspace/planloom/web/tests/goal-completion.spec.ts:142>)、[web/tests/goal-detail-browser.spec.ts:44](</Users/silas/workspace/planloom/web/tests/goal-detail-browser.spec.ts:44>)、[web/tests/goal-list-browser.spec.ts:167](</Users/silas/workspace/planloom/web/tests/goal-list-browser.spec.ts:167>)、[web/tests/permanent-goal-task.spec.ts:238](</Users/silas/workspace/planloom/web/tests/permanent-goal-task.spec.ts:238>)、[web/tests/permanent-goal-task.spec.ts:315](</Users/silas/workspace/planloom/web/tests/permanent-goal-task.spec.ts:315>)、[web/tests/permanent-goal-task.spec.ts:567](</Users/silas/workspace/planloom/web/tests/permanent-goal-task.spec.ts:567>)、[web/tests/permanent-goal-task.spec.ts:609](</Users/silas/workspace/planloom/web/tests/permanent-goal-task.spec.ts:609>)、[web/tests/schedule-direct-edit.spec.ts:421](</Users/silas/workspace/planloom/web/tests/schedule-direct-edit.spec.ts:421>)、[web/tests/schedule-visual.spec.ts:265](</Users/silas/workspace/planloom/web/tests/schedule-visual.spec.ts:265>)、[web/tests/shell-narrow-layout.spec.ts:29](</Users/silas/workspace/planloom/web/tests/shell-narrow-layout.spec.ts:29>)、[web/tests/shell-narrow-layout.spec.ts:124](</Users/silas/workspace/planloom/web/tests/shell-narrow-layout.spec.ts:124>)、[web/tests/task-execution.spec.ts:470](</Users/silas/workspace/planloom/web/tests/task-execution.spec.ts:470>)。
- 解析到的参数列表 `()`、`(element)`、`(page)`。
- 检测器汇总 16 个文件中的 3 种签名。
- 原始检测 `'overflow' has 3 different signatures across 16 files`。
- 建议 核对列出位置的 `overflow` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `write` 的签名不同

- 编号 `signature::tests/business-day-settings.spec.ts::signature_variance::write`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/business-day-settings.spec.ts](</Users/silas/workspace/planloom/web/tests/business-day-settings.spec.ts>)。
- 关联位置 [web/tests/business-day-settings.spec.ts:502](</Users/silas/workspace/planloom/web/tests/business-day-settings.spec.ts:502>)、[web/tests/rules-browser.spec.ts:145](</Users/silas/workspace/planloom/web/tests/rules-browser.spec.ts:145>)、[web/tests/unplanned-activity.spec.ts:10](</Users/silas/workspace/planloom/web/tests/unplanned-activity.spec.ts:10>)。
- 解析到的参数列表 `(method, path, data)`、`(method, path, key, data)`、`(page, method, pattern)`。
- 检测器汇总 3 个文件中的 3 种签名。
- 原始检测 `'write' has 3 different signatures across 3 files`。
- 建议 核对列出位置的 `write` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `focus` 的签名不同

- 编号 `signature::tests/day-command-recovery.spec.ts::signature_variance::focus`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/day-command-recovery.spec.ts](</Users/silas/workspace/planloom/web/tests/day-command-recovery.spec.ts>)。
- 关联位置 [web/tests/day-command-recovery.spec.ts:28](</Users/silas/workspace/planloom/web/tests/day-command-recovery.spec.ts:28>)、[web/tests/decisions.spec.ts:213](</Users/silas/workspace/planloom/web/tests/decisions.spec.ts:213>)、[web/tests/goal-archive-browser.spec.ts:367](</Users/silas/workspace/planloom/web/tests/goal-archive-browser.spec.ts:367>)、[web/tests/shell-narrow-layout.spec.ts:193](</Users/silas/workspace/planloom/web/tests/shell-narrow-layout.spec.ts:193>)、[web/tests/task-execution.spec.ts:473](</Users/silas/workspace/planloom/web/tests/task-execution.spec.ts:473>)。
- 解析到的参数列表 `()`、`(page)`。
- 检测器汇总 5 个文件中的 2 种签名。
- 原始检测 `'focus' has 2 different signatures across 5 files`。
- 建议 核对列出位置的 `focus` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `outcome` 的签名不同

- 编号 `signature::tests/day-command-recovery.spec.ts::signature_variance::outcome`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/day-command-recovery.spec.ts](</Users/silas/workspace/planloom/web/tests/day-command-recovery.spec.ts>)。
- 关联位置 [web/tests/day-command-recovery.spec.ts:695](</Users/silas/workspace/planloom/web/tests/day-command-recovery.spec.ts:695>)、[web/tests/draft-task.spec.ts:874](</Users/silas/workspace/planloom/web/tests/draft-task.spec.ts:874>)、[web/tests/goal-completion.spec.ts:8](</Users/silas/workspace/planloom/web/tests/goal-completion.spec.ts:8>)、[web/tests/unplanned-review-link.spec.ts:74](</Users/silas/workspace/planloom/web/tests/unplanned-review-link.spec.ts:74>)。
- 解析到的参数列表 `(reply)`、`(response)`、`(result)`、`(status, body)`。
- 检测器汇总 4 个文件中的 4 种签名。
- 原始检测 `'outcome' has 4 different signatures across 4 files`。
- 建议 核对列出位置的 `outcome` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `read` 的签名不同

- 编号 `signature::tests/day-command-recovery.spec.ts::signature_variance::read`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/day-command-recovery.spec.ts](</Users/silas/workspace/planloom/web/tests/day-command-recovery.spec.ts>)。
- 关联位置 [web/tests/day-command-recovery.spec.ts:611](</Users/silas/workspace/planloom/web/tests/day-command-recovery.spec.ts:611>)、[web/tests/day-plan-slot-conflict.spec.ts:20](</Users/silas/workspace/planloom/web/tests/day-plan-slot-conflict.spec.ts:20>)、[web/tests/day-plan-slot-conflict.spec.ts:81](</Users/silas/workspace/planloom/web/tests/day-plan-slot-conflict.spec.ts:81>)、[web/tests/day-review.spec.ts:333](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts:333>)、[web/tests/day-review.spec.ts:457](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts:457>)、[web/tests/entity-history.spec.ts:8](</Users/silas/workspace/planloom/web/tests/entity-history.spec.ts:8>)、[web/tests/goal-edit-route-http.spec.ts:13](</Users/silas/workspace/planloom/web/tests/goal-edit-route-http.spec.ts:13>)、[web/tests/isolated-server.ts:107](</Users/silas/workspace/planloom/web/tests/isolated-server.ts:107>)、[web/tests/rule-history.spec.ts:26](</Users/silas/workspace/planloom/web/tests/rule-history.spec.ts:26>)、[web/tests/rules-http.spec.ts:18](</Users/silas/workspace/planloom/web/tests/rules-http.spec.ts:18>)、[web/tests/settings-sections.spec.ts:61](</Users/silas/workspace/planloom/web/tests/settings-sections.spec.ts:61>)。
- 解析到的参数列表 `()`、`(entry)`、`(path)`、`(path, headers)`、`(query, channel)`、`(response)`、`(result)`。
- 检测器汇总 9 个文件中的 7 种签名。
- 原始检测 `'read' has 7 different signatures across 9 files`。
- 建议 核对列出位置的 `read` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `tag` 的签名不同

- 编号 `signature::tests/day-formal-fixture.ts::signature_variance::tag`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/day-formal-fixture.ts](</Users/silas/workspace/planloom/web/tests/day-formal-fixture.ts>)。
- 关联位置 [web/tests/day-formal-fixture.ts:10](</Users/silas/workspace/planloom/web/tests/day-formal-fixture.ts:10>)、[web/tests/dayplan-schedule.spec.ts:47](</Users/silas/workspace/planloom/web/tests/dayplan-schedule.spec.ts:47>)、[web/tests/disposition.spec.ts:38](</Users/silas/workspace/planloom/web/tests/disposition.spec.ts:38>)、[web/tests/draft-task.spec.ts:321](</Users/silas/workspace/planloom/web/tests/draft-task.spec.ts:321>)、[web/tests/goal-list-browser.spec.ts:121](</Users/silas/workspace/planloom/web/tests/goal-list-browser.spec.ts:121>)、[web/tests/stats-analysis.spec.ts:47](</Users/silas/workspace/planloom/web/tests/stats-analysis.spec.ts:47>)。
- 解析到的参数列表 `(candidate)`、`(colorKey, name, category)`、`(item)`、`(name)`、`(row)`。
- 检测器汇总 6 个文件中的 5 种签名。
- 原始检测 `'tag' has 5 different signatures across 6 files`。
- 建议 核对列出位置的 `tag` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `confirm` 的签名不同

- 编号 `signature::tests/day-review.spec.ts::signature_variance::confirm`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/day-review.spec.ts](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts>)。
- 关联位置 [web/tests/day-review.spec.ts:451](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts:451>)、[web/tests/rule-history.spec.ts:67](</Users/silas/workspace/planloom/web/tests/rule-history.spec.ts:67>)、[web/tests/rules-visual.spec.ts:27](</Users/silas/workspace/planloom/web/tests/rules-visual.spec.ts:27>)。
- 解析到的参数列表 `(date, headers, key)`、`(id)`、`(key, changeId)`。
- 检测器汇总 3 个文件中的 3 种签名。
- 原始检测 `'confirm' has 3 different signatures across 3 files`。
- 建议 核对列出位置的 `confirm` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `focusReturned` 的签名不同

- 编号 `signature::tests/day-review.spec.ts::signature_variance::focusReturned`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/day-review.spec.ts](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts>)。
- 关联位置 [web/tests/day-review.spec.ts:507](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts:507>)、[web/tests/dayplan-visual.spec.ts:297](</Users/silas/workspace/planloom/web/tests/dayplan-visual.spec.ts:297>)、[web/tests/dayplan-visual.spec.ts:546](</Users/silas/workspace/planloom/web/tests/dayplan-visual.spec.ts:546>)、[web/tests/draft-versions-visual.spec.ts:151](</Users/silas/workspace/planloom/web/tests/draft-versions-visual.spec.ts:151>)、[web/tests/goal-edit-browser.spec.ts:174](</Users/silas/workspace/planloom/web/tests/goal-edit-browser.spec.ts:174>)。
- 解析到的参数列表 `()`、`(button)`、`(element)`、`(target)`。
- 检测器汇总 4 个文件中的 4 种签名。
- 原始检测 `'focusReturned' has 4 different signatures across 4 files`。
- 建议 核对列出位置的 `focusReturned` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `project` 的签名不同

- 编号 `signature::tests/day-review.spec.ts::signature_variance::project`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/day-review.spec.ts](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts>)。
- 关联位置 [web/tests/day-review.spec.ts:103](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts:103>)、[web/tests/day-review.spec.ts:212](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts:212>)、[web/tests/disposition.spec.ts:80](</Users/silas/workspace/planloom/web/tests/disposition.spec.ts:80>)、[web/tests/review-sequence.spec.ts:50](</Users/silas/workspace/planloom/web/tests/review-sequence.spec.ts:50>)、[web/tests/rule-history.spec.ts:9](</Users/silas/workspace/planloom/web/tests/rule-history.spec.ts:9>)、[web/tests/unplanned-review-link.spec.ts:66](</Users/silas/workspace/planloom/web/tests/unplanned-review-link.spec.ts:66>)。
- 解析到的参数列表 `(entries)`、`(headers)`、`(item, activity)`、`(review)`、`(row)`、`(value)`。
- 检测器汇总 5 个文件中的 6 种签名。
- 原始检测 `'project' has 6 different signatures across 5 files`。
- 建议 核对列出位置的 `project` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `state` 的签名不同

- 编号 `signature::tests/day-view-return.spec.ts::signature_variance::state`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/day-view-return.spec.ts](</Users/silas/workspace/planloom/web/tests/day-view-return.spec.ts>)。
- 关联位置 [web/tests/day-view-return.spec.ts:33](</Users/silas/workspace/planloom/web/tests/day-view-return.spec.ts:33>)、[web/tests/goal-lifecycle-http.spec.ts:19](</Users/silas/workspace/planloom/web/tests/goal-lifecycle-http.spec.ts:19>)、[web/tests/task-execution.spec.ts:384](</Users/silas/workspace/planloom/web/tests/task-execution.spec.ts:384>)、[web/tests/tasks-http.spec.ts:280](</Users/silas/workspace/planloom/web/tests/tasks-http.spec.ts:280>)。
- 解析到的参数列表 `()`、`(detail)`、`(response)`。
- 检测器汇总 4 个文件中的 3 种签名。
- 原始检测 `'state' has 3 different signatures across 4 files`。
- 建议 核对列出位置的 `state` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `goal` 的签名不同

- 编号 `signature::tests/decisions.spec.ts::signature_variance::goal`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/decisions.spec.ts](</Users/silas/workspace/planloom/web/tests/decisions.spec.ts>)。
- 关联位置 [web/tests/decisions.spec.ts:144](</Users/silas/workspace/planloom/web/tests/decisions.spec.ts:144>)、[web/tests/goal-detail-browser.spec.ts:24](</Users/silas/workspace/planloom/web/tests/goal-detail-browser.spec.ts:24>)、[web/tests/goal-list-browser.spec.ts:208](</Users/silas/workspace/planloom/web/tests/goal-list-browser.spec.ts:208>)、[web/tests/rules-http.spec.ts:23](</Users/silas/workspace/planloom/web/tests/rules-http.spec.ts:23>)。
- 解析到的参数列表 `(item)`、`(key, name)`、`(name)`。
- 检测器汇总 4 个文件中的 3 种签名。
- 原始检测 `'goal' has 3 different signatures across 4 files`。
- 建议 核对列出位置的 `goal` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `rows` 的签名不同

- 编号 `signature::tests/decisions.spec.ts::signature_variance::rows`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/decisions.spec.ts](</Users/silas/workspace/planloom/web/tests/decisions.spec.ts>)。
- 关联位置 [web/tests/decisions.spec.ts:81](</Users/silas/workspace/planloom/web/tests/decisions.spec.ts:81>)、[web/tests/goal-deletion.spec.ts:100](</Users/silas/workspace/planloom/web/tests/goal-deletion.spec.ts:100>)、[web/tests/goal-tasks-browser.spec.ts:74](</Users/silas/workspace/planloom/web/tests/goal-tasks-browser.spec.ts:74>)、[web/tests/permanent-goal-task.spec.ts:110](</Users/silas/workspace/planloom/web/tests/permanent-goal-task.spec.ts:110>)。
- 解析到的参数列表 `()`、`(sql)`。
- 检测器汇总 4 个文件中的 2 种签名。
- 原始检测 `'rows' has 2 different signatures across 4 files`。
- 建议 核对列出位置的 `rows` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `result` 的签名不同

- 编号 `signature::tests/disposition.spec.ts::signature_variance::result`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/disposition.spec.ts](</Users/silas/workspace/planloom/web/tests/disposition.spec.ts>)。
- 关联位置 [web/tests/disposition.spec.ts:91](</Users/silas/workspace/planloom/web/tests/disposition.spec.ts:91>)、[web/tests/permanent-execution-deletion.spec.ts:20](</Users/silas/workspace/planloom/web/tests/permanent-execution-deletion.spec.ts:20>)、[web/tests/settings-visual.spec.ts:466](</Users/silas/workspace/planloom/web/tests/settings-visual.spec.ts:466>)。
- 解析到的参数列表 `(response)`、`(value)`。
- 检测器汇总 3 个文件中的 2 种签名。
- 原始检测 `'result' has 2 different signatures across 3 files`。
- 建议 核对列出位置的 `result` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `token` 的签名不同

- 编号 `signature::tests/draft-history.spec.ts::signature_variance::token`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/draft-history.spec.ts](</Users/silas/workspace/planloom/web/tests/draft-history.spec.ts>)。
- 关联位置 [web/tests/draft-history.spec.ts:17](</Users/silas/workspace/planloom/web/tests/draft-history.spec.ts:17>)、[web/tests/integrations.spec.ts:14](</Users/silas/workspace/planloom/web/tests/integrations.spec.ts:14>)、[web/tests/integrations.spec.ts:92](</Users/silas/workspace/planloom/web/tests/integrations.spec.ts:92>)、[web/tests/repetition-settings.spec.ts:8](</Users/silas/workspace/planloom/web/tests/repetition-settings.spec.ts:8>)。
- 解析到的参数列表 `()`、`(cookie)`。
- 检测器汇总 3 个文件中的 2 种签名。
- 原始检测 `'token' has 2 different signatures across 3 files`。
- 建议 核对列出位置的 `token` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `horizontalOverflow` 的签名不同

- 编号 `signature::tests/draft-task.spec.ts::signature_variance::horizontalOverflow`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/draft-task.spec.ts](</Users/silas/workspace/planloom/web/tests/draft-task.spec.ts>)。
- 关联位置 [web/tests/draft-task.spec.ts:292](</Users/silas/workspace/planloom/web/tests/draft-task.spec.ts:292>)、[web/tests/goal-tasks-browser.spec.ts:242](</Users/silas/workspace/planloom/web/tests/goal-tasks-browser.spec.ts:242>)、[web/tests/settings-sections.spec.ts:170](</Users/silas/workspace/planloom/web/tests/settings-sections.spec.ts:170>)、[web/tests/task-dependency-lock-browser.spec.ts:69](</Users/silas/workspace/planloom/web/tests/task-dependency-lock-browser.spec.ts:69>)、[web/tests/task-execution.spec.ts:219](</Users/silas/workspace/planloom/web/tests/task-execution.spec.ts:219>)。
- 解析到的参数列表 `()`、`(page)`。
- 检测器汇总 5 个文件中的 2 种签名。
- 原始检测 `'horizontalOverflow' has 2 different signatures across 5 files`。
- 建议 核对列出位置的 `horizontalOverflow` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `response` 的签名不同

- 编号 `signature::tests/draft-versions-visual.spec.ts::signature_variance::response`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/draft-versions-visual.spec.ts](</Users/silas/workspace/planloom/web/tests/draft-versions-visual.spec.ts>)。
- 关联位置 [web/tests/draft-versions-visual.spec.ts:134](</Users/silas/workspace/planloom/web/tests/draft-versions-visual.spec.ts:134>)、[web/tests/runtime-settings.spec.ts:120](</Users/silas/workspace/planloom/web/tests/runtime-settings.spec.ts:120>)、[web/tests/schedule-visual.spec.ts:55](</Users/silas/workspace/planloom/web/tests/schedule-visual.spec.ts:55>)、[web/tests/schedule-visual.spec.ts:82](</Users/silas/workspace/planloom/web/tests/schedule-visual.spec.ts:82>)、[web/tests/settings-visual.spec.ts:261](</Users/silas/workspace/planloom/web/tests/settings-visual.spec.ts:261>)。
- 解析到的参数列表 `(candidate)`、`(response)`、`(result)`。
- 检测器汇总 4 个文件中的 3 种签名。
- 原始检测 `'response' has 3 different signatures across 4 files`。
- 建议 核对列出位置的 `response` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `summary` 的签名不同

- 编号 `signature::tests/goal-archive-browser.spec.ts::signature_variance::summary`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/goal-archive-browser.spec.ts](</Users/silas/workspace/planloom/web/tests/goal-archive-browser.spec.ts>)。
- 关联位置 [web/tests/goal-archive-browser.spec.ts:34](</Users/silas/workspace/planloom/web/tests/goal-archive-browser.spec.ts:34>)、[web/tests/goal-lifecycle-http.spec.ts:104](</Users/silas/workspace/planloom/web/tests/goal-lifecycle-http.spec.ts:104>)、[web/tests/outcome-evidence-http.spec.ts:21](</Users/silas/workspace/planloom/web/tests/outcome-evidence-http.spec.ts:21>)、[web/tests/pending-change-http.spec.ts:16](</Users/silas/workspace/planloom/web/tests/pending-change-http.spec.ts:16>)。
- 解析到的参数列表 `()`、`(response)`。
- 检测器汇总 4 个文件中的 2 种签名。
- 原始检测 `'summary' has 2 different signatures across 4 files`。
- 建议 核对列出位置的 `summary` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `preview` 的签名不同

- 编号 `signature::tests/goal-deletion.spec.ts::signature_variance::preview`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/goal-deletion.spec.ts](</Users/silas/workspace/planloom/web/tests/goal-deletion.spec.ts>)。
- 关联位置 [web/tests/goal-deletion.spec.ts:43](</Users/silas/workspace/planloom/web/tests/goal-deletion.spec.ts:43>)、[web/tests/goal-deletion.spec.ts:192](</Users/silas/workspace/planloom/web/tests/goal-deletion.spec.ts:192>)、[web/tests/goal-deletion.spec.ts:271](</Users/silas/workspace/planloom/web/tests/goal-deletion.spec.ts:271>)、[web/tests/goal-lifecycle-http.spec.ts:223](</Users/silas/workspace/planloom/web/tests/goal-lifecycle-http.spec.ts:223>)、[web/tests/goal-soft-deletion-history.spec.ts:35](</Users/silas/workspace/planloom/web/tests/goal-soft-deletion-history.spec.ts:35>)、[web/tests/permanent-goal-task.spec.ts:45](</Users/silas/workspace/planloom/web/tests/permanent-goal-task.spec.ts:45>)、[web/tests/unplanned-deletion.spec.ts:29](</Users/silas/workspace/planloom/web/tests/unplanned-deletion.spec.ts:29>)。
- 解析到的参数列表 `()`、`(path)`、`(path, action, version)`。
- 检测器汇总 5 个文件中的 3 种签名。
- 原始检测 `'preview' has 3 different signatures across 5 files`。
- 建议 核对列出位置的 `preview` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `summarize` 的签名不同

- 编号 `signature::tests/goal-edit-http.spec.ts::signature_variance::summarize`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/goal-edit-http.spec.ts](</Users/silas/workspace/planloom/web/tests/goal-edit-http.spec.ts>)。
- 关联位置 [web/tests/goal-edit-http.spec.ts:21](</Users/silas/workspace/planloom/web/tests/goal-edit-http.spec.ts:21>)、[web/tests/integrations.spec.ts:98](</Users/silas/workspace/planloom/web/tests/integrations.spec.ts:98>)、[web/tests/schedule-visual.spec.ts:299](</Users/silas/workspace/planloom/web/tests/schedule-visual.spec.ts:299>)、[web/tests/settings-schedule.spec.ts:352](</Users/silas/workspace/planloom/web/tests/settings-schedule.spec.ts:352>)、[web/tests/sidebar-wheel.ts:42](</Users/silas/workspace/planloom/web/tests/sidebar-wheel.ts:42>)。
- 解析到的参数列表 `()`、`(response)`、`(results)`、`(slot)`。
- 检测器汇总 5 个文件中的 4 种签名。
- 原始检测 `'summarize' has 4 different signatures across 5 files`。
- 建议 核对列出位置的 `summarize` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `create` 的签名不同

- 编号 `signature::tests/goal-lifecycle-http.spec.ts::signature_variance::create`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/goal-lifecycle-http.spec.ts](</Users/silas/workspace/planloom/web/tests/goal-lifecycle-http.spec.ts>)。
- 关联位置 [web/tests/goal-lifecycle-http.spec.ts:198](</Users/silas/workspace/planloom/web/tests/goal-lifecycle-http.spec.ts:198>)、[web/tests/goals-visual.spec.ts:11](</Users/silas/workspace/planloom/web/tests/goals-visual.spec.ts:11>)、[web/tests/rules-browser.spec.ts:70](</Users/silas/workspace/planloom/web/tests/rules-browser.spec.ts:70>)、[web/tests/rules-http.spec.ts:205](</Users/silas/workspace/planloom/web/tests/rules-http.spec.ts:205>)、[web/tests/tasks-http.spec.ts:248](</Users/silas/workspace/planloom/web/tests/tasks-http.spec.ts:248>)。
- 解析到的参数列表 `(key, body, goalIds)`、`(key, body, goalIds, supersedesPendingChangeId)`、`(key, data)`、`(key, input)`、`(path, input)`。
- 检测器汇总 5 个文件中的 5 种签名。
- 原始检测 `'create' has 5 different signatures across 5 files`。
- 建议 核对列出位置的 `create` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `detail` 的签名不同

- 编号 `signature::tests/goal-lifecycle-http.spec.ts::signature_variance::detail`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/goal-lifecycle-http.spec.ts](</Users/silas/workspace/planloom/web/tests/goal-lifecycle-http.spec.ts>)。
- 关联位置 [web/tests/goal-lifecycle-http.spec.ts:290](</Users/silas/workspace/planloom/web/tests/goal-lifecycle-http.spec.ts:290>)、[web/tests/outcome-evidence-http.spec.ts:36](</Users/silas/workspace/planloom/web/tests/outcome-evidence-http.spec.ts:36>)、[web/tests/task-execution.spec.ts:266](</Users/silas/workspace/planloom/web/tests/task-execution.spec.ts:266>)。
- 解析到的参数列表 `()`、`(id)`、`(response)`。
- 检测器汇总 3 个文件中的 3 种签名。
- 原始检测 `'detail' has 3 different signatures across 3 files`。
- 建议 核对列出位置的 `detail` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `send` 的签名不同

- 编号 `signature::tests/goal-lifecycle-http.spec.ts::signature_variance::send`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/goal-lifecycle-http.spec.ts](</Users/silas/workspace/planloom/web/tests/goal-lifecycle-http.spec.ts>)。
- 关联位置 [web/tests/goal-lifecycle-http.spec.ts:12](</Users/silas/workspace/planloom/web/tests/goal-lifecycle-http.spec.ts:12>)、[web/tests/pending-change-http.spec.ts:10](</Users/silas/workspace/planloom/web/tests/pending-change-http.spec.ts:10>)、[web/tests/rules-browser.spec.ts:64](</Users/silas/workspace/planloom/web/tests/rules-browser.spec.ts:64>)、[web/tests/rules-http.spec.ts:11](</Users/silas/workspace/planloom/web/tests/rules-http.spec.ts:11>)、[web/tests/rules-visual.spec.ts:17](</Users/silas/workspace/planloom/web/tests/rules-visual.spec.ts:17>)。
- 解析到的参数列表 `(method, path, data, headers, key)`、`(method, path, key, data, headers)`、`(path, key, data)`。
- 检测器汇总 5 个文件中的 3 种签名。
- 原始检测 `'send' has 3 different signatures across 5 files`。
- 建议 核对列出位置的 `send` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

### 同名函数 `focused` 的签名不同

- 编号 `signature::tests/integration-claude.spec.ts::signature_variance::focused`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/tests/integration-claude.spec.ts](</Users/silas/workspace/planloom/web/tests/integration-claude.spec.ts>)。
- 关联位置 [web/tests/integration-claude.spec.ts:118](</Users/silas/workspace/planloom/web/tests/integration-claude.spec.ts:118>)、[web/tests/rules-browser.spec.ts:28](</Users/silas/workspace/planloom/web/tests/rules-browser.spec.ts:28>)、[web/tests/schedule-visual.spec.ts:327](</Users/silas/workspace/planloom/web/tests/schedule-visual.spec.ts:327>)、[web/tests/tasks-browser.spec.ts:305](</Users/silas/workspace/planloom/web/tests/tasks-browser.spec.ts:305>)。
- 解析到的参数列表 `()`、`(button)`。
- 检测器汇总 4 个文件中的 2 种签名。
- 原始检测 `'focused' has 2 different signatures across 4 files`。
- 建议 核对列出位置的 `focused` 是否实现同一业务协议。同协议统一输入语义或参数名称，独立模块的同名成员可保留。

## 单一调用方（6 条）

### 单一调用方

- 编号 `single_use::src/components/ui/switch.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/components/ui/switch.tsx](</Users/silas/workspace/planloom/web/src/components/ui/switch.tsx>)。
- 关联位置 [web/src/features/schedule/components/PreferenceFields.tsx](</Users/silas/workspace/planloom/web/src/features/schedule/components/PreferenceFields.tsx>)。
- 静态图只识别到 src/features/schedule/components/PreferenceFields.tsx。
- 原始检测 `Single-use (30 LOC): only imported by src/features/schedule/components/PreferenceFields.tsx`。
- 建议 核对模块是否封装独立领域职责。边界有明确职责时可保留，仅将强耦合且没有独立用途的实现与调用方就近组织。

### 单一调用方

- 编号 `single_use::src/features/dayplan/pages/CurrentDayPage.tsx`。核对状态 **符合结构约定**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/dayplan/pages/CurrentDayPage.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/CurrentDayPage.tsx>)。
- 关联位置 [web/src/routes/day.index.tsx](</Users/silas/workspace/planloom/web/src/routes/day.index.tsx>)。
- 静态图只识别到 src/routes/day.index.tsx。
- 原始检测 `Single-use (23 LOC): only imported by src/routes/day.index.tsx`。
- 建议 保留薄路由与 feature 页面分工。

### 单一调用方

- 编号 `single_use::src/features/goal/pages/GoalListPage.tsx`。核对状态 **符合结构约定**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/pages/GoalListPage.tsx](</Users/silas/workspace/planloom/web/src/features/goal/pages/GoalListPage.tsx>)。
- 关联位置 [web/src/routes/goals.index.tsx](</Users/silas/workspace/planloom/web/src/routes/goals.index.tsx>)。
- 静态图只识别到 src/routes/goals.index.tsx。
- 原始检测 `Single-use (252 LOC): only imported by src/routes/goals.index.tsx`。
- 建议 保留薄路由与 feature 页面分工。

### 单一调用方

- 编号 `single_use::src/features/settings/pages/SettingsPage.tsx`。核对状态 **符合结构约定**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/settings/pages/SettingsPage.tsx](</Users/silas/workspace/planloom/web/src/features/settings/pages/SettingsPage.tsx>)。
- 关联位置 [web/src/routes/settings.tsx](</Users/silas/workspace/planloom/web/src/routes/settings.tsx>)。
- 静态图只识别到 src/routes/settings.tsx。
- 原始检测 `Single-use (210 LOC): only imported by src/routes/settings.tsx`。
- 建议 保留薄路由与 feature 页面分工。

### 单一调用方

- 编号 `single_use::src/features/stats/pages/StatsPage.tsx`。核对状态 **符合结构约定**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/stats/pages/StatsPage.tsx](</Users/silas/workspace/planloom/web/src/features/stats/pages/StatsPage.tsx>)。
- 关联位置 [web/src/routes/stats.tsx](</Users/silas/workspace/planloom/web/src/routes/stats.tsx>)。
- 静态图只识别到 src/routes/stats.tsx。
- 原始检测 `Single-use (258 LOC): only imported by src/routes/stats.tsx`。
- 建议 保留薄路由与 feature 页面分工。

### 单一调用方

- 编号 `single_use::src/layouts/MainLayout.tsx`。核对状态 **符合结构约定**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/layouts/MainLayout.tsx](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx>)。
- 关联位置 [web/src/routes/__root.tsx](</Users/silas/workspace/planloom/web/src/routes/__root.tsx>)。
- 静态图只识别到 src/routes/__root.tsx。
- 原始检测 `Single-use (247 LOC): only imported by src/routes/__root.tsx`。
- 建议 保留薄路由与 feature 页面分工。

## 代码异味（175 条）

### 分支较多

- 编号 `smells::src/components/common/DesignFeedback.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/components/common/DesignFeedback.tsx:31](</Users/silas/workspace/planloom/web/src/components/common/DesignFeedback.tsx:31>)。
- 源码证据 `export function DesignAlert(props: DesignAlertProps) {` [web/src/components/common/DesignFeedback.tsx:31](</Users/silas/workspace/planloom/web/src/components/common/DesignFeedback.tsx:31>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 闭包嵌套较深

- 编号 `smells::src/components/common/DesignFeedback.tsx::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/components/common/DesignFeedback.tsx:31](</Users/silas/workspace/planloom/web/src/components/common/DesignFeedback.tsx:31>)。
- 源码证据 `export function DesignAlert(props: DesignAlertProps) {` [web/src/components/common/DesignFeedback.tsx:31](</Users/silas/workspace/planloom/web/src/components/common/DesignFeedback.tsx:31>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 分支较多

- 编号 `smells::src/features/audit/components/history-display.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/audit/components/history-display.ts:90](</Users/silas/workspace/planloom/web/src/features/audit/components/history-display.ts:90>)。
- 源码证据 `function valueText(value: HistoryFieldValue \| null): string {` [web/src/features/audit/components/history-display.ts:90](</Users/silas/workspace/planloom/web/src/features/audit/components/history-display.ts:90>)；`export function historyChangeText(change: HistoryEntry['changes'][number], operation: string) {` [web/src/features/audit/components/history-display.ts:140](</Users/silas/workspace/planloom/web/src/features/audit/components/history-display.ts:140>)。
- 原始检测 `2x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### switch 缺少默认分支

- 编号 `smells::src/features/audit/components/history-display.ts::switch_no_default`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/audit/components/history-display.ts:92](</Users/silas/workspace/planloom/web/src/features/audit/components/history-display.ts:92>)。
- 源码证据 `switch (value.type) {` [web/src/features/audit/components/history-display.ts:92](</Users/silas/workspace/planloom/web/src/features/audit/components/history-display.ts:92>)。
- 原始检测 `1x Switch without default case`。
- 建议 先核对判别联合的穷尽性。联合类型可添加编译期穷尽性检查，外部输入需要显式处理未知值。

### 分支较多

- 编号 `smells::src/features/dayplan/components/DayDialog.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/dayplan/components/DayDialog.tsx:42](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayDialog.tsx:42>)。
- 源码证据 `function inputName(path: PropertyKey[]): DayFieldName \| undefined {` [web/src/features/dayplan/components/DayDialog.tsx:42](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayDialog.tsx:42>)；`async function submit(input: DayFields) {` [web/src/features/dayplan/components/DayDialog.tsx:217](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayDialog.tsx:217>)。
- 原始检测 `2x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 数字字面量缺少业务语义

- 编号 `smells::src/features/dayplan/components/DayFrame.tsx::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/dayplan/components/DayFrame.tsx:60](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayFrame.tsx:60>)。
- 源码证据 `const hours = Math.floor(seconds / 3600);` [web/src/features/dayplan/components/DayFrame.tsx:60](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayFrame.tsx:60>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 分支较多

- 编号 `smells::src/features/dayplan/components/ExceptionEditor.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/dayplan/components/ExceptionEditor.tsx:30](</Users/silas/workspace/planloom/web/src/features/dayplan/components/ExceptionEditor.tsx:30>)。
- 源码证据 `export function ExceptionEditor(props: ExceptionEditorProps) {` [web/src/features/dayplan/components/ExceptionEditor.tsx:30](</Users/silas/workspace/planloom/web/src/features/dayplan/components/ExceptionEditor.tsx:30>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### switch 缺少默认分支

- 编号 `smells::src/features/dayplan/components/ExceptionEditor.tsx::switch_no_default`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/dayplan/components/ExceptionEditor.tsx:98](</Users/silas/workspace/planloom/web/src/features/dayplan/components/ExceptionEditor.tsx:98>)。
- 源码证据 `switch (change.kind) {` [web/src/features/dayplan/components/ExceptionEditor.tsx:98](</Users/silas/workspace/planloom/web/src/features/dayplan/components/ExceptionEditor.tsx:98>)。
- 原始检测 `1x Switch without default case`。
- 建议 先核对判别联合的穷尽性。联合类型可添加编译期穷尽性检查，外部输入需要显式处理未知值。

### 分支较多

- 编号 `smells::src/features/dayplan/components/OrderedDayTimeline.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/dayplan/components/OrderedDayTimeline.tsx:62](</Users/silas/workspace/planloom/web/src/features/dayplan/components/OrderedDayTimeline.tsx:62>)。
- 源码证据 `export function dayTimelineEntries(items: DayPlanItemVO[], schedule: ScheduleTrackSegmentVO[], free: FreeSlotVO[],` [web/src/features/dayplan/components/OrderedDayTimeline.tsx:62](</Users/silas/workspace/planloom/web/src/features/dayplan/components/OrderedDayTimeline.tsx:62>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 大型 CSS 文件

- 编号 `smells::src/features/dayplan/components/day-plan-header.css::css_monolith`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/dayplan/components/day-plan-header.css:1](</Users/silas/workspace/planloom/web/src/features/dayplan/components/day-plan-header.css:1>)。
- 源码证据 `.day-plan-header,` [web/src/features/dayplan/components/day-plan-header.css:1](</Users/silas/workspace/planloom/web/src/features/dayplan/components/day-plan-header.css:1>)。
- 原始检测 `1x Large stylesheet file (300+ LOC)`。
- 建议 按选择器的页面或组件归属梳理规则，把可独立加载的样式迁移至对应组件，保留顺序、断点和优先级，并比较页面快照。

### 大型 CSS 文件

- 编号 `smells::src/features/dayplan/components/day.css::css_monolith`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/dayplan/components/day.css:1](</Users/silas/workspace/planloom/web/src/features/dayplan/components/day.css:1>)。
- 源码证据 `.day-page { max-width: 1600px; margin-inline: auto; display: grid; gap: 16px; }` [web/src/features/dayplan/components/day.css:1](</Users/silas/workspace/planloom/web/src/features/dayplan/components/day.css:1>)。
- 原始检测 `1x Large stylesheet file (300+ LOC)`。
- 建议 按选择器的页面或组件归属梳理规则，把可独立加载的样式迁移至对应组件，保留顺序、断点和优先级，并比较页面快照。

### 大型 CSS 文件

- 编号 `smells::src/features/dayplan/components/ordered-day.css::css_monolith`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/dayplan/components/ordered-day.css:1](</Users/silas/workspace/planloom/web/src/features/dayplan/components/ordered-day.css:1>)。
- 源码证据 `.day-formal-page .day-view-actions {` [web/src/features/dayplan/components/ordered-day.css:1](</Users/silas/workspace/planloom/web/src/features/dayplan/components/ordered-day.css:1>)。
- 原始检测 `1x Large stylesheet file (300+ LOC)`。
- 建议 按选择器的页面或组件归属梳理规则，把可独立加载的样式迁移至对应组件，保留顺序、断点和优先级，并比较页面快照。

### 分支较多

- 编号 `smells::src/features/dayplan/hooks/useDayTaskReturn.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/dayplan/hooks/useDayTaskReturn.ts:6](</Users/silas/workspace/planloom/web/src/features/dayplan/hooks/useDayTaskReturn.ts:6>)。
- 源码证据 `export function useDayTaskReturn(ready: boolean, heading: RefObject<HTMLHeadingElement \| null>) {` [web/src/features/dayplan/hooks/useDayTaskReturn.ts:6](</Users/silas/workspace/planloom/web/src/features/dayplan/hooks/useDayTaskReturn.ts:6>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 闭包嵌套较深

- 编号 `smells::src/features/dayplan/hooks/useDayTaskReturn.ts::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/dayplan/hooks/useDayTaskReturn.ts:6](</Users/silas/workspace/planloom/web/src/features/dayplan/hooks/useDayTaskReturn.ts:6>)。
- 源码证据 `export function useDayTaskReturn(ready: boolean, heading: RefObject<HTMLHeadingElement \| null>) {` [web/src/features/dayplan/hooks/useDayTaskReturn.ts:6](</Users/silas/workspace/planloom/web/src/features/dayplan/hooks/useDayTaskReturn.ts:6>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 异步函数体缺少显式 await

- 编号 `smells::src/features/dayplan/pages/DayDraftPage.tsx::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/dayplan/pages/DayDraftPage.tsx:145](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayDraftPage.tsx:145>)。
- 源码证据 `async function verifyPublication(result: { businessDate: string; publishedAt: string }) {` [web/src/features/dayplan/pages/DayDraftPage.tsx:145](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayDraftPage.tsx:145>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 分支较多

- 编号 `smells::src/features/dayplan/pages/DayDraftPage.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/dayplan/pages/DayDraftPage.tsx:99](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayDraftPage.tsx:99>)。
- 源码证据 `function edit(item?: DraftItemVO, freeSlot?: FreeSlotVO) {` [web/src/features/dayplan/pages/DayDraftPage.tsx:99](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayDraftPage.tsx:99>)；`function decide(publish: boolean) {` [web/src/features/dayplan/pages/DayDraftPage.tsx:136](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayDraftPage.tsx:136>)。
- 原始检测 `2x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 闭包嵌套较深

- 编号 `smells::src/features/dayplan/pages/DayDraftPage.tsx::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/dayplan/pages/DayDraftPage.tsx:136](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayDraftPage.tsx:136>)。
- 源码证据 `function decide(publish: boolean) {` [web/src/features/dayplan/pages/DayDraftPage.tsx:136](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayDraftPage.tsx:136>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 分支较多

- 编号 `smells::src/features/dayplan/pages/DayPlanPage.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/dayplan/pages/DayPlanPage.tsx:285](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayPlanPage.tsx:285>)。
- 源码证据 `function planEdit(item?: DayPlanItemVO, freeSlot?: FreeSlotVO) {` [web/src/features/dayplan/pages/DayPlanPage.tsx:285](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayPlanPage.tsx:285>)；`function renderPlanItem(item: DayPlanItemVO) {` [web/src/features/dayplan/pages/DayPlanPage.tsx:438](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayPlanPage.tsx:438>)；`function renderScheduleCard(entry: ScheduleEntry) {` [web/src/features/dayplan/pages/DayPlanPage.tsx:469](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayPlanPage.tsx:469>)。
- 原始检测 `3x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 闭包嵌套较深

- 编号 `smells::src/features/dayplan/pages/DayPlanPage.tsx::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/dayplan/pages/DayPlanPage.tsx:285](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayPlanPage.tsx:285>)。
- 源码证据 `function planEdit(item?: DayPlanItemVO, freeSlot?: FreeSlotVO) {` [web/src/features/dayplan/pages/DayPlanPage.tsx:285](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayPlanPage.tsx:285>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 分支较多

- 编号 `smells::src/features/decision/components/DecisionSection.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/decision/components/DecisionSection.tsx:69](</Users/silas/workspace/planloom/web/src/features/decision/components/DecisionSection.tsx:69>)。
- 源码证据 `export function DecisionSection() {` [web/src/features/decision/components/DecisionSection.tsx:69](</Users/silas/workspace/planloom/web/src/features/decision/components/DecisionSection.tsx:69>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 闭包嵌套较深

- 编号 `smells::src/features/decision/components/DecisionSection.tsx::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/decision/components/DecisionSection.tsx:69](</Users/silas/workspace/planloom/web/src/features/decision/components/DecisionSection.tsx:69>)。
- 源码证据 `export function DecisionSection() {` [web/src/features/decision/components/DecisionSection.tsx:69](</Users/silas/workspace/planloom/web/src/features/decision/components/DecisionSection.tsx:69>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 分支较多

- 编号 `smells::src/features/execution/components/ExecutionDetails.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/execution/components/ExecutionDetails.tsx:357](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:357>)。
- 源码证据 `function start() {` [web/src/features/execution/components/ExecutionDetails.tsx:357](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:357>)；`function reviewPassForm(undo = false) {` [web/src/features/execution/components/ExecutionDetails.tsx:649](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:649>)；`function editActivity() {` [web/src/features/execution/components/ExecutionDetails.tsx:689](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:689>)；`function editExecution() {` [web/src/features/execution/components/ExecutionDetails.tsx:747](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:747>)；`function segmentEdit(segment?: ExecutionSegmentVO, segmentZone = zone) {` [web/src/features/execution/components/ExecutionDetails.tsx:788](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:788>)。
- 原始检测 `5x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 数字字面量缺少业务语义

- 编号 `smells::src/features/execution/components/ExecutionDetails.tsx::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/execution/components/ExecutionDetails.tsx:408](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:408>)。
- 源码证据 `? (Date.parse(schedule.range.endAt) - Date.parse(schedule.range.startAt)) / 1000 : (item?.plannedMinutes ?? 0) * 60;` [web/src/features/execution/components/ExecutionDetails.tsx:408](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:408>)；`const elapsed = recordedSeconds + Math.max(0, Math.floor((now - Date.parse(startedAt)) / 1000));` [web/src/features/execution/components/ExecutionDetails.tsx:435](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:435>)；`const duration = displayDuration((Date.parse(segment.endedAt) - Date.parse(segment.startedAt)) / 1000);` [web/src/features/execution/components/ExecutionDetails.tsx:846](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:846>)；`(new Date(segment.endedAt).getTime() - new Date(segment.startedAt).getTime()) / 1000,` [web/src/features/execution/components/ExecutionDetails.tsx:1024](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:1024>)。
- 原始检测 `4x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 闭包嵌套较深

- 编号 `smells::src/features/execution/components/ExecutionDetails.tsx::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/execution/components/ExecutionDetails.tsx:689](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:689>)。
- 源码证据 `function editActivity() {` [web/src/features/execution/components/ExecutionDetails.tsx:689](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:689>)；`function editExecution() {` [web/src/features/execution/components/ExecutionDetails.tsx:747](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:747>)；`function segmentEdit(segment?: ExecutionSegmentVO, segmentZone = zone) {` [web/src/features/execution/components/ExecutionDetails.tsx:788](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:788>)。
- 原始检测 `3x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 使用非空断言

- 编号 `smells::src/features/execution/components/ExecutionDetails.tsx::non_null_assert`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/execution/components/ExecutionDetails.tsx:519](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:519>)。
- 源码证据 `return children(differentDate ? day.data!.day.zoneId : zone, differentDate ? segment.businessDate : undefined);` [web/src/features/execution/components/ExecutionDetails.tsx:519](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:519>)；`const id = item?.planItemId ?? activity!.unplannedActivityId;` [web/src/features/execution/components/ExecutionDetails.tsx:565](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:565>)；`const ownerName = item?.title ?? activity!.name;` [web/src/features/execution/components/ExecutionDetails.tsx:566](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:566>)；`const activityTag = item?.activityTag ?? activity!.activityTag;` [web/src/features/execution/components/ExecutionDetails.tsx:610](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:610>)。
- 原始检测 `4x Non-null assertions (!.)`。
- 建议 追踪此值来自数据、DOM 或夹具的哪一层。无可靠先验时在边界校验，已有不变量时用显式收窄让类型系统识别。

### 分支较多

- 编号 `smells::src/features/execution/hooks/useExecutionCommands.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/execution/hooks/useExecutionCommands.ts:21](</Users/silas/workspace/planloom/web/src/features/execution/hooks/useExecutionCommands.ts:21>)。
- 源码证据 `export function useExecutionCommands(` [web/src/features/execution/hooks/useExecutionCommands.ts:21](</Users/silas/workspace/planloom/web/src/features/execution/hooks/useExecutionCommands.ts:21>)；`async function run(form: DayForm) {` [web/src/features/execution/hooks/useExecutionCommands.ts:93](</Users/silas/workspace/planloom/web/src/features/execution/hooks/useExecutionCommands.ts:93>)。
- 原始检测 `2x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 函数超过长度阈值

- 编号 `smells::src/features/execution/hooks/useExecutionCommands.ts::monster_function`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `medium`。
- 涉及 [web/src/features/execution/hooks/useExecutionCommands.ts:21](</Users/silas/workspace/planloom/web/src/features/execution/hooks/useExecutionCommands.ts:21>)。
- 源码证据 `export function useExecutionCommands(` [web/src/features/execution/hooks/useExecutionCommands.ts:21](</Users/silas/workspace/planloom/web/src/features/execution/hooks/useExecutionCommands.ts:21>)。
- 原始检测 `1x Monster function (>150 LOC)`。
- 建议 按准备数据、执行操作与生成结果分离可独立验证的阶段，保留原入口和异步顺序。

### 闭包嵌套较深

- 编号 `smells::src/features/execution/hooks/useExecutionCommands.ts::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/execution/hooks/useExecutionCommands.ts:21](</Users/silas/workspace/planloom/web/src/features/execution/hooks/useExecutionCommands.ts:21>)。
- 源码证据 `export function useExecutionCommands(` [web/src/features/execution/hooks/useExecutionCommands.ts:21](</Users/silas/workspace/planloom/web/src/features/execution/hooks/useExecutionCommands.ts:21>)；`async function run(form: DayForm) {` [web/src/features/execution/hooks/useExecutionCommands.ts:93](</Users/silas/workspace/planloom/web/src/features/execution/hooks/useExecutionCommands.ts:93>)。
- 原始检测 `2x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 异步函数体缺少显式 await

- 编号 `smells::src/features/goal/api/archive.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/api/archive.ts:115](</Users/silas/workspace/planloom/web/src/features/goal/api/archive.ts:115>)。
- 源码证据 `async function reconcile(entry: Extract<ArchiveEntry, { stage: 'conflict' \| 'refreshing' }>) {` [web/src/features/goal/api/archive.ts:115](</Users/silas/workspace/planloom/web/src/features/goal/api/archive.ts:115>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 分支较多

- 编号 `smells::src/features/goal/api/archive.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/api/archive.ts:33](</Users/silas/workspace/planloom/web/src/features/goal/api/archive.ts:33>)。
- 源码证据 `export function useGoalArchive() {` [web/src/features/goal/api/archive.ts:33](</Users/silas/workspace/planloom/web/src/features/goal/api/archive.ts:33>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 函数超过长度阈值

- 编号 `smells::src/features/goal/api/archive.ts::monster_function`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `medium`。
- 涉及 [web/src/features/goal/api/archive.ts:33](</Users/silas/workspace/planloom/web/src/features/goal/api/archive.ts:33>)。
- 源码证据 `export function useGoalArchive() {` [web/src/features/goal/api/archive.ts:33](</Users/silas/workspace/planloom/web/src/features/goal/api/archive.ts:33>)。
- 原始检测 `1x Monster function (>150 LOC)`。
- 建议 按准备数据、执行操作与生成结果分离可独立验证的阶段，保留原入口和异步顺序。

### 闭包嵌套较深

- 编号 `smells::src/features/goal/api/archive.ts::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/api/archive.ts:33](</Users/silas/workspace/planloom/web/src/features/goal/api/archive.ts:33>)。
- 源码证据 `export function useGoalArchive() {` [web/src/features/goal/api/archive.ts:33](</Users/silas/workspace/planloom/web/src/features/goal/api/archive.ts:33>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 分支较多

- 编号 `smells::src/features/goal/api/goals.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/api/goals.ts:22](</Users/silas/workspace/planloom/web/src/features/goal/api/goals.ts:22>)。
- 源码证据 `export function goalSearch(search: Record<string, unknown>): GoalSearch {` [web/src/features/goal/api/goals.ts:22](</Users/silas/workspace/planloom/web/src/features/goal/api/goals.ts:22>)；`export function useSaveGoalEdit(goalId: string) {` [web/src/features/goal/api/goals.ts:143](</Users/silas/workspace/planloom/web/src/features/goal/api/goals.ts:143>)；`async function save(target: GoalEditTarget, values: Record<string, unknown>, headers: HeadersInit) {` [web/src/features/goal/api/goals.ts:147](</Users/silas/workspace/planloom/web/src/features/goal/api/goals.ts:147>)。
- 原始检测 `3x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 闭包嵌套较深

- 编号 `smells::src/features/goal/api/goals.ts::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/api/goals.ts:143](</Users/silas/workspace/planloom/web/src/features/goal/api/goals.ts:143>)。
- 源码证据 `export function useSaveGoalEdit(goalId: string) {` [web/src/features/goal/api/goals.ts:143](</Users/silas/workspace/planloom/web/src/features/goal/api/goals.ts:143>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### switch 缺少默认分支

- 编号 `smells::src/features/goal/api/goals.ts::switch_no_default`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/goal/api/goals.ts:154](</Users/silas/workspace/planloom/web/src/features/goal/api/goals.ts:154>)。
- 源码证据 `switch (target.kind) {` [web/src/features/goal/api/goals.ts:154](</Users/silas/workspace/planloom/web/src/features/goal/api/goals.ts:154>)。
- 原始检测 `1x Switch without default case`。
- 建议 先核对判别联合的穷尽性。联合类型可添加编译期穷尽性检查，外部输入需要显式处理未知值。

### 闭包嵌套较深

- 编号 `smells::src/features/goal/api/lifecycle.ts::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/api/lifecycle.ts:10](</Users/silas/workspace/planloom/web/src/features/goal/api/lifecycle.ts:10>)。
- 源码证据 `export function useGoalLifecycle(goalId: string) {` [web/src/features/goal/api/lifecycle.ts:10](</Users/silas/workspace/planloom/web/src/features/goal/api/lifecycle.ts:10>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 异步函数体缺少显式 await

- 编号 `smells::src/features/goal/api/outcome-evidence.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/api/outcome-evidence.ts:18](</Users/silas/workspace/planloom/web/src/features/goal/api/outcome-evidence.ts:18>)。
- 源码证据 `async function write(path: string, method: 'PUT' \| 'POST', json: EvidenceInput \| { baseVersion: number }, headers: HeadersInit) {` [web/src/features/goal/api/outcome-evidence.ts:18](</Users/silas/workspace/planloom/web/src/features/goal/api/outcome-evidence.ts:18>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 分支较多

- 编号 `smells::src/features/goal/api/route-deletion.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/api/route-deletion.ts:45](</Users/silas/workspace/planloom/web/src/features/goal/api/route-deletion.ts:45>)。
- 源码证据 `export function useRouteDeletion(goalId?: string) {` [web/src/features/goal/api/route-deletion.ts:45](</Users/silas/workspace/planloom/web/src/features/goal/api/route-deletion.ts:45>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 闭包嵌套较深

- 编号 `smells::src/features/goal/api/route-deletion.ts::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/api/route-deletion.ts:45](</Users/silas/workspace/planloom/web/src/features/goal/api/route-deletion.ts:45>)。
- 源码证据 `export function useRouteDeletion(goalId?: string) {` [web/src/features/goal/api/route-deletion.ts:45](</Users/silas/workspace/planloom/web/src/features/goal/api/route-deletion.ts:45>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 分支较多

- 编号 `smells::src/features/goal/components/GoalArchiveAction.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/components/GoalArchiveAction.tsx:18](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalArchiveAction.tsx:18>)。
- 源码证据 `function useArchiveFocus(entries: GoalArchive['entries']) {` [web/src/features/goal/components/GoalArchiveAction.tsx:18](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalArchiveAction.tsx:18>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 闭包嵌套较深

- 编号 `smells::src/features/goal/components/GoalArchiveAction.tsx::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/components/GoalArchiveAction.tsx:18](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalArchiveAction.tsx:18>)。
- 源码证据 `function useArchiveFocus(entries: GoalArchive['entries']) {` [web/src/features/goal/components/GoalArchiveAction.tsx:18](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalArchiveAction.tsx:18>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 分支较多

- 编号 `smells::src/features/goal/components/GoalEditDialog.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/components/GoalEditDialog.tsx:240](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalEditDialog.tsx:240>)。
- 源码证据 `async function saveEdit(attempt: EditAttempt) {` [web/src/features/goal/components/GoalEditDialog.tsx:240](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalEditDialog.tsx:240>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 分支较多

- 编号 `smells::src/features/goal/components/GoalLifecycleActions.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/components/GoalLifecycleActions.tsx:79](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalLifecycleActions.tsx:79>)。
- 源码证据 `async function confirm() {` [web/src/features/goal/components/GoalLifecycleActions.tsx:79](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalLifecycleActions.tsx:79>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 分支较多

- 编号 `smells::src/features/goal/components/GoalPendingChanges.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/components/GoalPendingChanges.tsx:337](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalPendingChanges.tsx:337>)。
- 源码证据 `function routeEditText(edit: RouteEditPreview) {` [web/src/features/goal/components/GoalPendingChanges.tsx:337](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalPendingChanges.tsx:337>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### switch 缺少默认分支

- 编号 `smells::src/features/goal/components/GoalPendingChanges.tsx::switch_no_default`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/goal/components/GoalPendingChanges.tsx:264](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalPendingChanges.tsx:264>)。
- 源码证据 `switch (change.changeType) {` [web/src/features/goal/components/GoalPendingChanges.tsx:264](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalPendingChanges.tsx:264>)；`switch (edit.kind) {` [web/src/features/goal/components/GoalPendingChanges.tsx:338](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalPendingChanges.tsx:338>)。
- 原始检测 `2x Switch without default case`。
- 建议 先核对判别联合的穷尽性。联合类型可添加编译期穷尽性检查，外部输入需要显式处理未知值。

### 分支较多

- 编号 `smells::src/features/goal/components/RouteDeletionDialog.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/components/RouteDeletionDialog.tsx:150](</Users/silas/workspace/planloom/web/src/features/goal/components/RouteDeletionDialog.tsx:150>)。
- 源码证据 `async function confirm() {` [web/src/features/goal/components/RouteDeletionDialog.tsx:150](</Users/silas/workspace/planloom/web/src/features/goal/components/RouteDeletionDialog.tsx:150>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 大型 CSS 文件

- 编号 `smells::src/features/goal/pages/goal-detail.css::css_monolith`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/pages/goal-detail.css:1](</Users/silas/workspace/planloom/web/src/features/goal/pages/goal-detail.css:1>)。
- 源码证据 `.goal-page.goal-detail-page {` [web/src/features/goal/pages/goal-detail.css:1](</Users/silas/workspace/planloom/web/src/features/goal/pages/goal-detail.css:1>)。
- 原始检测 `1x Large stylesheet file (300+ LOC)`。
- 建议 按选择器的页面或组件归属梳理规则，把可独立加载的样式迁移至对应组件，保留顺序、断点和优先级，并比较页面快照。

### 分支较多

- 编号 `smells::src/features/integration/components/IntegrationPanel.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/integration/components/IntegrationPanel.tsx:237](</Users/silas/workspace/planloom/web/src/features/integration/components/IntegrationPanel.tsx:237>)。
- 源码证据 `async function submit(items: IntegrationItemDTO[]) {` [web/src/features/integration/components/IntegrationPanel.tsx:237](</Users/silas/workspace/planloom/web/src/features/integration/components/IntegrationPanel.tsx:237>)；`function clientPresentation(client: IntegrationClientStatusVO, outcomes: IntegrationInstallItemVO[], status: IntegrationStatusVO) {` [web/src/features/integration/components/IntegrationPanel.tsx:386](</Users/silas/workspace/planloom/web/src/features/integration/components/IntegrationPanel.tsx:386>)。
- 原始检测 `2x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 异步函数体缺少显式 await

- 编号 `smells::src/features/rule/api/rules.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/rule/api/rules.ts:29](</Users/silas/workspace/planloom/web/src/features/rule/api/rules.ts:29>)。
- 源码证据 `async function edit(json: { baseVersion: number; body: string }, headers: HeadersInit) {` [web/src/features/rule/api/rules.ts:29](</Users/silas/workspace/planloom/web/src/features/rule/api/rules.ts:29>)；`async function preview(action: RuleMajorAction, json: RuleDraft) {` [web/src/features/rule/api/rules.ts:35](</Users/silas/workspace/planloom/web/src/features/rule/api/rules.ts:35>)；`async function apply(action: RuleMajorAction, json: RuleDraft & { previewBasis: string }, headers: HeadersInit) {` [web/src/features/rule/api/rules.ts:39](</Users/silas/workspace/planloom/web/src/features/rule/api/rules.ts:39>)。
- 原始检测 `3x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 闭包嵌套较深

- 编号 `smells::src/features/rule/api/rules.ts::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/rule/api/rules.ts:15](</Users/silas/workspace/planloom/web/src/features/rule/api/rules.ts:15>)。
- 源码证据 `export function useRuleWrite(id: string) {` [web/src/features/rule/api/rules.ts:15](</Users/silas/workspace/planloom/web/src/features/rule/api/rules.ts:15>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 分支较多

- 编号 `smells::src/features/rule/components/RuleActionDialog.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/rule/components/RuleActionDialog.tsx:91](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleActionDialog.tsx:91>)。
- 源码证据 `async function submit(data: RuleActionForm, apply: boolean) {` [web/src/features/rule/components/RuleActionDialog.tsx:91](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleActionDialog.tsx:91>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 异步函数体缺少显式 await

- 编号 `smells::src/features/rule/components/RuleTextDialog.tsx::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/rule/components/RuleTextDialog.tsx:62](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleTextDialog.tsx:62>)。
- 源码证据 `async function save({ body }: RuleTextForm, baseVersion = version) {` [web/src/features/rule/components/RuleTextDialog.tsx:62](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleTextDialog.tsx:62>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 分支较多

- 编号 `smells::src/features/rule/pages/RulesPage.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/rule/pages/RulesPage.tsx:17](</Users/silas/workspace/planloom/web/src/features/rule/pages/RulesPage.tsx:17>)。
- 源码证据 `export function RulesPage() {` [web/src/features/rule/pages/RulesPage.tsx:17](</Users/silas/workspace/planloom/web/src/features/rule/pages/RulesPage.tsx:17>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 闭包嵌套较深

- 编号 `smells::src/features/rule/pages/RulesPage.tsx::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/rule/pages/RulesPage.tsx:17](</Users/silas/workspace/planloom/web/src/features/rule/pages/RulesPage.tsx:17>)。
- 源码证据 `export function RulesPage() {` [web/src/features/rule/pages/RulesPage.tsx:17](</Users/silas/workspace/planloom/web/src/features/rule/pages/RulesPage.tsx:17>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 分支较多

- 编号 `smells::src/features/schedule/components/ScheduleCellEditor.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/schedule/components/ScheduleCellEditor.tsx:84](</Users/silas/workspace/planloom/web/src/features/schedule/components/ScheduleCellEditor.tsx:84>)。
- 源码证据 `function finish(clear = false) {` [web/src/features/schedule/components/ScheduleCellEditor.tsx:84](</Users/silas/workspace/planloom/web/src/features/schedule/components/ScheduleCellEditor.tsx:84>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 分支较多

- 编号 `smells::src/features/schedule/components/SchedulePreferencesDialog.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/schedule/components/SchedulePreferencesDialog.tsx:113](</Users/silas/workspace/planloom/web/src/features/schedule/components/SchedulePreferencesDialog.tsx:113>)。
- 源码证据 `async function submit() {` [web/src/features/schedule/components/SchedulePreferencesDialog.tsx:113](</Users/silas/workspace/planloom/web/src/features/schedule/components/SchedulePreferencesDialog.tsx:113>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 分支较多

- 编号 `smells::src/features/schedule/components/ScheduleTimeInput.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/schedule/components/ScheduleTimeInput.tsx:266](</Users/silas/workspace/planloom/web/src/features/schedule/components/ScheduleTimeInput.tsx:266>)。
- 源码证据 `function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {` [web/src/features/schedule/components/ScheduleTimeInput.tsx:266](</Users/silas/workspace/planloom/web/src/features/schedule/components/ScheduleTimeInput.tsx:266>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### switch 缺少默认分支

- 编号 `smells::src/features/schedule/components/TagManager.tsx::switch_no_default`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/schedule/components/TagManager.tsx:62](</Users/silas/workspace/planloom/web/src/features/schedule/components/TagManager.tsx:62>)。
- 源码证据 `switch (change.kind) {` [web/src/features/schedule/components/TagManager.tsx:62](</Users/silas/workspace/planloom/web/src/features/schedule/components/TagManager.tsx:62>)。
- 原始检测 `1x Switch without default case`。
- 建议 先核对判别联合的穷尽性。联合类型可添加编译期穷尽性检查，外部输入需要显式处理未知值。

### 分支较多

- 编号 `smells::src/features/schedule/components/scheduleCellDraft.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/schedule/components/scheduleCellDraft.ts:49](</Users/silas/workspace/planloom/web/src/features/schedule/components/scheduleCellDraft.ts:49>)。
- 源码证据 `export function rebaseCellDraft(cell: CellDraft, before: CellDraftGrid, after: CellDraftGrid): CellDraft {` [web/src/features/schedule/components/scheduleCellDraft.ts:49](</Users/silas/workspace/planloom/web/src/features/schedule/components/scheduleCellDraft.ts:49>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 闭包嵌套较深

- 编号 `smells::src/features/schedule/components/scheduleCellDraft.ts::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/schedule/components/scheduleCellDraft.ts:49](</Users/silas/workspace/planloom/web/src/features/schedule/components/scheduleCellDraft.ts:49>)。
- 源码证据 `export function rebaseCellDraft(cell: CellDraft, before: CellDraftGrid, after: CellDraftGrid): CellDraft {` [web/src/features/schedule/components/scheduleCellDraft.ts:49](</Users/silas/workspace/planloom/web/src/features/schedule/components/scheduleCellDraft.ts:49>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 分支较多

- 编号 `smells::src/features/schedule/hooks/useScheduleTemplateDraft.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/schedule/hooks/useScheduleTemplateDraft.ts:160](</Users/silas/workspace/planloom/web/src/features/schedule/hooks/useScheduleTemplateDraft.ts:160>)。
- 源码证据 `async function save(retry = false) {` [web/src/features/schedule/hooks/useScheduleTemplateDraft.ts:160](</Users/silas/workspace/planloom/web/src/features/schedule/hooks/useScheduleTemplateDraft.ts:160>)；`async function recover() {` [web/src/features/schedule/hooks/useScheduleTemplateDraft.ts:228](</Users/silas/workspace/planloom/web/src/features/schedule/hooks/useScheduleTemplateDraft.ts:228>)。
- 原始检测 `2x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 检测到空或占位函数

- 编号 `smells::src/features/schedule/hooks/useScheduleTemplateDraft.ts::stub_function`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/schedule/hooks/useScheduleTemplateDraft.ts:119](</Users/silas/workspace/planloom/web/src/features/schedule/hooks/useScheduleTemplateDraft.ts:119>)。
- 源码证据 `function change(grid: TemplateGrid, removed = current?.removed ?? {}) {` [web/src/features/schedule/hooks/useScheduleTemplateDraft.ts:119](</Users/silas/workspace/planloom/web/src/features/schedule/hooks/useScheduleTemplateDraft.ts:119>)。
- 原始检测 `1x Stub function (body is empty/return-only)`。
- 建议 查看调用方是否明确要求空回调或测试替身。真实调用路径上的占位函数应实现或移除，合法适配点可写清意图。

### 大型 CSS 文件

- 编号 `smells::src/features/schedule/pages/SchedulePage.css::css_monolith`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/schedule/pages/SchedulePage.css:1](</Users/silas/workspace/planloom/web/src/features/schedule/pages/SchedulePage.css:1>)。
- 源码证据 `.schedule-page {` [web/src/features/schedule/pages/SchedulePage.css:1](</Users/silas/workspace/planloom/web/src/features/schedule/pages/SchedulePage.css:1>)。
- 原始检测 `1x Large stylesheet file (300+ LOC)`。
- 建议 按选择器的页面或组件归属梳理规则，把可独立加载的样式迁移至对应组件，保留顺序、断点和优先级，并比较页面快照。

### 异步函数体缺少显式 await

- 编号 `smells::src/features/settings/api/settings.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/settings/api/settings.ts:28](</Users/silas/workspace/planloom/web/src/features/settings/api/settings.ts:28>)。
- 源码证据 `export async function updateLaunchMode(payload: UpdateLaunchModeDTO) {` [web/src/features/settings/api/settings.ts:28](</Users/silas/workspace/planloom/web/src/features/settings/api/settings.ts:28>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 分支较多

- 编号 `smells::src/features/settings/components/BusinessDayPanel.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/settings/components/BusinessDayPanel.tsx:120](</Users/silas/workspace/planloom/web/src/features/settings/components/BusinessDayPanel.tsx:120>)。
- 源码证据 `function change(field: ConfigurationField, value: string) {` [web/src/features/settings/components/BusinessDayPanel.tsx:120](</Users/silas/workspace/planloom/web/src/features/settings/components/BusinessDayPanel.tsx:120>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 使用非空断言

- 编号 `smells::src/features/settings/components/BusinessDayPanel.tsx::non_null_assert`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/settings/components/BusinessDayPanel.tsx:149](</Users/silas/workspace/planloom/web/src/features/settings/components/BusinessDayPanel.tsx:149>)。
- 源码证据 `const latest = (await read.refetch({ throwOnError: true })).data!.data.data;` [web/src/features/settings/components/BusinessDayPanel.tsx:149](</Users/silas/workspace/planloom/web/src/features/settings/components/BusinessDayPanel.tsx:149>)。
- 原始检测 `1x Non-null assertions (!.)`。
- 建议 追踪此值来自数据、DOM 或夹具的哪一层。无可靠先验时在边界校验，已有不变量时用显式收窄让类型系统识别。

### switch 缺少默认分支

- 编号 `smells::src/features/settings/components/BusinessDayPanel.tsx::switch_no_default`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/settings/components/BusinessDayPanel.tsx:302](</Users/silas/workspace/planloom/web/src/features/settings/components/BusinessDayPanel.tsx:302>)。
- 源码证据 `switch (error.problem.code) {` [web/src/features/settings/components/BusinessDayPanel.tsx:302](</Users/silas/workspace/planloom/web/src/features/settings/components/BusinessDayPanel.tsx:302>)；`switch (result.outcome) {` [web/src/features/settings/components/BusinessDayPanel.tsx:316](</Users/silas/workspace/planloom/web/src/features/settings/components/BusinessDayPanel.tsx:316>)。
- 原始检测 `2x Switch without default case`。
- 建议 先核对判别联合的穷尽性。联合类型可添加编译期穷尽性检查，外部输入需要显式处理未知值。

### 分支较多

- 编号 `smells::src/features/settings/hooks/useRestartLocalService.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/settings/hooks/useRestartLocalService.ts:17](</Users/silas/workspace/planloom/web/src/features/settings/hooks/useRestartLocalService.ts:17>)。
- 源码证据 `export function useRestartLocalService(pid: number \| undefined) {` [web/src/features/settings/hooks/useRestartLocalService.ts:17](</Users/silas/workspace/planloom/web/src/features/settings/hooks/useRestartLocalService.ts:17>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 闭包嵌套较深

- 编号 `smells::src/features/settings/hooks/useRestartLocalService.ts::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/settings/hooks/useRestartLocalService.ts:17](</Users/silas/workspace/planloom/web/src/features/settings/hooks/useRestartLocalService.ts:17>)。
- 源码证据 `export function useRestartLocalService(pid: number \| undefined) {` [web/src/features/settings/hooks/useRestartLocalService.ts:17](</Users/silas/workspace/planloom/web/src/features/settings/hooks/useRestartLocalService.ts:17>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 分支较多

- 编号 `smells::src/features/settings/pages/SettingsPage.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/settings/pages/SettingsPage.tsx:33](</Users/silas/workspace/planloom/web/src/features/settings/pages/SettingsPage.tsx:33>)。
- 源码证据 `export function SettingsPage() {` [web/src/features/settings/pages/SettingsPage.tsx:33](</Users/silas/workspace/planloom/web/src/features/settings/pages/SettingsPage.tsx:33>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 函数超过长度阈值

- 编号 `smells::src/features/settings/pages/SettingsPage.tsx::monster_function`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `medium`。
- 涉及 [web/src/features/settings/pages/SettingsPage.tsx:33](</Users/silas/workspace/planloom/web/src/features/settings/pages/SettingsPage.tsx:33>)。
- 源码证据 `export function SettingsPage() {` [web/src/features/settings/pages/SettingsPage.tsx:33](</Users/silas/workspace/planloom/web/src/features/settings/pages/SettingsPage.tsx:33>)。
- 原始检测 `1x Monster function (>150 LOC)`。
- 建议 按准备数据、执行操作与生成结果分离可独立验证的阶段，保留原入口和异步顺序。

### 闭包嵌套较深

- 编号 `smells::src/features/settings/pages/SettingsPage.tsx::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/settings/pages/SettingsPage.tsx:33](</Users/silas/workspace/planloom/web/src/features/settings/pages/SettingsPage.tsx:33>)。
- 源码证据 `export function SettingsPage() {` [web/src/features/settings/pages/SettingsPage.tsx:33](</Users/silas/workspace/planloom/web/src/features/settings/pages/SettingsPage.tsx:33>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 数字字面量缺少业务语义

- 编号 `smells::src/features/stats/components/StatsBreakdown.tsx::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/stats/components/StatsBreakdown.tsx:34](</Users/silas/workspace/planloom/web/src/features/stats/components/StatsBreakdown.tsx:34>)。
- 源码证据 `const ceiling = Math.max(3600, Math.ceil(maxSeconds / 7200) * 7200);` [web/src/features/stats/components/StatsBreakdown.tsx:34](</Users/silas/workspace/planloom/web/src/features/stats/components/StatsBreakdown.tsx:34>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 数字字面量缺少业务语义

- 编号 `smells::src/features/stats/components/StatsMainChart.tsx::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/stats/components/StatsMainChart.tsx:59](</Users/silas/workspace/planloom/web/src/features/stats/components/StatsMainChart.tsx:59>)。
- 源码证据 `const step = durationMax > 4 * 3600 ? Math.ceil(durationMax / (4 * 3600)) * 3600 : 3600;` [web/src/features/stats/components/StatsMainChart.tsx:59](</Users/silas/workspace/planloom/web/src/features/stats/components/StatsMainChart.tsx:59>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 数字字面量缺少业务语义

- 编号 `smells::src/features/stats/components/StatsTrend.tsx::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/stats/components/StatsTrend.tsx:34](</Users/silas/workspace/planloom/web/src/features/stats/components/StatsTrend.tsx:34>)。
- 源码证据 `const durationHours = Math.max(0, ...points.map(point => point[dataKey] ?? 0)) / 3600;` [web/src/features/stats/components/StatsTrend.tsx:34](</Users/silas/workspace/planloom/web/src/features/stats/components/StatsTrend.tsx:34>)；`const ticks = Array.from({ length: 5 }, (_, index) => index * tickHours * 3600);` [web/src/features/stats/components/StatsTrend.tsx:37](</Users/silas/workspace/planloom/web/src/features/stats/components/StatsTrend.tsx:37>)。
- 原始检测 `2x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 分支较多

- 编号 `smells::src/features/stats/pages/StatsPage.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/stats/pages/StatsPage.tsx:43](</Users/silas/workspace/planloom/web/src/features/stats/pages/StatsPage.tsx:43>)。
- 源码证据 `export function StatsPage() {` [web/src/features/stats/pages/StatsPage.tsx:43](</Users/silas/workspace/planloom/web/src/features/stats/pages/StatsPage.tsx:43>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 闭包嵌套较深

- 编号 `smells::src/features/stats/pages/StatsPage.tsx::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/stats/pages/StatsPage.tsx:43](</Users/silas/workspace/planloom/web/src/features/stats/pages/StatsPage.tsx:43>)。
- 源码证据 `export function StatsPage() {` [web/src/features/stats/pages/StatsPage.tsx:43](</Users/silas/workspace/planloom/web/src/features/stats/pages/StatsPage.tsx:43>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 异步函数体缺少显式 await

- 编号 `smells::src/features/task/api/attribution-correction.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/task/api/attribution-correction.ts:33](</Users/silas/workspace/planloom/web/src/features/task/api/attribution-correction.ts:33>)。
- 源码证据 `export async function correctTaskAttribution(taskId: string, input: Scope & { previewBasis: string }, headers: HeadersInit) {` [web/src/features/task/api/attribution-correction.ts:33](</Users/silas/workspace/planloom/web/src/features/task/api/attribution-correction.ts:33>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 分支较多

- 编号 `smells::src/features/task/api/tasks.ts::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/task/api/tasks.ts:24](</Users/silas/workspace/planloom/web/src/features/task/api/tasks.ts:24>)。
- 源码证据 `export function taskSearch(search: Record<string, unknown>): TaskListSearch {` [web/src/features/task/api/tasks.ts:24](</Users/silas/workspace/planloom/web/src/features/task/api/tasks.ts:24>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 分支较多

- 编号 `smells::src/features/task/components/CreateIndependentTaskDialog.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/task/components/CreateIndependentTaskDialog.tsx:52](</Users/silas/workspace/planloom/web/src/features/task/components/CreateIndependentTaskDialog.tsx:52>)。
- 源码证据 `async function submit(event: FormEvent<HTMLFormElement>) {` [web/src/features/task/components/CreateIndependentTaskDialog.tsx:52](</Users/silas/workspace/planloom/web/src/features/task/components/CreateIndependentTaskDialog.tsx:52>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 分支较多

- 编号 `smells::src/features/task/components/TaskComparisonTable.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/task/components/TaskComparisonTable.tsx:49](</Users/silas/workspace/planloom/web/src/features/task/components/TaskComparisonTable.tsx:49>)。
- 源码证据 `export function groupComparison(items: TaskListItem[], goals: Map<string, string>, search: TaskListSearch) {` [web/src/features/task/components/TaskComparisonTable.tsx:49](</Users/silas/workspace/planloom/web/src/features/task/components/TaskComparisonTable.tsx:49>)。
- 原始检测 `1x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 分支较多

- 编号 `smells::src/features/task/components/TaskEditDialog.tsx::high_cyclomatic_complexity`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/task/components/TaskEditDialog.tsx:208](</Users/silas/workspace/planloom/web/src/features/task/components/TaskEditDialog.tsx:208>)。
- 源码证据 `async function save(event: FormEvent) {` [web/src/features/task/components/TaskEditDialog.tsx:208](</Users/silas/workspace/planloom/web/src/features/task/components/TaskEditDialog.tsx:208>)；`function renderField([name, field, label]: typeof fields[number]) {` [web/src/features/task/components/TaskEditDialog.tsx:259](</Users/silas/workspace/planloom/web/src/features/task/components/TaskEditDialog.tsx:259>)。
- 原始检测 `2x High cyclomatic complexity (>15 branches)`。
- 建议 把输入校验和提前返回集中在入口，按既有业务分支拆出独立计算，保持异常及返回值语义，再以入口场景快照验证。

### 检测到空或占位函数

- 编号 `smells::src/features/task/components/TaskEditDialog.tsx::stub_function`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/task/components/TaskEditDialog.tsx:99](</Users/silas/workspace/planloom/web/src/features/task/components/TaskEditDialog.tsx:99>)。
- 源码证据 `const locked = (field: TaskField) => task.lockedFields.includes(field);` [web/src/features/task/components/TaskEditDialog.tsx:99](</Users/silas/workspace/planloom/web/src/features/task/components/TaskEditDialog.tsx:99>)。
- 原始检测 `1x Stub function (body is empty/return-only)`。
- 建议 查看调用方是否明确要求空回调或测试替身。真实调用路径上的占位函数应实现或移除，合法适配点可写清意图。

### 数字字面量缺少业务语义

- 编号 `smells::src/features/task/pages/TaskDetailPage.tsx::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/task/pages/TaskDetailPage.tsx:428](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskDetailPage.tsx:428>)。
- 源码证据 `{range ? <span className="task-history-time">{localTime(range.startAt)}–{localTime(range.endAt)} · {displayDuration((Date.parse(range.endAt) - Date.parse(range.startAt)) / 1000)}</span>` [web/src/features/task/pages/TaskDetailPage.tsx:428](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskDetailPage.tsx:428>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 异步函数体缺少显式 await

- 编号 `smells::src/features/task/pages/TaskListPage.tsx::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/task/pages/TaskListPage.tsx:156](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskListPage.tsx:156>)。
- 源码证据 `async function revealCreated(task: { taskId: string; name: string }) {` [web/src/features/task/pages/TaskListPage.tsx:156](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskListPage.tsx:156>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 函数超过长度阈值

- 编号 `smells::src/layouts/MainLayout.tsx::monster_function`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `medium`。
- 涉及 [web/src/layouts/MainLayout.tsx:32](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx:32>)。
- 源码证据 `export function MainLayout() {` [web/src/layouts/MainLayout.tsx:32](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx:32>)。
- 原始检测 `1x Monster function (>150 LOC)`。
- 建议 按准备数据、执行操作与生成结果分离可独立验证的阶段，保留原入口和异步顺序。

### 闭包嵌套较深

- 编号 `smells::src/layouts/MainLayout.tsx::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/layouts/MainLayout.tsx:32](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx:32>)。
- 源码证据 `export function MainLayout() {` [web/src/layouts/MainLayout.tsx:32](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx:32>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 数字字面量缺少业务语义

- 编号 `smells::src/lib/business-time-validation.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/lib/business-time-validation.ts:5](</Users/silas/workspace/planloom/web/src/lib/business-time-validation.ts:5>)。
- 源码证据 `offsetMinutes: z.int().min(-1080).max(1080).nullish(),` [web/src/lib/business-time-validation.ts:5](</Users/silas/workspace/planloom/web/src/lib/business-time-validation.ts:5>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 检测到 URL 字面量

- 编号 `smells::src/lib/http.test.ts::hardcoded_url`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/lib/http.test.ts:6](</Users/silas/workspace/planloom/web/src/lib/http.test.ts:6>)。
- 源码证据 `const server = setupServer(http.get('http://planloom.test/api/health', () => HttpResponse.json({` [web/src/lib/http.test.ts:6](</Users/silas/workspace/planloom/web/src/lib/http.test.ts:6>)；`interceptedFetch(new URL(String(path), 'http://planloom.test'), options));` [web/src/lib/http.test.ts:18](</Users/silas/workspace/planloom/web/src/lib/http.test.ts:18>)。
- 原始检测 `2x Hardcoded URL in source code`。
- 建议 核对地址用途、环境归属和来源。真实环境端点使用现有配置，固定规范地址和评估夹具可以保留。

### 异步函数体缺少显式 await

- 编号 `smells::src/lib/http.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/lib/http.ts:40](</Users/silas/workspace/planloom/web/src/lib/http.ts:40>)。
- 源码证据 `export async function request<T>(url: string, { json, ...init }: RequestOptions = {}): Promise<ApiResponse<T>> {` [web/src/lib/http.ts:40](</Users/silas/workspace/planloom/web/src/lib/http.ts:40>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 闭包嵌套较深

- 编号 `smells::src/lib/useWriteReadBack.ts::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/lib/useWriteReadBack.ts:9](</Users/silas/workspace/planloom/web/src/lib/useWriteReadBack.ts:9>)。
- 源码证据 `export function useWriteReadBack(readLatest: () => Promise<unknown>) {` [web/src/lib/useWriteReadBack.ts:9](</Users/silas/workspace/planloom/web/src/lib/useWriteReadBack.ts:9>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 大型 CSS 文件

- 编号 `smells::src/styles/design.css::css_monolith`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/styles/design.css:1](</Users/silas/workspace/planloom/web/src/styles/design.css:1>)。
- 源码证据 `.ui-theme {` [web/src/styles/design.css:1](</Users/silas/workspace/planloom/web/src/styles/design.css:1>)。
- 原始检测 `1x Large stylesheet file (300+ LOC)`。
- 建议 按选择器的页面或组件归属梳理规则，把可独立加载的样式迁移至对应组件，保留顺序、断点和优先级，并比较页面快照。

### 异步函数体缺少显式 await

- 编号 `smells::tests/core-loop.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/core-loop.spec.ts:20](</Users/silas/workspace/planloom/web/tests/core-loop.spec.ts:20>)。
- 源码证据 `async function overflow(page: Page) {` [web/tests/core-loop.spec.ts:20](</Users/silas/workspace/planloom/web/tests/core-loop.spec.ts:20>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 数字字面量缺少业务语义

- 编号 `smells::tests/core-loop.spec.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/core-loop.spec.ts:221](</Users/silas/workspace/planloom/web/tests/core-loop.spec.ts:221>)。
- 源码证据 `startOffsetSeconds: (Date.parse(segment.startedAt) - Date.parse(slot.timeRange.startAt)) / 1000,` [web/tests/core-loop.spec.ts:221](</Users/silas/workspace/planloom/web/tests/core-loop.spec.ts:221>)；`durationSeconds: segment.endedAt === null ? null : (Date.parse(segment.endedAt) - Date.parse(segment.startedAt)) / 1000,` [web/tests/core-loop.spec.ts:222](</Users/silas/workspace/planloom/web/tests/core-loop.spec.ts:222>)。
- 原始检测 `2x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 使用非空断言

- 编号 `smells::tests/core-loop.spec.ts::non_null_assert`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/core-loop.spec.ts:53](</Users/silas/workspace/planloom/web/tests/core-loop.spec.ts:53>)。
- 源码证据 `'X-XSRF-TOKEN': decodeURIComponent(xsrfCookie!.value),` [web/tests/core-loop.spec.ts:53](</Users/silas/workspace/planloom/web/tests/core-loop.spec.ts:53>)。
- 原始检测 `1x Non-null assertions (!.)`。
- 建议 追踪此值来自数据、DOM 或夹具的哪一层。无可靠先验时在边界校验，已有不变量时用显式收窄让类型系统识别。

### sort() 使用默认顺序

- 编号 `smells::tests/core-loop.spec.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/core-loop.spec.ts:87](</Users/silas/workspace/planloom/web/tests/core-loop.spec.ts:87>)。
- 源码证据 `const endLocal = [fiveMinutesLater, slot.endLocal.slice(0, 16)].sort()[0]` [web/tests/core-loop.spec.ts:87](</Users/silas/workspace/planloom/web/tests/core-loop.spec.ts:87>)。
- 原始检测 `1x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### 异步函数体缺少显式 await

- 编号 `smells::tests/day-formal-parity.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/day-formal-parity.spec.ts:66](</Users/silas/workspace/planloom/web/tests/day-formal-parity.spec.ts:66>)。
- 源码证据 `async function screenshot(page: Page) {` [web/tests/day-formal-parity.spec.ts:66](</Users/silas/workspace/planloom/web/tests/day-formal-parity.spec.ts:66>)；`const capture = async (state: string, { formal, business, pages }: Awaited<ReturnType<typeof openPages>>,` [web/tests/day-formal-parity.spec.ts:153](</Users/silas/workspace/planloom/web/tests/day-formal-parity.spec.ts:153>)。
- 原始检测 `2x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 检测到 URL 字面量

- 编号 `smells::tests/day-formal-parity.spec.ts::hardcoded_url`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/day-formal-parity.spec.ts:12](</Users/silas/workspace/planloom/web/tests/day-formal-parity.spec.ts:12>)。
- 源码证据 `const businessOrigin = process.env.PLANLOOM_DAY_VISUAL_WEB_URL ?? 'http://127.0.0.1:5173';` [web/tests/day-formal-parity.spec.ts:12](</Users/silas/workspace/planloom/web/tests/day-formal-parity.spec.ts:12>)。
- 原始检测 `1x Hardcoded URL in source code`。
- 建议 核对地址用途、环境归属和来源。真实环境端点使用现有配置，固定规范地址和评估夹具可以保留。

### 数字字面量缺少业务语义

- 编号 `smells::tests/day-formal-parity.spec.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/day-formal-parity.spec.ts:236](</Users/silas/workspace/planloom/web/tests/day-formal-parity.spec.ts:236>)。
- 源码证据 `if (viewport.width === 1440 \|\| viewport.width === 390) {` [web/tests/day-formal-parity.spec.ts:236](</Users/silas/workspace/planloom/web/tests/day-formal-parity.spec.ts:236>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### sort() 使用默认顺序

- 编号 `smells::tests/day-formal-parity.spec.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/day-formal-parity.spec.ts:250](</Users/silas/workspace/planloom/web/tests/day-formal-parity.spec.ts:250>)。
- 源码证据 `const unexpectedRequests = [...new Set(opened.flatMap(({ unexpected }) => unexpected))].sort();` [web/tests/day-formal-parity.spec.ts:250](</Users/silas/workspace/planloom/web/tests/day-formal-parity.spec.ts:250>)。
- 原始检测 `1x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### 异步函数体缺少显式 await

- 编号 `smells::tests/day-review.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/day-review.spec.ts:20](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts:20>)。
- 源码证据 `async function setupReview(page: Page, service: { url: string; workspace: string; mcpToken: () => Promise<string> }) {` [web/tests/day-review.spec.ts:20](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts:20>)；`const planRound = async () => (await request('days/' + reviewDate).then(data)).unplannedActivities` [web/tests/day-review.spec.ts:571](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts:571>)；`async function coordinates() {` [web/tests/day-review.spec.ts:716](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts:716>)。
- 原始检测 `3x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 数字字面量缺少业务语义

- 编号 `smells::tests/day-review.spec.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/day-review.spec.ts:609](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts:609>)。
- 源码证据 `const path = viewport.width === 1440` [web/tests/day-review.spec.ts:609](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts:609>)；`const path = viewport.width === 1440` [web/tests/day-review.spec.ts:632](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts:632>)；`const path = width === 1440` [web/tests/day-review.spec.ts:653](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts:653>)。
- 原始检测 `3x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 闭包嵌套较深

- 编号 `smells::tests/day-review.spec.ts::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/day-review.spec.ts:671](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts:671>)。
- 源码证据 `async function scrollCoordinates(page: Page) {` [web/tests/day-review.spec.ts:671](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts:671>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 数字字面量缺少业务语义

- 编号 `smells::tests/day-view-return.spec.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/day-view-return.spec.ts:16](</Users/silas/workspace/planloom/web/tests/day-view-return.spec.ts:16>)。
- 源码证据 `await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });` [web/tests/day-view-return.spec.ts:16](</Users/silas/workspace/planloom/web/tests/day-view-return.spec.ts:16>)；`if (width === 1440) await toDay.press('Enter');` [web/tests/day-view-return.spec.ts:29](</Users/silas/workspace/planloom/web/tests/day-view-return.spec.ts:29>)。
- 原始检测 `2x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 数字字面量缺少业务语义

- 编号 `smells::tests/dayplan-visual.spec.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/dayplan-visual.spec.ts:591](</Users/silas/workspace/planloom/web/tests/dayplan-visual.spec.ts:591>)。
- 源码证据 `await timelineTrigger.waitFor({ state: width >= 1024 ? 'hidden' : 'visible' });` [web/tests/dayplan-visual.spec.ts:591](</Users/silas/workspace/planloom/web/tests/dayplan-visual.spec.ts:591>)；`const firstEvent = await bounds(width >= 1024 ? timeline.locator('[data-slot="timeline-item"]').first() : page.locator('.day-view-actions'));` [web/tests/dayplan-visual.spec.ts:597](</Users/silas/workspace/planloom/web/tests/dayplan-visual.spec.ts:597>)。
- 原始检测 `2x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 闭包嵌套较深

- 编号 `smells::tests/dayplan-visual.spec.ts::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/dayplan-visual.spec.ts:156](</Users/silas/workspace/planloom/web/tests/dayplan-visual.spec.ts:156>)。
- 源码证据 `async function saveFormalSchedule(page: Page, crossesBoundary = false) {` [web/tests/dayplan-visual.spec.ts:156](</Users/silas/workspace/planloom/web/tests/dayplan-visual.spec.ts:156>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 使用非空断言

- 编号 `smells::tests/dayplan-visual.spec.ts::non_null_assert`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/dayplan-visual.spec.ts:113](</Users/silas/workspace/planloom/web/tests/dayplan-visual.spec.ts:113>)。
- 源码证据 `baseSlots: settings.template!.baseSlots.map(toTemplateSlot).filter(slot => slot.startTime !== '12:00'),` [web/tests/dayplan-visual.spec.ts:113](</Users/silas/workspace/planloom/web/tests/dayplan-visual.spec.ts:113>)；`weekdayOverrides: settings.template!.weekdayOverrides.map(({ weekday, slots }) => ({ weekday, slots: slots.map(toTemplateSlot) })),` [web/tests/dayplan-visual.spec.ts:114](</Users/silas/workspace/planloom/web/tests/dayplan-visual.spec.ts:114>)。
- 原始检测 `2x Non-null assertions (!.)`。
- 建议 追踪此值来自数据、DOM 或夹具的哪一层。无可靠先验时在边界校验，已有不变量时用显式收窄让类型系统识别。

### sort() 使用默认顺序

- 编号 `smells::tests/dayplan-visual.spec.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/dayplan-visual.spec.ts:139](</Users/silas/workspace/planloom/web/tests/dayplan-visual.spec.ts:139>)。
- 源码证据 `tags: stats.breakdown.items.map(row => [row.category.ref?.name, row.actualSeconds]).sort(),` [web/tests/dayplan-visual.spec.ts:139](</Users/silas/workspace/planloom/web/tests/dayplan-visual.spec.ts:139>)。
- 原始检测 `1x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### 异步函数体缺少显式 await

- 编号 `smells::tests/decisions.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/decisions.spec.ts:7](</Users/silas/workspace/planloom/web/tests/decisions.spec.ts:7>)。
- 源码证据 `async function decisionSession(page: Page, service: { url: string; workspace: string; mcpToken: () => Promise<string> }, initialDate = "2026-11-19") {` [web/tests/decisions.spec.ts:7](</Users/silas/workspace/planloom/web/tests/decisions.spec.ts:7>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 数字字面量缺少业务语义

- 编号 `smells::tests/decisions.spec.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/decisions.spec.ts:198](</Users/silas/workspace/planloom/web/tests/decisions.spec.ts:198>)。
- 源码证据 `if (viewport.width === 390 \|\| viewport.width === 1280) {` [web/tests/decisions.spec.ts:198](</Users/silas/workspace/planloom/web/tests/decisions.spec.ts:198>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### sort() 使用默认顺序

- 编号 `smells::tests/decisions.spec.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/decisions.spec.ts:83](</Users/silas/workspace/planloom/web/tests/decisions.spec.ts:83>)。
- 源码证据 `links: item.links.map(({ type, name }: { type: string; name: string }) => [type, name]).sort(),` [web/tests/decisions.spec.ts:83](</Users/silas/workspace/planloom/web/tests/decisions.spec.ts:83>)。
- 原始检测 `1x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### 异步函数体缺少显式 await

- 编号 `smells::tests/disposition.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/disposition.spec.ts:20](</Users/silas/workspace/planloom/web/tests/disposition.spec.ts:20>)。
- 源码证据 `async function setup(page: Page, service: { url: string; workspace: string; mcpToken: () => Promise<string> }) {` [web/tests/disposition.spec.ts:20](</Users/silas/workspace/planloom/web/tests/disposition.spec.ts:20>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 数字字面量缺少业务语义

- 编号 `smells::tests/disposition.spec.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/disposition.spec.ts:189](</Users/silas/workspace/planloom/web/tests/disposition.spec.ts:189>)。
- 源码证据 `const folder = viewport.width === 1440 ? 'candidate' : 'narrow-candidate'` [web/tests/disposition.spec.ts:189](</Users/silas/workspace/planloom/web/tests/disposition.spec.ts:189>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 使用非空断言

- 编号 `smells::tests/disposition.spec.ts::non_null_assert`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/disposition.spec.ts:74](</Users/silas/workspace/planloom/web/tests/disposition.spec.ts:74>)。
- 源码证据 `await read('DELETE', removed + '?basePlanVersion=' + plan.formalPlan!.planVersion)` [web/tests/disposition.spec.ts:74](</Users/silas/workspace/planloom/web/tests/disposition.spec.ts:74>)。
- 原始检测 `1x Non-null assertions (!.)`。
- 建议 追踪此值来自数据、DOM 或夹具的哪一层。无可靠先验时在边界校验，已有不变量时用显式收窄让类型系统识别。

### 异步函数体缺少显式 await

- 编号 `smells::tests/draft-task.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/draft-task.spec.ts:18](</Users/silas/workspace/planloom/web/tests/draft-task.spec.ts:18>)。
- 源码证据 `async function session(page: Page, service: {` [web/tests/draft-task.spec.ts:18](</Users/silas/workspace/planloom/web/tests/draft-task.spec.ts:18>)；`async function configureSchedule(entries?: {` [web/tests/draft-task.spec.ts:54](</Users/silas/workspace/planloom/web/tests/draft-task.spec.ts:54>)；`async function carrier(round: number, businessDate: string) {` [web/tests/draft-task.spec.ts:775](</Users/silas/workspace/planloom/web/tests/draft-task.spec.ts:775>)。
- 原始检测 `3x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 使用非空断言

- 编号 `smells::tests/draft-task.spec.ts::non_null_assert`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/draft-task.spec.ts:238](</Users/silas/workspace/planloom/web/tests/draft-task.spec.ts:238>)。
- 源码证据 `const inserted = await send('POST', plan + '/plan-items', { ...fields, basePlanVersion: base.formalPlan!.planVersion })` [web/tests/draft-task.spec.ts:238](</Users/silas/workspace/planloom/web/tests/draft-task.spec.ts:238>)。
- 原始检测 `1x Non-null assertions (!.)`。
- 建议 追踪此值来自数据、DOM 或夹具的哪一层。无可靠先验时在边界校验，已有不变量时用显式收窄让类型系统识别。

### 异步函数体缺少显式 await

- 编号 `smells::tests/draft-versions-visual.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/draft-versions-visual.spec.ts:17](</Users/silas/workspace/planloom/web/tests/draft-versions-visual.spec.ts:17>)。
- 源码证据 `async function fixture(page: Page, service: {` [web/tests/draft-versions-visual.spec.ts:17](</Users/silas/workspace/planloom/web/tests/draft-versions-visual.spec.ts:17>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 异步函数体缺少显式 await

- 编号 `smells::tests/due-review-rounds.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/due-review-rounds.spec.ts:21](</Users/silas/workspace/planloom/web/tests/due-review-rounds.spec.ts:21>)。
- 源码证据 `async function task(name: string, input: object = {}, review = true) {` [web/tests/due-review-rounds.spec.ts:21](</Users/silas/workspace/planloom/web/tests/due-review-rounds.spec.ts:21>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### sort() 使用默认顺序

- 编号 `smells::tests/due-review-rounds.spec.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/due-review-rounds.spec.ts:103](</Users/silas/workspace/planloom/web/tests/due-review-rounds.spec.ts:103>)。
- 源码证据 `.sort()` [web/tests/due-review-rounds.spec.ts:103](</Users/silas/workspace/planloom/web/tests/due-review-rounds.spec.ts:103>)。
- 原始检测 `1x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### 检测到空或占位函数

- 编号 `smells::tests/due-review-rounds.spec.ts::stub_function`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/due-review-rounds.spec.ts:21](</Users/silas/workspace/planloom/web/tests/due-review-rounds.spec.ts:21>)。
- 源码证据 `async function task(name: string, input: object = {}, review = true) {` [web/tests/due-review-rounds.spec.ts:21](</Users/silas/workspace/planloom/web/tests/due-review-rounds.spec.ts:21>)。
- 原始检测 `1x Stub function (body is empty/return-only)`。
- 建议 查看调用方是否明确要求空回调或测试替身。真实调用路径上的占位函数应实现或移除，合法适配点可写清意图。

### 异步函数体缺少显式 await

- 编号 `smells::tests/entity-history.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/entity-history.spec.ts:17](</Users/silas/workspace/planloom/web/tests/entity-history.spec.ts:17>)。
- 源码证据 `async function configureTomorrow(data: Awaited<ReturnType<typeof goalTestSession>>['data'], activityTagId: string) {` [web/tests/entity-history.spec.ts:17](</Users/silas/workspace/planloom/web/tests/entity-history.spec.ts:17>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 异步函数体缺少显式 await

- 编号 `smells::tests/goal-archive-browser.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/goal-archive-browser.spec.ts:40](</Users/silas/workspace/planloom/web/tests/goal-archive-browser.spec.ts:40>)。
- 源码证据 `async function feedback(message: string) {` [web/tests/goal-archive-browser.spec.ts:40](</Users/silas/workspace/planloom/web/tests/goal-archive-browser.spec.ts:40>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 异步函数体缺少显式 await

- 编号 `smells::tests/goal-completion.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/goal-completion.spec.ts:44](</Users/silas/workspace/planloom/web/tests/goal-completion.spec.ts:44>)。
- 源码证据 `const reject = async (base: number, basis: string) =>` [web/tests/goal-completion.spec.ts:44](</Users/silas/workspace/planloom/web/tests/goal-completion.spec.ts:44>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### sort() 使用默认顺序

- 编号 `smells::tests/goal-deletion.spec.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/goal-deletion.spec.ts:182](</Users/silas/workspace/planloom/web/tests/goal-deletion.spec.ts:182>)。
- 源码证据 `remainingDependencies: after[3].body.data?.predecessors.map((row: { task: { name: string } }) => row.task.name).sort(),` [web/tests/goal-deletion.spec.ts:182](</Users/silas/workspace/planloom/web/tests/goal-deletion.spec.ts:182>)；`tasks: tasks.map((item: { name: string }) => item.name).sort(),` [web/tests/goal-deletion.spec.ts:294](</Users/silas/workspace/planloom/web/tests/goal-deletion.spec.ts:294>)；`candidates: candidates.map((item: { name: string }) => item.name).sort(),` [web/tests/goal-deletion.spec.ts:295](</Users/silas/workspace/planloom/web/tests/goal-deletion.spec.ts:295>)；`filtered: filtered.map((item: { name: string }) => item.name).sort(),` [web/tests/goal-deletion.spec.ts:296](</Users/silas/workspace/planloom/web/tests/goal-deletion.spec.ts:296>)；`reply.body.data?.items.map((row: { task: { name: string } }) => row.task.name).sort() ?? null];` [web/tests/goal-deletion.spec.ts:341](</Users/silas/workspace/planloom/web/tests/goal-deletion.spec.ts:341>)。
- 原始检测 `5x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### 数字字面量缺少业务语义

- 编号 `smells::tests/goal-detail-browser.spec.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/goal-detail-browser.spec.ts:189](</Users/silas/workspace/planloom/web/tests/goal-detail-browser.spec.ts:189>)。
- 源码证据 `const difference = await history.getByText(/2027-02-28.*2027-03-31/).textContent()` [web/tests/goal-detail-browser.spec.ts:189](</Users/silas/workspace/planloom/web/tests/goal-detail-browser.spec.ts:189>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 异步函数体缺少显式 await

- 编号 `smells::tests/goal-detail-fixture.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/goal-detail-fixture.ts:36](</Users/silas/workspace/planloom/web/tests/goal-detail-fixture.ts:36>)。
- 源码证据 `const createGoal = async (body: object) => data('POST', '/goals', body, mcp)` [web/tests/goal-detail-fixture.ts:36](</Users/silas/workspace/planloom/web/tests/goal-detail-fixture.ts:36>)；`const createTask = async (body: object) => (await data('POST', '/tasks', body, mcp)).taskId as string` [web/tests/goal-detail-fixture.ts:37](</Users/silas/workspace/planloom/web/tests/goal-detail-fixture.ts:37>)；`const preview = async (path: string, baseVersion: number): Promise<CompletionPreview> =>` [web/tests/goal-detail-fixture.ts:38](</Users/silas/workspace/planloom/web/tests/goal-detail-fixture.ts:38>)。
- 原始检测 `3x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 数字字面量缺少业务语义

- 编号 `smells::tests/goal-lifecycle-browser.spec.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/goal-lifecycle-browser.spec.ts:30](</Users/silas/workspace/planloom/web/tests/goal-lifecycle-browser.spec.ts:30>)。
- 源码证据 `const folder = size.width === 1440 ? 'formal' : 'narrow-formal'` [web/tests/goal-lifecycle-browser.spec.ts:30](</Users/silas/workspace/planloom/web/tests/goal-lifecycle-browser.spec.ts:30>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 异步函数体缺少显式 await

- 编号 `smells::tests/goal-lifecycle-http.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/goal-lifecycle-http.spec.ts:6](</Users/silas/workspace/planloom/web/tests/goal-lifecycle-http.spec.ts:6>)。
- 源码证据 `async function session(page: Page, service: { url: string; workspace: string; mcpToken(): Promise<string> }) {` [web/tests/goal-lifecycle-http.spec.ts:6](</Users/silas/workspace/planloom/web/tests/goal-lifecycle-http.spec.ts:6>)；`const read = async (path: string) => (await send('GET', path)).body.data` [web/tests/goal-lifecycle-http.spec.ts:28](</Users/silas/workspace/planloom/web/tests/goal-lifecycle-http.spec.ts:28>)；`const read = async (path: string) => (await send('GET', path)).body.data` [web/tests/goal-lifecycle-http.spec.ts:107](</Users/silas/workspace/planloom/web/tests/goal-lifecycle-http.spec.ts:107>)；`const delay = async (path: string, baseVersion: number) =>` [web/tests/goal-lifecycle-http.spec.ts:108](</Users/silas/workspace/planloom/web/tests/goal-lifecycle-http.spec.ts:108>)；`const read = async (path: string) => (await send('GET', path)).body.data` [web/tests/goal-lifecycle-http.spec.ts:221](</Users/silas/workspace/planloom/web/tests/goal-lifecycle-http.spec.ts:221>)；`const readProposal = async (id: string) => (await send('GET', '/pending-changes/' + id)).body.data` [web/tests/goal-lifecycle-http.spec.ts:272](</Users/silas/workspace/planloom/web/tests/goal-lifecycle-http.spec.ts:272>)。
- 原始检测 `6x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 异步函数体缺少显式 await

- 编号 `smells::tests/goal-list-browser.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/goal-list-browser.spec.ts:111](</Users/silas/workspace/planloom/web/tests/goal-list-browser.spec.ts:111>)。
- 源码证据 `async function write(method: 'POST' \| 'PATCH', path: string, data: object, headers: Record<string, string> = bearer): Promise<{ data: unknown }> {` [web/tests/goal-list-browser.spec.ts:111](</Users/silas/workspace/planloom/web/tests/goal-list-browser.spec.ts:111>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 数字字面量缺少业务语义

- 编号 `smells::tests/goal-list-browser.spec.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/goal-list-browser.spec.ts:190](</Users/silas/workspace/planloom/web/tests/goal-list-browser.spec.ts:190>)。
- 源码证据 `if (width === 1440 \|\| width === 1366 \|\| width === 390) {` [web/tests/goal-list-browser.spec.ts:190](</Users/silas/workspace/planloom/web/tests/goal-list-browser.spec.ts:190>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 异步函数体缺少显式 await

- 编号 `smells::tests/goal-redesign-evidence.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/goal-redesign-evidence.spec.ts:48](</Users/silas/workspace/planloom/web/tests/goal-redesign-evidence.spec.ts:48>)。
- 源码证据 `async function overflow(panel: Locator) {` [web/tests/goal-redesign-evidence.spec.ts:48](</Users/silas/workspace/planloom/web/tests/goal-redesign-evidence.spec.ts:48>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 检测到 URL 字面量

- 编号 `smells::tests/goal-redesign-evidence.spec.ts::hardcoded_url`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/goal-redesign-evidence.spec.ts:70](</Users/silas/workspace/planloom/web/tests/goal-redesign-evidence.spec.ts:70>)。
- 源码证据 `await panel.getByLabel('链接', { exact: true }).fill('https://docs.example.com/order')` [web/tests/goal-redesign-evidence.spec.ts:70](</Users/silas/workspace/planloom/web/tests/goal-redesign-evidence.spec.ts:70>)；`const proof = await panel.getByRole('link', { name: 'https://docs.example.com/order' }).getAttribute('href')` [web/tests/goal-redesign-evidence.spec.ts:79](</Users/silas/workspace/planloom/web/tests/goal-redesign-evidence.spec.ts:79>)；`await form.getByLabel('链接', { exact: true }).fill('https://ci.example.com/order/coverage')` [web/tests/goal-redesign-evidence.spec.ts:118](</Users/silas/workspace/planloom/web/tests/goal-redesign-evidence.spec.ts:118>)。
- 原始检测 `3x Hardcoded URL in source code`。
- 建议 核对地址用途、环境归属和来源。真实环境端点使用现有配置，固定规范地址和评估夹具可以保留。

### 异步函数体缺少显式 await

- 编号 `smells::tests/goal-soft-deletion-history.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/goal-soft-deletion-history.spec.ts:47](</Users/silas/workspace/planloom/web/tests/goal-soft-deletion-history.spec.ts:47>)。
- 源码证据 `const task = async (name: string, ...goals: { goalId: string }[]) =>` [web/tests/goal-soft-deletion-history.spec.ts:47](</Users/silas/workspace/planloom/web/tests/goal-soft-deletion-history.spec.ts:47>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### sort() 使用默认顺序

- 编号 `smells::tests/goal-soft-deletion-history.spec.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/goal-soft-deletion-history.spec.ts:165](</Users/silas/workspace/planloom/web/tests/goal-soft-deletion-history.spec.ts:165>)。
- 源码证据 `return { tasks: visibleTasks.map(row => row.name).sort(), goals: visibleGoals.map(row => row.name).sort(),` [web/tests/goal-soft-deletion-history.spec.ts:165](</Users/silas/workspace/planloom/web/tests/goal-soft-deletion-history.spec.ts:165>)；`schedulable: candidates.items.map(item => item.name).sort(),` [web/tests/goal-soft-deletion-history.spec.ts:195](</Users/silas/workspace/planloom/web/tests/goal-soft-deletion-history.spec.ts:195>)；`sharedAttribution: currentShared.attributions.map((row: { goal: { name: string } }) => row.goal.name).sort(),` [web/tests/goal-soft-deletion-history.spec.ts:208](</Users/silas/workspace/planloom/web/tests/goal-soft-deletion-history.spec.ts:208>)。
- 原始检测 `3x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### sort() 使用默认顺序

- 编号 `smells::tests/goal-tasks-browser.spec.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/goal-tasks-browser.spec.ts:118](</Users/silas/workspace/planloom/web/tests/goal-tasks-browser.spec.ts:118>)。
- 源码证据 `const goalLinks = await area.getByRole('link').evaluateAll(links => links.map(link => link.getAttribute('href')).sort())` [web/tests/goal-tasks-browser.spec.ts:118](</Users/silas/workspace/planloom/web/tests/goal-tasks-browser.spec.ts:118>)；`goalTasks: goalLinks.map(alias).sort(),` [web/tests/goal-tasks-browser.spec.ts:146](</Users/silas/workspace/planloom/web/tests/goal-tasks-browser.spec.ts:146>)；`tasksPage: taskPage.map(item => aliases.get(item.id ?? '') ?? '<未知任务>').sort(),` [web/tests/goal-tasks-browser.spec.ts:147](</Users/silas/workspace/planloom/web/tests/goal-tasks-browser.spec.ts:147>)；`api: apiList.items.map(item => alias('/tasks/' + item.taskId)).sort(),` [web/tests/goal-tasks-browser.spec.ts:148](</Users/silas/workspace/planloom/web/tests/goal-tasks-browser.spec.ts:148>)。
- 原始检测 `4x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### 异步函数体缺少显式 await

- 编号 `smells::tests/history-business-sources.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/history-business-sources.spec.ts:39](</Users/silas/workspace/planloom/web/tests/history-business-sources.spec.ts:39>)。
- 源码证据 `const carrier = async (name: string) => (await data('POST', '/days/2026-11-16/unplanned-activities', {` [web/tests/history-business-sources.spec.ts:39](</Users/silas/workspace/planloom/web/tests/history-business-sources.spec.ts:39>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 数字字面量缺少业务语义

- 编号 `smells::tests/history-business-sources.spec.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/history-business-sources.spec.ts:131](</Users/silas/workspace/planloom/web/tests/history-business-sources.spec.ts:131>)。
- 源码证据 `const folder = viewport.width === 1440 ? 'wide-formal' : 'narrow-formal'` [web/tests/history-business-sources.spec.ts:131](</Users/silas/workspace/planloom/web/tests/history-business-sources.spec.ts:131>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### sort() 使用默认顺序

- 编号 `smells::tests/integration-claude.spec.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/integration-claude.spec.ts:104](</Users/silas/workspace/planloom/web/tests/integration-claude.spec.ts:104>)。
- 源码证据 `const skillsBefore = (await readdir(resolve(project, '.claude/skills'))).sort()` [web/tests/integration-claude.spec.ts:104](</Users/silas/workspace/planloom/web/tests/integration-claude.spec.ts:104>)；`skills: { before: skillsBefore, after: (await readdir(resolve(project, '.claude/skills'))).sort() },` [web/tests/integration-claude.spec.ts:205](</Users/silas/workspace/planloom/web/tests/integration-claude.spec.ts:205>)。
- 原始检测 `2x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### 输出错误日志后继续执行

- 编号 `smells::tests/integrations.spec.ts::console_error_no_throw`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/integrations.spec.ts:69](</Users/silas/workspace/planloom/web/tests/integrations.spec.ts:69>)。
- 源码证据 `console.error(${JSON.stringify(isolatedSecret)});` [web/tests/integrations.spec.ts:69](</Users/silas/workspace/planloom/web/tests/integrations.spec.ts:69>)。
- 原始检测 `1x console.error without throw/return`。
- 建议 确认调用方依靠返回值、退出码或重试识别失败。需要阻断的路径保留 cause 并向调用方传播，诊断日志按既有策略留在边界。

### sort() 使用默认顺序

- 编号 `smells::tests/integrations.spec.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/integrations.spec.ts:662](</Users/silas/workspace/planloom/web/tests/integrations.spec.ts:662>)。
- 源码证据 `skills: (await readdir(directory)).sort(),` [web/tests/integrations.spec.ts:662](</Users/silas/workspace/planloom/web/tests/integrations.spec.ts:662>)；`releaseReferences: (await readdir(resolve(directory, reference))).filter(name => ['added.md', 'retired.md'].includes(name)).sort(),` [web/tests/integrations.spec.ts:666](</Users/silas/workspace/planloom/web/tests/integrations.spec.ts:666>)；`const clean = (await readdir(fixture.project)).sort()` [web/tests/integrations.spec.ts:673](</Users/silas/workspace/planloom/web/tests/integrations.spec.ts:673>)；`return Promise.all((await readdir(path)).sort().map(async name => [name, await readlink(resolve(path, name))]))` [web/tests/integrations.spec.ts:730](</Users/silas/workspace/planloom/web/tests/integrations.spec.ts:730>)。
- 原始检测 `4x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### 检测到 URL 字面量

- 编号 `smells::tests/isolated-server.ts::hardcoded_url`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/isolated-server.ts:85](</Users/silas/workspace/planloom/web/tests/isolated-server.ts:85>)。
- 源码证据 `const url = 'http://127.0.0.1:' + port` [web/tests/isolated-server.ts:85](</Users/silas/workspace/planloom/web/tests/isolated-server.ts:85>)。
- 原始检测 `1x Hardcoded URL in source code`。
- 建议 核对地址用途、环境归属和来源。真实环境端点使用现有配置，固定规范地址和评估夹具可以保留。

### 闭包嵌套较深

- 编号 `smells::tests/isolated-server.ts::nested_closure`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/isolated-server.ts:74](</Users/silas/workspace/planloom/web/tests/isolated-server.ts:74>)。
- 源码证据 `async function run(directory: string, output: string) {` [web/tests/isolated-server.ts:74](</Users/silas/workspace/planloom/web/tests/isolated-server.ts:74>)。
- 原始检测 `1x Deeply nested closures — extract to module level`。
- 建议 沿该行梳理闭包捕获和执行顺序。把不依赖局部状态的转换提为具名函数，保留必要的作用域与状态边界。

### 检测到 URL 字面量

- 编号 `smells::tests/outcome-evidence-browser.spec.ts::hardcoded_url`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/outcome-evidence-browser.spec.ts:80](</Users/silas/workspace/planloom/web/tests/outcome-evidence-browser.spec.ts:80>)。
- 源码证据 `await data('PUT', proofPath, { baseVersion: condition.version, content: '最初的笔记', linkUrl: 'https://example.com/original' })` [web/tests/outcome-evidence-browser.spec.ts:80](</Users/silas/workspace/planloom/web/tests/outcome-evidence-browser.spec.ts:80>)；`const originalSource = await conflict.getByRole('link', { name: 'https://example.com/original' }).getAttribute('href')` [web/tests/outcome-evidence-browser.spec.ts:93](</Users/silas/workspace/planloom/web/tests/outcome-evidence-browser.spec.ts:93>)。
- 原始检测 `2x Hardcoded URL in source code`。
- 建议 核对地址用途、环境归属和来源。真实环境端点使用现有配置，固定规范地址和评估夹具可以保留。

### 异步函数体缺少显式 await

- 编号 `smells::tests/pending-change-browser.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/pending-change-browser.spec.ts:15](</Users/silas/workspace/planloom/web/tests/pending-change-browser.spec.ts:15>)。
- 源码证据 `const propose = async (baseVersion: number) => (await data('PATCH', milestonePath, {` [web/tests/pending-change-browser.spec.ts:15](</Users/silas/workspace/planloom/web/tests/pending-change-browser.spec.ts:15>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 异步函数体缺少显式 await

- 编号 `smells::tests/permanent-execution-deletion.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/permanent-execution-deletion.spec.ts:69](</Users/silas/workspace/planloom/web/tests/permanent-execution-deletion.spec.ts:69>)。
- 源码证据 `async function planForDeletion(page: Page, service: Parameters<typeof goalTestSession>[1],` [web/tests/permanent-execution-deletion.spec.ts:69](</Users/silas/workspace/planloom/web/tests/permanent-execution-deletion.spec.ts:69>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 数字字面量缺少业务语义

- 编号 `smells::tests/permanent-execution-deletion.spec.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/permanent-execution-deletion.spec.ts:217](</Users/silas/workspace/planloom/web/tests/permanent-execution-deletion.spec.ts:217>)。
- 源码证据 `if (viewport.width === 1440) {` [web/tests/permanent-execution-deletion.spec.ts:217](</Users/silas/workspace/planloom/web/tests/permanent-execution-deletion.spec.ts:217>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 检测到 URL 字面量

- 编号 `smells::tests/repetition-settings.spec.ts::hardcoded_url`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/repetition-settings.spec.ts:46](</Users/silas/workspace/planloom/web/tests/repetition-settings.spec.ts:46>)。
- 源码证据 `foreignOrigin: await denied({ Origin: 'https://example.invalid', 'Sec-Fetch-Site': 'cross-site' }),` [web/tests/repetition-settings.spec.ts:46](</Users/silas/workspace/planloom/web/tests/repetition-settings.spec.ts:46>)。
- 原始检测 `1x Hardcoded URL in source code`。
- 建议 核对地址用途、环境归属和来源。真实环境端点使用现有配置，固定规范地址和评估夹具可以保留。

### 检测到 URL 字面量

- 编号 `smells::tests/request-protection.spec.ts::hardcoded_url`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/request-protection.spec.ts:24](</Users/silas/workspace/planloom/web/tests/request-protection.spec.ts:24>)。
- 源码证据 `headers: { Origin: 'https://example.invalid', 'Sec-Fetch-Site': 'cross-site' },` [web/tests/request-protection.spec.ts:24](</Users/silas/workspace/planloom/web/tests/request-protection.spec.ts:24>)；`headers: { Origin: 'https://example.invalid', 'Sec-Fetch-Site': 'cross-site' },` [web/tests/request-protection.spec.ts:27](</Users/silas/workspace/planloom/web/tests/request-protection.spec.ts:27>)；`const origin = await rejection(await send({ ...sameOrigin, Origin: 'https://example.invalid' }))` [web/tests/request-protection.spec.ts:81](</Users/silas/workspace/planloom/web/tests/request-protection.spec.ts:81>)。
- 原始检测 `3x Hardcoded URL in source code`。
- 建议 核对地址用途、环境归属和来源。真实环境端点使用现有配置，固定规范地址和评估夹具可以保留。

### sort() 使用默认顺序

- 编号 `smells::tests/request-protection.spec.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/request-protection.spec.ts:41](</Users/silas/workspace/planloom/web/tests/request-protection.spec.ts:41>)。
- 源码证据 `dataFields: Object.keys((await allowHealth.json()).data).sort(),` [web/tests/request-protection.spec.ts:41](</Users/silas/workspace/planloom/web/tests/request-protection.spec.ts:41>)；`return { status: data.status, fields: Object.keys(data).sort(), remainsWebOnly: await rejection(webOnly) }` [web/tests/request-protection.spec.ts:122](</Users/silas/workspace/planloom/web/tests/request-protection.spec.ts:122>)。
- 原始检测 `2x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### 异步函数体缺少显式 await

- 编号 `smells::tests/review-sequence.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/review-sequence.spec.ts:21](</Users/silas/workspace/planloom/web/tests/review-sequence.spec.ts:21>)。
- 源码证据 `async function reviewFixture(page: Page, service: { url: string; workspace: string; mcpToken: () => Promise<string> },` [web/tests/review-sequence.spec.ts:21](</Users/silas/workspace/planloom/web/tests/review-sequence.spec.ts:21>)；`const detail = async (headers: Record<string, string> = web) =>` [web/tests/review-sequence.spec.ts:36](</Users/silas/workspace/planloom/web/tests/review-sequence.spec.ts:36>)。
- 原始检测 `2x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 异步函数体缺少显式 await

- 编号 `smells::tests/rule-history.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/rule-history.spec.ts:26](</Users/silas/workspace/planloom/web/tests/rule-history.spec.ts:26>)。
- 源码证据 `const read = async (query = '', channel?: Record<string, string>): Promise<HistoryPage> =>` [web/tests/rule-history.spec.ts:26](</Users/silas/workspace/planloom/web/tests/rule-history.spec.ts:26>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 异步函数体缺少显式 await

- 编号 `smells::tests/rules-http.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/rules-http.spec.ts:6](</Users/silas/workspace/planloom/web/tests/rules-http.spec.ts:6>)。
- 源码证据 `async function connect(page: Page, service: { url: string; workspace: string; mcpToken: () => Promise<string> }) {` [web/tests/rules-http.spec.ts:6](</Users/silas/workspace/planloom/web/tests/rules-http.spec.ts:6>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 数字字面量缺少业务语义

- 编号 `smells::tests/rules-visual.spec.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/rules-visual.spec.ts:85](</Users/silas/workspace/planloom/web/tests/rules-visual.spec.ts:85>)。
- 源码证据 `if (viewport.width === 390 \|\| viewport.width === 1280) {` [web/tests/rules-visual.spec.ts:85](</Users/silas/workspace/planloom/web/tests/rules-visual.spec.ts:85>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 检测到空或占位函数

- 编号 `smells::tests/runtime-settings.spec.ts::stub_function`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/runtime-settings.spec.ts:30](</Users/silas/workspace/planloom/web/tests/runtime-settings.spec.ts:30>)。
- 源码证据 `let release = () => {}` [web/tests/runtime-settings.spec.ts:30](</Users/silas/workspace/planloom/web/tests/runtime-settings.spec.ts:30>)；`let rejectRead = () => {}` [web/tests/runtime-settings.spec.ts:141](</Users/silas/workspace/planloom/web/tests/runtime-settings.spec.ts:141>)；`let release = () => {}` [web/tests/runtime-settings.spec.ts:192](</Users/silas/workspace/planloom/web/tests/runtime-settings.spec.ts:192>)。
- 原始检测 `3x Stub function (body is empty/return-only)`。
- 建议 查看调用方是否明确要求空回调或测试替身。真实调用路径上的占位函数应实现或移除，合法适配点可写清意图。

### 异步函数体缺少显式 await

- 编号 `smells::tests/s2-journey.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/s2-journey.spec.ts:14](</Users/silas/workspace/planloom/web/tests/s2-journey.spec.ts:14>)。
- 源码证据 `async function read<T>(response: APIResponse \| Response): Promise<{ status: number; code: string; data: T }> {` [web/tests/s2-journey.spec.ts:14](</Users/silas/workspace/planloom/web/tests/s2-journey.spec.ts:14>)；`const webGet = async <T>(path: string) => (await read<T>(await page.request.get(service.url + '/api' + path, { headers: web }))).data` [web/tests/s2-journey.spec.ts:43](</Users/silas/workspace/planloom/web/tests/s2-journey.spec.ts:43>)；`const mcpWrite = async <T>(method: string, path: string, key: string, data: object) =>` [web/tests/s2-journey.spec.ts:45](</Users/silas/workspace/planloom/web/tests/s2-journey.spec.ts:45>)。
- 原始检测 `3x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### sort() 使用默认顺序

- 编号 `smells::tests/s2-journey.spec.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/s2-journey.spec.ts:198](</Users/silas/workspace/planloom/web/tests/s2-journey.spec.ts:198>)。
- 源码证据 `mcp: { goal: [created.status, created.code, created.data.goal.goal.name, Object.keys(ids).sort()],` [web/tests/s2-journey.spec.ts:198](</Users/silas/workspace/planloom/web/tests/s2-journey.spec.ts:198>)。
- 原始检测 `1x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### 异步函数体缺少显式 await

- 编号 `smells::tests/schedule-direct-edit.spec.ts::async_no_await`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/schedule-direct-edit.spec.ts:408](</Users/silas/workspace/planloom/web/tests/schedule-direct-edit.spec.ts:408>)。
- 源码证据 `const getTemplate = async () => (await data('GET', '/schedule')).template` [web/tests/schedule-direct-edit.spec.ts:408](</Users/silas/workspace/planloom/web/tests/schedule-direct-edit.spec.ts:408>)。
- 原始检测 `1x Async functions without await`。
- 建议 核对调用方是否要求 Promise 返回及同步异常转拒绝的语义。仅在保持契约时简化 async，否则保留这一签名。

### 数字字面量缺少业务语义

- 编号 `smells::tests/schedule-direct-edit.spec.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/schedule-direct-edit.spec.ts:33](</Users/silas/workspace/planloom/web/tests/schedule-direct-edit.spec.ts:33>)。
- 源码证据 `const deadline = performance.now() + 1500` [web/tests/schedule-direct-edit.spec.ts:33](</Users/silas/workspace/planloom/web/tests/schedule-direct-edit.spec.ts:33>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 使用非空断言

- 编号 `smells::tests/schedule-direct-edit.spec.ts::non_null_assert`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/schedule-direct-edit.spec.ts:579](</Users/silas/workspace/planloom/web/tests/schedule-direct-edit.spec.ts:579>)。
- 源码证据 `fullDay: Math.round(node.parentElement!.getBoundingClientRect().height),` [web/tests/schedule-direct-edit.spec.ts:579](</Users/silas/workspace/planloom/web/tests/schedule-direct-edit.spec.ts:579>)。
- 原始检测 `1x Non-null assertions (!.)`。
- 建议 追踪此值来自数据、DOM 或夹具的哪一层。无可靠先验时在边界校验，已有不变量时用显式收窄让类型系统识别。

### 数字字面量缺少业务语义

- 编号 `smells::tests/schedule-visual.spec.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/schedule-visual.spec.ts:229](</Users/silas/workspace/planloom/web/tests/schedule-visual.spec.ts:229>)。
- 源码证据 `` if (width !== 1280) await page.screenshot({ path: info.outputPath(`schedule-cell-editor-${width}.png`), animations: 'disabled' }); `` [web/tests/schedule-visual.spec.ts:229](</Users/silas/workspace/planloom/web/tests/schedule-visual.spec.ts:229>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 数字字面量缺少业务语义

- 编号 `smells::tests/settings-visual.spec.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/settings-visual.spec.ts:96](</Users/silas/workspace/planloom/web/tests/settings-visual.spec.ts:96>)。
- 源码证据 `const left = (width - 1120) / 2 - 8;` [web/tests/settings-visual.spec.ts:96](</Users/silas/workspace/planloom/web/tests/settings-visual.spec.ts:96>)；`const region = { left, right: left + 1136, top: 82, bottom: 200 };` [web/tests/settings-visual.spec.ts:97](</Users/silas/workspace/planloom/web/tests/settings-visual.spec.ts:97>)。
- 原始检测 `2x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 使用非空断言

- 编号 `smells::tests/sidebar-wheel.ts::non_null_assert`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/sidebar-wheel.ts:10](</Users/silas/workspace/planloom/web/tests/sidebar-wheel.ts:10>)。
- 源码证据 `const main = parent.firstElementChild!.getBoundingClientRect()` [web/tests/sidebar-wheel.ts:10](</Users/silas/workspace/planloom/web/tests/sidebar-wheel.ts:10>)。
- 原始检测 `1x Non-null assertions (!.)`。
- 建议 追踪此值来自数据、DOM 或夹具的哪一层。无可靠先验时在边界校验，已有不变量时用显式收窄让类型系统识别。

### 数字字面量缺少业务语义

- 编号 `smells::tests/stats-analysis.spec.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/stats-analysis.spec.ts:159](</Users/silas/workspace/planloom/web/tests/stats-analysis.spec.ts:159>)。
- 源码证据 `await page.setViewportSize({ width, height: width === 1280 ? 1050 : 900 });` [web/tests/stats-analysis.spec.ts:159](</Users/silas/workspace/planloom/web/tests/stats-analysis.spec.ts:159>)；`if (width === 1280 \|\| width === 320) {` [web/tests/stats-analysis.spec.ts:169](</Users/silas/workspace/planloom/web/tests/stats-analysis.spec.ts:169>)；`visual.push({ width, withinTolerance: measurement.differingPixels <= 1000 });` [web/tests/stats-analysis.spec.ts:174](</Users/silas/workspace/planloom/web/tests/stats-analysis.spec.ts:174>)。
- 原始检测 `3x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 数字字面量缺少业务语义

- 编号 `smells::tests/task-detail-visual.spec.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/task-detail-visual.spec.ts:26](</Users/silas/workspace/planloom/web/tests/task-detail-visual.spec.ts:26>)。
- 源码证据 `if (size.width === 1280 \|\| size.width === 390) {` [web/tests/task-detail-visual.spec.ts:26](</Users/silas/workspace/planloom/web/tests/task-detail-visual.spec.ts:26>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 使用非空断言

- 编号 `smells::tests/task-detail-visual.spec.ts::non_null_assert`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/task-detail-visual.spec.ts:32](</Users/silas/workspace/planloom/web/tests/task-detail-visual.spec.ts:32>)。
- 源码证据 `const main = node.firstElementChild!.getBoundingClientRect()` [web/tests/task-detail-visual.spec.ts:32](</Users/silas/workspace/planloom/web/tests/task-detail-visual.spec.ts:32>)；`const aside = node.lastElementChild!.getBoundingClientRect()` [web/tests/task-detail-visual.spec.ts:33](</Users/silas/workspace/planloom/web/tests/task-detail-visual.spec.ts:33>)。
- 原始检测 `2x Non-null assertions (!.)`。
- 建议 追踪此值来自数据、DOM 或夹具的哪一层。无可靠先验时在边界校验，已有不变量时用显式收窄让类型系统识别。

### 数字字面量缺少业务语义

- 编号 `smells::tests/task-execution-history.spec.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/task-execution-history.spec.ts:82](</Users/silas/workspace/planloom/web/tests/task-execution-history.spec.ts:82>)。
- 源码证据 `const folder = viewport.width === 1440 ? 'formal' : 'narrow-formal'` [web/tests/task-execution-history.spec.ts:82](</Users/silas/workspace/planloom/web/tests/task-execution-history.spec.ts:82>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 数字字面量缺少业务语义

- 编号 `smells::tests/task-execution.spec.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/task-execution.spec.ts:800](</Users/silas/workspace/planloom/web/tests/task-execution.spec.ts:800>)。
- 源码证据 `const folder = width === 1440 ? 'formal' : 'narrow-formal'` [web/tests/task-execution.spec.ts:800](</Users/silas/workspace/planloom/web/tests/task-execution.spec.ts:800>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### 使用非空断言

- 编号 `smells::tests/task-execution.spec.ts::non_null_assert`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/task-execution.spec.ts:652](</Users/silas/workspace/planloom/web/tests/task-execution.spec.ts:652>)。
- 源码证据 `await read('DELETE', plan + '?basePlanVersion=' + day.formalPlan!.planVersion)` [web/tests/task-execution.spec.ts:652](</Users/silas/workspace/planloom/web/tests/task-execution.spec.ts:652>)。
- 原始检测 `1x Non-null assertions (!.)`。
- 建议 追踪此值来自数据、DOM 或夹具的哪一层。无可靠先验时在边界校验，已有不变量时用显式收窄让类型系统识别。

### sort() 使用默认顺序

- 编号 `smells::tests/task-execution.spec.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/task-execution.spec.ts:189](</Users/silas/workspace/planloom/web/tests/task-execution.spec.ts:189>)。
- 源码证据 `return rows.map(row => [row.task.name, row.status]).sort()` [web/tests/task-execution.spec.ts:189](</Users/silas/workspace/planloom/web/tests/task-execution.spec.ts:189>)；`const switched = [await replace(3), (await current()).sort()]` [web/tests/task-execution.spec.ts:248](</Users/silas/workspace/planloom/web/tests/task-execution.spec.ts:248>)；`return rows.items.map(value => value.name).sort()` [web/tests/task-execution.spec.ts:264](</Users/silas/workspace/planloom/web/tests/task-execution.spec.ts:264>)；`entryKeys: Object.keys(content.recentExecutionDays[0].entries[0]).sort(),` [web/tests/task-execution.spec.ts:318](</Users/silas/workspace/planloom/web/tests/task-execution.spec.ts:318>)；`row.blockedActions.filter(action => action.reason === 'TASK_DELETED').map(action => action.action).sort()` [web/tests/task-execution.spec.ts:945](</Users/silas/workspace/planloom/web/tests/task-execution.spec.ts:945>)。
- 原始检测 `5x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### 检测到空或占位函数

- 编号 `smells::tests/task-execution.spec.ts::stub_function`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/task-execution.spec.ts:47](</Users/silas/workspace/planloom/web/tests/task-execution.spec.ts:47>)。
- 源码证据 `const task = (name: string, input: object = {}) =>` [web/tests/task-execution.spec.ts:47](</Users/silas/workspace/planloom/web/tests/task-execution.spec.ts:47>)；`let release = () => {}` [web/tests/task-execution.spec.ts:495](</Users/silas/workspace/planloom/web/tests/task-execution.spec.ts:495>)。
- 原始检测 `2x Stub function (body is empty/return-only)`。
- 建议 查看调用方是否明确要求空回调或测试替身。真实调用路径上的占位函数应实现或移除，合法适配点可写清意图。

### 检测到 URL 字面量

- 编号 `smells::tests/tasks-http.spec.ts::hardcoded_url`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/tasks-http.spec.ts:221](</Users/silas/workspace/planloom/web/tests/tasks-http.spec.ts:221>)。
- 源码证据 `read(webCsrfMissing), read(mcp), read(mcpInvalid), read({ Origin: 'https://example.invalid' }),` [web/tests/tasks-http.spec.ts:221](</Users/silas/workspace/planloom/web/tests/tasks-http.spec.ts:221>)。
- 原始检测 `1x Hardcoded URL in source code`。
- 建议 核对地址用途、环境归属和来源。真实环境端点使用现有配置，固定规范地址和评估夹具可以保留。

### 数字字面量缺少业务语义

- 编号 `smells::tests/unplanned-review-link.spec.ts::magic_number`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/unplanned-review-link.spec.ts:169](</Users/silas/workspace/planloom/web/tests/unplanned-review-link.spec.ts:169>)。
- 源码证据 `const folder = viewport.width === 1440 ? 'candidate' : 'narrow-candidate'` [web/tests/unplanned-review-link.spec.ts:169](</Users/silas/workspace/planloom/web/tests/unplanned-review-link.spec.ts:169>)。
- 原始检测 `1x Magic numbers (>1000 in logic)`。
- 建议 对照该行上下文查明数字的名称、单位和归属。仅将业务阈值或重复约束提为命名常量，保留自明的索引和布局值。

### sort() 使用默认顺序

- 编号 `smells::tests/workspace-availability.spec.ts::sort_no_comparator`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/workspace-availability.spec.ts:56](</Users/silas/workspace/planloom/web/tests/workspace-availability.spec.ts:56>)。
- 源码证据 `return { status: health.status, keys: Object.keys(health).sort(), http: read.status(), workspace: data.status,` [web/tests/workspace-availability.spec.ts:56](</Users/silas/workspace/planloom/web/tests/workspace-availability.spec.ts:56>)。
- 原始检测 `1x .sort() without comparator function`。
- 建议 确认当前元素类型和排序要求。数值、日期或对象应显式指定比较函数。快照键和固定字符串标识符可保留明确的默认字典序。

### 检测到 URL 字面量

- 编号 `smells::tests/workspace-recovery.spec.ts::hardcoded_url`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/workspace-recovery.spec.ts:38](</Users/silas/workspace/planloom/web/tests/workspace-recovery.spec.ts:38>)。
- 源码证据 `await attachment.fill('https://example.test/proof')` [web/tests/workspace-recovery.spec.ts:38](</Users/silas/workspace/planloom/web/tests/workspace-recovery.spec.ts:38>)。
- 原始检测 `1x Hardcoded URL in source code`。
- 建议 核对地址用途、环境归属和来源。真实环境端点使用现有配置，固定规范地址和评估夹具可以保留。

### 检测到 URL 字面量

- 编号 `smells::vite.config.ts::hardcoded_url`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/vite.config.ts:6](</Users/silas/workspace/planloom/web/vite.config.ts:6>)。
- 源码证据 `const backend = new URL(process.env.PLANLOOM_DEV_API ?? 'http://127.0.0.1:18080');` [web/vite.config.ts:6](</Users/silas/workspace/planloom/web/vite.config.ts:6>)。
- 原始检测 `1x Hardcoded URL in source code`。
- 建议 核对地址用途、环境归属和来源。真实环境端点使用现有配置，固定规范地址和评估夹具可以保留。

## 文件结构与复杂度（44 条）

### 文件结构与复杂度

- 编号 `structural::src/features/audit/components/EntityHistory.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/audit/components/EntityHistory.tsx](</Users/silas/workspace/planloom/web/src/features/audit/components/EntityHistory.tsx>)。
- 源码证据 `export function HistoryCard({ type, id, entries }: { type: 'GOAL' \| 'TASK'; id: string; entries: HistoryEntry[] }) {` [web/src/features/audit/components/EntityHistory.tsx:12](</Users/silas/workspace/planloom/web/src/features/audit/components/EntityHistory.tsx:12>)。
- 文件行数 115。复杂度指标 未提供分项
- 检测到职责 jsx_rendering, data_fetching, data_transforms(4)
- 原始检测 `Large file: mixed: jsx_rendering, data_fetching, data_transforms(4)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/dayplan/components/DayDialog.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/dayplan/components/DayDialog.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayDialog.tsx>)。
- 源码证据 `type DayCommandRecovery, type DayRequest,` [web/src/features/dayplan/components/DayDialog.tsx:21](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayDialog.tsx:21>)。
- 文件行数 548。复杂度指标 未提供分项
- 原始检测 `Large file: large (548 LOC) / 21 hooks (4 useEffects, 9 useStates)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/dayplan/components/ExceptionEditor.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/dayplan/components/ExceptionEditor.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/ExceptionEditor.tsx>)。
- 源码证据 `type ExceptionChange =` [web/src/features/dayplan/components/ExceptionEditor.tsx:19](</Users/silas/workspace/planloom/web/src/features/dayplan/components/ExceptionEditor.tsx:19>)。
- 文件行数 239。复杂度指标 未提供分项
- 检测到职责 jsx_rendering, data_fetching, data_transforms(9)
- 原始检测 `Large file: mixed: jsx_rendering, data_fetching, data_transforms(9)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/dayplan/pages/DayDraftPage.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/dayplan/pages/DayDraftPage.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayDraftPage.tsx>)。
- 源码证据 `const changeLabels: Record<DraftChangeKind, string> = {` [web/src/features/dayplan/pages/DayDraftPage.tsx:23](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayDraftPage.tsx:23>)。
- 文件行数 368。复杂度指标 未提供分项
- 检测到职责 jsx_rendering, data_fetching, data_transforms(14)
- 原始检测 `Large file: mixed: jsx_rendering, data_fetching, data_transforms(14)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/dayplan/pages/DayPlanPage.tsx`。核对状态 **待核查**。扫描状态 `open`，T4，工具置信度 `high`。
- 涉及 [web/src/features/dayplan/pages/DayPlanPage.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayPlanPage.tsx>)。
- 源码证据 `interface HistoryState {` [web/src/features/dayplan/pages/DayPlanPage.tsx:30](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayPlanPage.tsx:30>)。
- 文件行数 673。复杂度指标 27 imports、destructure w/9 props、4 inline types、16 useRefs
- 检测到职责 jsx_rendering, data_fetching, data_transforms(9)
- 原始检测 `Large file: large (673 LOC) / complexity score 34 / 26 hooks (7 useStates, 26 total hooks) / mixed: jsx_rendering, data_fetching, data_transforms(9)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/dayreview/pages/DayReviewPage.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/dayreview/pages/DayReviewPage.tsx](</Users/silas/workspace/planloom/web/src/features/dayreview/pages/DayReviewPage.tsx>)。
- 源码证据 `export function DayReviewPage({ date }: { date: string }) {` [web/src/features/dayreview/pages/DayReviewPage.tsx:24](</Users/silas/workspace/planloom/web/src/features/dayreview/pages/DayReviewPage.tsx:24>)。
- 文件行数 354。复杂度指标 未提供分项
- 检测到职责 jsx_rendering, data_fetching, data_transforms(15)
- 原始检测 `Large file: mixed: jsx_rendering, data_fetching, data_transforms(15)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/decision/components/DecisionSection.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/decision/components/DecisionSection.tsx](</Users/silas/workspace/planloom/web/src/features/decision/components/DecisionSection.tsx>)。
- 源码证据 `const statusLabel = { PENDING: '待处理', CONFIRMED: '已确认', SKIPPED: '跳过' };` [web/src/features/decision/components/DecisionSection.tsx:11](</Users/silas/workspace/planloom/web/src/features/decision/components/DecisionSection.tsx:11>)。
- 文件行数 118。复杂度指标 未提供分项
- 检测到职责 jsx_rendering, data_fetching, data_transforms(3)
- 原始检测 `Large file: mixed: jsx_rendering, data_fetching, data_transforms(3)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/execution/components/ExecutionDetails.tsx`。核对状态 **待核查**。扫描状态 `open`，T4，工具置信度 `high`。
- 涉及 [web/src/features/execution/components/ExecutionDetails.tsx](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx>)。
- 源码证据 `type QuickFeedbackVO, type UnplannedActivityVO } from '../types/execution';` [web/src/features/execution/components/ExecutionDetails.tsx:28](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:28>)。
- 文件行数 1452。复杂度指标 31 imports、destructure w/19 props、11 inline types、11 useRefs
- 检测到职责 jsx_rendering, data_fetching, data_transforms(17)
- 原始检测 `Large file: large (1452 LOC) / complexity score 45 / 23 hooks (10 useStates, 23 custom hooks) / mixed: jsx_rendering, data_fetching, data_transforms(17)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/execution/components/UnplannedActivityDeletion.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/execution/components/UnplannedActivityDeletion.tsx](</Users/silas/workspace/planloom/web/src/features/execution/components/UnplannedActivityDeletion.tsx>)。
- 源码证据 `const blockers: Record<UnplannedActivityDeletionPreviewVO['blockedReasons'][number], string> = {` [web/src/features/execution/components/UnplannedActivityDeletion.tsx:14](</Users/silas/workspace/planloom/web/src/features/execution/components/UnplannedActivityDeletion.tsx:14>)。
- 文件行数 194。复杂度指标 未提供分项
- 原始检测 `Large file: 11 hooks (7 useStates, 11 total hooks)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/goal/components/GoalEditDialog.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/components/GoalEditDialog.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalEditDialog.tsx>)。
- 源码证据 `const labels = {` [web/src/features/goal/components/GoalEditDialog.tsx:21](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalEditDialog.tsx:21>)。
- 文件行数 351。复杂度指标 未提供分项
- 原始检测 `Large file: 19 hooks (13 useStates, 19 total hooks)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/goal/components/GoalPhasePanel.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/components/GoalPhasePanel.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalPhasePanel.tsx>)。
- 源码证据 `export function GoalPhasePanel({ goalId, phase, phases, milestones, sidebar, onViewMilestone, onDeleted, onApplied }: {` [web/src/features/goal/components/GoalPhasePanel.tsx:9](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalPhasePanel.tsx:9>)。
- 文件行数 159。复杂度指标 未提供分项
- 原始检测 `Large file: 12 hooks (5 useStates, 12 total hooks)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/goal/components/OutcomeEvidence.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/components/OutcomeEvidence.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/OutcomeEvidence.tsx>)。
- 源码证据 `type Evidence = NonNullable<OutcomeCondition['evidence']>;` [web/src/features/goal/components/OutcomeEvidence.tsx:19](</Users/silas/workspace/planloom/web/src/features/goal/components/OutcomeEvidence.tsx:19>)。
- 文件行数 370。复杂度指标 未提供分项
- 检测到职责 jsx_rendering, data_fetching, data_transforms(4)
- 原始检测 `Large file: 10 hooks (6 useStates, 10 total hooks) / mixed: jsx_rendering, data_fetching, data_transforms(4)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/goal/components/RouteDeletionDialog.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/components/RouteDeletionDialog.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/RouteDeletionDialog.tsx>)。
- 源码证据 `type Props<Kind extends DeletionTarget['kind']> = {` [web/src/features/goal/components/RouteDeletionDialog.tsx:17](</Users/silas/workspace/planloom/web/src/features/goal/components/RouteDeletionDialog.tsx:17>)。
- 文件行数 308。复杂度指标 未提供分项
- 检测到职责 jsx_rendering, data_fetching, data_transforms(10)
- 原始检测 `Large file: 15 hooks (7 useStates, 15 total hooks) / mixed: jsx_rendering, data_fetching, data_transforms(10)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/goal/pages/GoalDetailPage.tsx`。核对状态 **待核查**。扫描状态 `open`，T4，工具置信度 `high`。
- 涉及 [web/src/features/goal/pages/GoalDetailPage.tsx](</Users/silas/workspace/planloom/web/src/features/goal/pages/GoalDetailPage.tsx>)。
- 源码证据 `type RouteDeleted = (target: { kind: 'phase' \| 'milestone'; name: string }) => void;` [web/src/features/goal/pages/GoalDetailPage.tsx:39](</Users/silas/workspace/planloom/web/src/features/goal/pages/GoalDetailPage.tsx:39>)。
- 文件行数 407。复杂度指标 35 imports、destructure w/9 props
- 检测到职责 jsx_rendering, data_fetching, data_transforms(10)
- 原始检测 `Large file: complexity score 21 / 13 hooks (7 useStates, 13 total hooks) / mixed: jsx_rendering, data_fetching, data_transforms(10)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/goal/pages/GoalListPage.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/pages/GoalListPage.tsx](</Users/silas/workspace/planloom/web/src/features/goal/pages/GoalListPage.tsx>)。
- 源码证据 `const unfiltered = { status: 'all', includeArchived: true } as const;` [web/src/features/goal/pages/GoalListPage.tsx:23](</Users/silas/workspace/planloom/web/src/features/goal/pages/GoalListPage.tsx:23>)。
- 文件行数 252。复杂度指标 未提供分项
- 检测到职责 jsx_rendering, data_fetching, data_transforms(5)
- 原始检测 `Large file: 10 hooks (4 useEffects, 10 custom hooks) / mixed: jsx_rendering, data_fetching, data_transforms(5)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/integration/components/IntegrationPanel.tsx`。核对状态 **待核查**。扫描状态 `open`，T4，工具置信度 `high`。
- 涉及 [web/src/features/integration/components/IntegrationPanel.tsx](</Users/silas/workspace/planloom/web/src/features/integration/components/IntegrationPanel.tsx>)。
- 源码证据 `const kinds: IntegrationKind[] = ['MCP', 'SKILL'];` [web/src/features/integration/components/IntegrationPanel.tsx:25](</Users/silas/workspace/planloom/web/src/features/integration/components/IntegrationPanel.tsx:25>)。
- 文件行数 605。复杂度指标 未提供分项
- 检测到职责 jsx_rendering, data_fetching, data_transforms(18)
- 原始检测 `Large file: large (605 LOC) / 25 hooks (11 useStates, 25 total hooks) / mixed: jsx_rendering, data_fetching, data_transforms(18)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/pendingchange/components/PendingChangeCard.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/pendingchange/components/PendingChangeCard.tsx](</Users/silas/workspace/planloom/web/src/features/pendingchange/components/PendingChangeCard.tsx>)。
- 源码证据 `export function PendingChangeCard<T extends PendingChange>({ change, label, onResult, onDismiss, onReviewLockChange,` [web/src/features/pendingchange/components/PendingChangeCard.tsx:10](</Users/silas/workspace/planloom/web/src/features/pendingchange/components/PendingChangeCard.tsx:10>)。
- 文件行数 184。复杂度指标 未提供分项
- 原始检测 `Large file: 12 hooks (7 useStates, 12 total hooks)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/repetition/components/TaskReviewPanel.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/repetition/components/TaskReviewPanel.tsx](</Users/silas/workspace/planloom/web/src/features/repetition/components/TaskReviewPanel.tsx>)。
- 源码证据 `const statuses = { ACTIVE: '进行中', PAUSED: '已暂停', ENDED: '已结束', VOIDED: '已作废' } as const;` [web/src/features/repetition/components/TaskReviewPanel.tsx:16](</Users/silas/workspace/planloom/web/src/features/repetition/components/TaskReviewPanel.tsx:16>)。
- 文件行数 202。复杂度指标 未提供分项
- 检测到职责 jsx_rendering, data_fetching, data_transforms(6)
- 原始检测 `Large file: mixed: jsx_rendering, data_fetching, data_transforms(6)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/rule/components/RuleActionDialog.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/rule/components/RuleActionDialog.tsx](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleActionDialog.tsx>)。
- 源码证据 `const labels = {` [web/src/features/rule/components/RuleActionDialog.tsx:18](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleActionDialog.tsx:18>)。
- 文件行数 174。复杂度指标 未提供分项
- 检测到职责 jsx_rendering, data_fetching, data_transforms(6)
- 原始检测 `Large file: mixed: jsx_rendering, data_fetching, data_transforms(6)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/rule/components/RuleTextDialog.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/rule/components/RuleTextDialog.tsx](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleTextDialog.tsx>)。
- 源码证据 `type Conflict = NonNullable<Problem['versionConflict']>;` [web/src/features/rule/components/RuleTextDialog.tsx:14](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleTextDialog.tsx:14>)。
- 文件行数 142。复杂度指标 未提供分项
- 原始检测 `Large file: 10 hooks (5 useStates, 10 total hooks)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/schedule/components/SchedulePreferencesDialog.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/schedule/components/SchedulePreferencesDialog.tsx](</Users/silas/workspace/planloom/web/src/features/schedule/components/SchedulePreferencesDialog.tsx>)。
- 源码证据 `type Settings = Pick<SchedulePageVO, 'settings' \| 'repetitionSettings'>;` [web/src/features/schedule/components/SchedulePreferencesDialog.tsx:16](</Users/silas/workspace/planloom/web/src/features/schedule/components/SchedulePreferencesDialog.tsx:16>)。
- 文件行数 232。复杂度指标 未提供分项
- 检测到职责 jsx_rendering, data_fetching, data_transforms(5)
- 原始检测 `Large file: mixed: jsx_rendering, data_fetching, data_transforms(5)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/schedule/components/ScheduleWeekMatrix.tsx`。核对状态 **待核查**。扫描状态 `open`，T4，工具置信度 `high`。
- 涉及 [web/src/features/schedule/components/ScheduleWeekMatrix.tsx](</Users/silas/workspace/planloom/web/src/features/schedule/components/ScheduleWeekMatrix.tsx>)。
- 源码证据 `type GridCell, type GridSuggestion, type TemplateGrid,` [web/src/features/schedule/components/ScheduleWeekMatrix.tsx:12](</Users/silas/workspace/planloom/web/src/features/schedule/components/ScheduleWeekMatrix.tsx:12>)。
- 文件行数 596。复杂度指标 destructure w/19 props、5 useEffects、11 useRefs
- 原始检测 `Large file: large (596 LOC) / complexity score 27 / 23 hooks (5 useEffects, 7 useStates)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/schedule/components/TagManager.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/schedule/components/TagManager.tsx](</Users/silas/workspace/planloom/web/src/features/schedule/components/TagManager.tsx>)。
- 源码证据 `type TagAction =` [web/src/features/schedule/components/TagManager.tsx:29](</Users/silas/workspace/planloom/web/src/features/schedule/components/TagManager.tsx:29>)。
- 文件行数 255。复杂度指标 未提供分项
- 检测到职责 jsx_rendering, data_fetching, data_transforms(20)
- 原始检测 `Large file: mixed: jsx_rendering, data_fetching, data_transforms(20)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/settings/components/BusinessDayPanel.tsx`。核对状态 **待核查**。扫描状态 `open`，T4，工具置信度 `high`。
- 涉及 [web/src/features/settings/components/BusinessDayPanel.tsx](</Users/silas/workspace/planloom/web/src/features/settings/components/BusinessDayPanel.tsx>)。
- 源码证据 `const wholeHours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0') + ':00');` [web/src/features/settings/components/BusinessDayPanel.tsx:18](</Users/silas/workspace/planloom/web/src/features/settings/components/BusinessDayPanel.tsx:18>)。
- 文件行数 321。复杂度指标 16 imports、destructure w/16 props、7 inline types、8 useRefs
- 检测到职责 jsx_rendering, data_fetching, data_transforms(4)
- 原始检测 `Large file: complexity score 17 / 15 hooks (6 useStates, 15 total hooks) / mixed: jsx_rendering, data_fetching, data_transforms(4)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/settings/components/PlanningSpacePanel.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/settings/components/PlanningSpacePanel.tsx](</Users/silas/workspace/planloom/web/src/features/settings/components/PlanningSpacePanel.tsx>)。
- 源码证据 `type SpaceNotice = { label: string; title: string; path?: string; kind: 'error' \| 'warning'; changeLocation?: boolean };` [web/src/features/settings/components/PlanningSpacePanel.tsx:26](</Users/silas/workspace/planloom/web/src/features/settings/components/PlanningSpacePanel.tsx:26>)。
- 文件行数 361。复杂度指标 未提供分项
- 检测到职责 jsx_rendering, data_fetching, data_transforms(3)
- 原始检测 `Large file: 15 hooks (10 useStates, 15 total hooks) / mixed: jsx_rendering, data_fetching, data_transforms(3)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/stats/pages/StatsPage.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/stats/pages/StatsPage.tsx](</Users/silas/workspace/planloom/web/src/features/stats/pages/StatsPage.tsx>)。
- 源码证据 `const periods = [['DAY', '日'], ['WEEK', '周'], ['MONTH', '月']] as const;` [web/src/features/stats/pages/StatsPage.tsx:21](</Users/silas/workspace/planloom/web/src/features/stats/pages/StatsPage.tsx:21>)。
- 文件行数 258。复杂度指标 未提供分项
- 检测到职责 jsx_rendering, data_fetching, data_transforms(9)
- 原始检测 `Large file: mixed: jsx_rendering, data_fetching, data_transforms(9)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/task/components/TaskAttributionCorrection.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/task/components/TaskAttributionCorrection.tsx](</Users/silas/workspace/planloom/web/src/features/task/components/TaskAttributionCorrection.tsx>)。
- 源码证据 `const noGoal = '不归属任何目标';` [web/src/features/task/components/TaskAttributionCorrection.tsx:17](</Users/silas/workspace/planloom/web/src/features/task/components/TaskAttributionCorrection.tsx:17>)。
- 文件行数 188。复杂度指标 未提供分项
- 检测到职责 jsx_rendering, data_fetching, data_transforms(4)
- 原始检测 `Large file: 10 hooks (7 useStates, 10 total hooks) / mixed: jsx_rendering, data_fetching, data_transforms(4)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/task/components/TaskCompletionDialog.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/task/components/TaskCompletionDialog.tsx](</Users/silas/workspace/planloom/web/src/features/task/components/TaskCompletionDialog.tsx>)。
- 源码证据 `export type TaskCompletionAction = {` [web/src/features/task/components/TaskCompletionDialog.tsx:19](</Users/silas/workspace/planloom/web/src/features/task/components/TaskCompletionDialog.tsx:19>)。
- 文件行数 277。复杂度指标 未提供分项
- 检测到职责 jsx_rendering, data_fetching, data_transforms(4)
- 原始检测 `Large file: 12 hooks (5 useStates, 12 total hooks) / mixed: jsx_rendering, data_fetching, data_transforms(4)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/task/components/TaskEditDialog.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/task/components/TaskEditDialog.tsx](</Users/silas/workspace/planloom/web/src/features/task/components/TaskEditDialog.tsx>)。
- 源码证据 `const detailsFields = [` [web/src/features/task/components/TaskEditDialog.tsx:19](</Users/silas/workspace/planloom/web/src/features/task/components/TaskEditDialog.tsx:19>)。
- 文件行数 357。复杂度指标 未提供分项
- 原始检测 `Large file: 15 hooks (8 useStates, 15 total hooks)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/task/pages/TaskDetailPage.tsx`。核对状态 **待核查**。扫描状态 `open`，T4，工具置信度 `high`。
- 涉及 [web/src/features/task/pages/TaskDetailPage.tsx](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskDetailPage.tsx>)。
- 源码证据 `type TaskList, type TaskStatus, type TaskTransition,` [web/src/features/task/pages/TaskDetailPage.tsx:28](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskDetailPage.tsx:28>)。
- 文件行数 521。复杂度指标 29 imports、8 useRefs
- 检测到职责 jsx_rendering, data_fetching, data_transforms(21)
- 原始检测 `Large file: large (521 LOC) / complexity score 18 / 14 hooks (6 useStates, 9 custom hooks) / mixed: jsx_rendering, data_fetching, data_transforms(21)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/features/task/pages/TaskListPage.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/task/pages/TaskListPage.tsx](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskListPage.tsx>)。
- 源码证据 `const allGoals = { status: 'all', includeArchived: true } as const;` [web/src/features/task/pages/TaskListPage.tsx:17](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskListPage.tsx:17>)。
- 文件行数 195。复杂度指标 未提供分项
- 检测到职责 jsx_rendering, data_fetching, data_transforms(7)
- 原始检测 `Large file: mixed: jsx_rendering, data_fetching, data_transforms(7)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::src/layouts/MainLayout.tsx`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/layouts/MainLayout.tsx](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx>)。
- 源码证据 `const connectionStates = {` [web/src/layouts/MainLayout.tsx:19](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx:19>)。
- 文件行数 247。复杂度指标 17 imports、destructure w/10 props、7 useEffects
- 原始检测 `Large file: complexity score 16 / 13 hooks (7 useEffects, 8 custom hooks)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::tests/business-day-settings.spec.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/business-day-settings.spec.ts](</Users/silas/workspace/planloom/web/tests/business-day-settings.spec.ts>)。
- 源码证据 `const endpoint = '/api/settings/business-day';` [web/tests/business-day-settings.spec.ts:7](</Users/silas/workspace/planloom/web/tests/business-day-settings.spec.ts:7>)。
- 文件行数 514。复杂度指标 未提供分项
- 原始检测 `Large file: large (514 LOC)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::tests/day-command-recovery.spec.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/day-command-recovery.spec.ts](</Users/silas/workspace/planloom/web/tests/day-command-recovery.spec.ts>)。
- 源码证据 `const date = '2026-11-20'` [web/tests/day-command-recovery.spec.ts:7](</Users/silas/workspace/planloom/web/tests/day-command-recovery.spec.ts:7>)。
- 文件行数 912。复杂度指标 未提供分项
- 原始检测 `Large file: large (912 LOC)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::tests/day-review-fixture.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/day-review-fixture.ts](</Users/silas/workspace/planloom/web/tests/day-review-fixture.ts>)。
- 源码证据 `const names = ['MySQL 索引原理', '实现订单接口', '刷 MySQL 面试题', 'Docker 入门：镜像与容器',` [web/tests/day-review-fixture.ts:3](</Users/silas/workspace/planloom/web/tests/day-review-fixture.ts:3>)。
- 文件行数 151。复杂度指标 21 nested ternaries
- 原始检测 `Large file: complexity score 57`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::tests/day-review.spec.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/day-review.spec.ts](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts>)。
- 源码证据 `const confirmationNow = '2026-11-16T14:25:00Z';` [web/tests/day-review.spec.ts:12](</Users/silas/workspace/planloom/web/tests/day-review.spec.ts:12>)。
- 文件行数 767。复杂度指标 未提供分项
- 原始检测 `Large file: large (767 LOC)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::tests/dayplan-visual.spec.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/dayplan-visual.spec.ts](</Users/silas/workspace/planloom/web/tests/dayplan-visual.spec.ts>)。
- 源码证据 `const date = '2026-11-16';` [web/tests/dayplan-visual.spec.ts:10](</Users/silas/workspace/planloom/web/tests/dayplan-visual.spec.ts:10>)。
- 文件行数 727。复杂度指标 未提供分项
- 原始检测 `Large file: large (727 LOC)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::tests/draft-task.spec.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/draft-task.spec.ts](</Users/silas/workspace/planloom/web/tests/draft-task.spec.ts>)。
- 源码证据 `const date = '2026-11-17'` [web/tests/draft-task.spec.ts:14](</Users/silas/workspace/planloom/web/tests/draft-task.spec.ts:14>)。
- 文件行数 1105。复杂度指标 未提供分项
- 原始检测 `Large file: large (1105 LOC)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::tests/integrations.spec.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/integrations.spec.ts](</Users/silas/workspace/planloom/web/tests/integrations.spec.ts>)。
- 源码证据 `const origin = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin' }` [web/tests/integrations.spec.ts:12](</Users/silas/workspace/planloom/web/tests/integrations.spec.ts:12>)。
- 文件行数 749。复杂度指标 未提供分项
- 原始检测 `Large file: large (749 LOC)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::tests/permanent-goal-task.spec.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/permanent-goal-task.spec.ts](</Users/silas/workspace/planloom/web/tests/permanent-goal-task.spec.ts>)。
- 源码证据 `const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }];` [web/tests/permanent-goal-task.spec.ts:10](</Users/silas/workspace/planloom/web/tests/permanent-goal-task.spec.ts:10>)。
- 文件行数 619。复杂度指标 未提供分项
- 原始检测 `Large file: large (619 LOC)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::tests/schedule-direct-edit.spec.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/schedule-direct-edit.spec.ts](</Users/silas/workspace/planloom/web/tests/schedule-direct-edit.spec.ts>)。
- 源码证据 `const { data } = await goalTestSession(page, service)` [web/tests/schedule-direct-edit.spec.ts:8](</Users/silas/workspace/planloom/web/tests/schedule-direct-edit.spec.ts:8>)。
- 文件行数 595。复杂度指标 未提供分项
- 原始检测 `Large file: large (595 LOC)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::tests/settings-visual.spec.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/settings-visual.spec.ts](</Users/silas/workspace/planloom/web/tests/settings-visual.spec.ts>)。
- 源码证据 `const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }];` [web/tests/settings-visual.spec.ts:10](</Users/silas/workspace/planloom/web/tests/settings-visual.spec.ts:10>)。
- 文件行数 575。复杂度指标 未提供分项
- 原始检测 `Large file: large (575 LOC)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::tests/stats-fixture.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/stats-fixture.ts](</Users/silas/workspace/planloom/web/tests/stats-fixture.ts>)。
- 源码证据 `const now = '2026-11-16T06:20:00Z';` [web/tests/stats-fixture.ts:6](</Users/silas/workspace/planloom/web/tests/stats-fixture.ts:6>)。
- 文件行数 236。复杂度指标 19 nested ternaries
- 原始检测 `Large file: complexity score 51`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

### 文件结构与复杂度

- 编号 `structural::tests/task-execution.spec.ts`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/tests/task-execution.spec.ts](</Users/silas/workspace/planloom/web/tests/task-execution.spec.ts>)。
- 源码证据 `const date = '2026-11-19'` [web/tests/task-execution.spec.ts:17](</Users/silas/workspace/planloom/web/tests/task-execution.spec.ts:17>)。
- 文件行数 963。复杂度指标 未提供分项
- 原始检测 `Large file: large (963 LOC)`。
- 建议 据具体职责沿现有模块边界切出纯计算或持久化协调，公开入口、事务及提交顺序保持兼容。对变化路径补结果快照。

## 测试覆盖线索（174 条）

### 未识别到测试关联

- 编号 `test_coverage::playwright.config.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/playwright.config.ts](</Users/silas/workspace/planloom/web/playwright.config.ts>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (18 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/app/router.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/app/router.ts](</Users/silas/workspace/planloom/web/src/app/router.ts>)。
- 源码证据 `export const router = createRouter({ routeTree });` [web/src/app/router.ts:5](</Users/silas/workspace/planloom/web/src/app/router.ts:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (19 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/common/Brand.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/common/Brand.tsx](</Users/silas/workspace/planloom/web/src/components/common/Brand.tsx>)。
- 源码证据 `export function Brand({ markOnly = false }: { markOnly?: boolean }) {` [web/src/components/common/Brand.tsx:1](</Users/silas/workspace/planloom/web/src/components/common/Brand.tsx:1>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (13 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/common/BusinessDatePicker.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/common/BusinessDatePicker.tsx](</Users/silas/workspace/planloom/web/src/components/common/BusinessDatePicker.tsx>)。
- 源码证据 `const isoDate = z.iso.date();` [web/src/components/common/BusinessDatePicker.tsx:12](</Users/silas/workspace/planloom/web/src/components/common/BusinessDatePicker.tsx:12>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (95 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::src/components/common/ConnectionReadStatus.tsx::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [web/src/components/common/ConnectionReadStatus.tsx](</Users/silas/workspace/planloom/web/src/components/common/ConnectionReadStatus.tsx>)。
- 源码证据 `export function ConnectionReadStatus({ time }: { time: number }) {` [web/src/components/common/ConnectionReadStatus.tsx:4](</Users/silas/workspace/planloom/web/src/components/common/ConnectionReadStatus.tsx:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (13 LOC, 12 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/common/ContractFormFeedback.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/common/ContractFormFeedback.tsx](</Users/silas/workspace/planloom/web/src/components/common/ContractFormFeedback.tsx>)。
- 源码证据 `export function ContractFormFeedback({ errors, labels }: {` [web/src/components/common/ContractFormFeedback.tsx:6](</Users/silas/workspace/planloom/web/src/components/common/ContractFormFeedback.tsx:6>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (44 LOC, 4 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/common/DateField.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/common/DateField.tsx](</Users/silas/workspace/planloom/web/src/components/common/DateField.tsx>)。
- 源码证据 `const isoDate = /^\d{4}-\d{2}-\d{2}$/;` [web/src/components/common/DateField.tsx:11](</Users/silas/workspace/planloom/web/src/components/common/DateField.tsx:11>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (53 LOC, 4 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::src/components/common/DesignFeedback.tsx::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [web/src/components/common/DesignFeedback.tsx](</Users/silas/workspace/planloom/web/src/components/common/DesignFeedback.tsx>)。
- 源码证据 `type DesignAlertProps = { title: string; open?: boolean; fallbackFocus?: () => void; className?: string } & (` [web/src/components/common/DesignFeedback.tsx:10](</Users/silas/workspace/planloom/web/src/components/common/DesignFeedback.tsx:10>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (159 LOC, 18 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/common/DesignPills.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/common/DesignPills.tsx](</Users/silas/workspace/planloom/web/src/components/common/DesignPills.tsx>)。
- 源码证据 `export function EntryPill({ tone, ...props }: Omit<ComponentProps<typeof Button>, 'variant'> & {` [web/src/components/common/DesignPills.tsx:5](</Users/silas/workspace/planloom/web/src/components/common/DesignPills.tsx:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (34 LOC, 5 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/common/DetailList.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/common/DetailList.tsx](</Users/silas/workspace/planloom/web/src/components/common/DetailList.tsx>)。
- 源码证据 `export function DetailList({ expandLabel, collapseLabel, children }: {` [web/src/components/common/DetailList.tsx:4](</Users/silas/workspace/planloom/web/src/components/common/DetailList.tsx:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (15 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::src/components/common/Dialog.tsx::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [web/src/components/common/Dialog.tsx](</Users/silas/workspace/planloom/web/src/components/common/Dialog.tsx>)。
- 源码证据 `export function Dialog({ title, close, children, open = true, onClosed, reading = false, overlayClassName, busy = false, initialFocus, restoreFocus, className, onEscapeKeyDown, design = false, showDesignClose = true, dismissOutside = false }: {` [web/src/components/common/Dialog.tsx:7](</Users/silas/workspace/planloom/web/src/components/common/Dialog.tsx:7>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (69 LOC, 13 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::src/components/common/Feedback.tsx::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [web/src/components/common/Feedback.tsx](</Users/silas/workspace/planloom/web/src/components/common/Feedback.tsx>)。
- 源码证据 `export function Feedback({ error, retry, children }: {` [web/src/components/common/Feedback.tsx:3](</Users/silas/workspace/planloom/web/src/components/common/Feedback.tsx:3>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (15 LOC, 30 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/common/FieldRow.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/common/FieldRow.tsx](</Users/silas/workspace/planloom/web/src/components/common/FieldRow.tsx>)。
- 源码证据 `export function FieldRow({ label, children, action }: { label: ReactNode; children: ReactNode; action?: ReactNode }) {` [web/src/components/common/FieldRow.tsx:3](</Users/silas/workspace/planloom/web/src/components/common/FieldRow.tsx:3>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (11 LOC, 4 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/common/ListFilters.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/common/ListFilters.tsx](</Users/silas/workspace/planloom/web/src/components/common/ListFilters.tsx>)。
- 源码证据 `export function MultiFilter({ label, values, selected, disabled, onChange, clear, normalize = value => value.toLowerCase(), note }: {` [web/src/components/common/ListFilters.tsx:8](</Users/silas/workspace/planloom/web/src/components/common/ListFilters.tsx:8>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (126 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/common/NumberUnitField.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/common/NumberUnitField.tsx](</Users/silas/workspace/planloom/web/src/components/common/NumberUnitField.tsx>)。
- 源码证据 `export function NumberUnitField({ label, unit, error, inline, ...input }: ComponentProps<typeof InputGroupInput> & {` [web/src/components/common/NumberUnitField.tsx:5](</Users/silas/workspace/planloom/web/src/components/common/NumberUnitField.tsx:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (22 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/common/Segmented.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/common/Segmented.tsx](</Users/silas/workspace/planloom/web/src/components/common/Segmented.tsx>)。
- 源码证据 `type Segment<T> = { value: T; label: string };` [web/src/components/common/Segmented.tsx:4](</Users/silas/workspace/planloom/web/src/components/common/Segmented.tsx:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (28 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/common/StatusBadge.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/common/StatusBadge.tsx](</Users/silas/workspace/planloom/web/src/components/common/StatusBadge.tsx>)。
- 源码证据 `type Status = 'ACTIVE' \| 'IN_PROGRESS' \| 'TODO' \| 'PAUSED' \| 'ACHIEVED' \| 'COMPLETED'` [web/src/components/common/StatusBadge.tsx:4](</Users/silas/workspace/planloom/web/src/components/common/StatusBadge.tsx:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (31 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/common/StickySidebar.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/common/StickySidebar.tsx](</Users/silas/workspace/planloom/web/src/components/common/StickySidebar.tsx>)。
- 源码证据 `export function StickySidebar({ className, label, children }: { className?: string; label?: string; children: ReactNode }) {` [web/src/components/common/StickySidebar.tsx:3](</Users/silas/workspace/planloom/web/src/components/common/StickySidebar.tsx:3>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (49 LOC, 3 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/reui/alert.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/reui/alert.tsx](</Users/silas/workspace/planloom/web/src/components/reui/alert.tsx>)。
- 源码证据 `const alertVariants = cva(` [web/src/components/reui/alert.tsx:5](</Users/silas/workspace/planloom/web/src/components/reui/alert.tsx:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (92 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/reui/badge.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/reui/badge.tsx](</Users/silas/workspace/planloom/web/src/components/reui/badge.tsx>)。
- 源码证据 `const badgeVariants = cva(` [web/src/components/reui/badge.tsx:6](</Users/silas/workspace/planloom/web/src/components/reui/badge.tsx:6>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (99 LOC, 3 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/rules/RulesDialog.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/rules/RulesDialog.tsx](</Users/silas/workspace/planloom/web/src/components/rules/RulesDialog.tsx>)。
- 源码证据 `export function captureDialogTrigger(event: MouseEvent<HTMLElement>) {` [web/src/components/rules/RulesDialog.tsx:7](</Users/silas/workspace/planloom/web/src/components/rules/RulesDialog.tsx:7>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (92 LOC, 7 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/ui/alert-dialog.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/ui/alert-dialog.tsx](</Users/silas/workspace/planloom/web/src/components/ui/alert-dialog.tsx>)。
- 源码证据 `function AlertDialog({` [web/src/components/ui/alert-dialog.tsx:9](</Users/silas/workspace/planloom/web/src/components/ui/alert-dialog.tsx:9>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (201 LOC, 5 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::src/components/ui/button.tsx::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [web/src/components/ui/button.tsx](</Users/silas/workspace/planloom/web/src/components/ui/button.tsx>)。
- 源码证据 `const buttonVariants = cva("", {` [web/src/components/ui/button.tsx:6](</Users/silas/workspace/planloom/web/src/components/ui/button.tsx:6>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (49 LOC, 42 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/ui/calendar.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/ui/calendar.tsx](</Users/silas/workspace/planloom/web/src/components/ui/calendar.tsx>)。
- 源码证据 `type DayButton,` [web/src/components/ui/calendar.tsx:6](</Users/silas/workspace/planloom/web/src/components/ui/calendar.tsx:6>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (220 LOC, 3 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/ui/collapsible.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/ui/collapsible.tsx](</Users/silas/workspace/planloom/web/src/components/ui/collapsible.tsx>)。
- 源码证据 `function Collapsible({` [web/src/components/ui/collapsible.tsx:3](</Users/silas/workspace/planloom/web/src/components/ui/collapsible.tsx:3>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (31 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::src/components/ui/dialog.tsx::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [web/src/components/ui/dialog.tsx](</Users/silas/workspace/planloom/web/src/components/ui/dialog.tsx>)。
- 源码证据 `function Dialog({` [web/src/components/ui/dialog.tsx:10](</Users/silas/workspace/planloom/web/src/components/ui/dialog.tsx:10>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (170 LOC, 15 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/ui/field.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/ui/field.tsx](</Users/silas/workspace/planloom/web/src/components/ui/field.tsx>)。
- 源码证据 `function FieldSet({ className, ...props }: React.ComponentProps<"fieldset">) {` [web/src/components/ui/field.tsx:8](</Users/silas/workspace/planloom/web/src/components/ui/field.tsx:8>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (236 LOC, 3 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/ui/input-group.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/ui/input-group.tsx](</Users/silas/workspace/planloom/web/src/components/ui/input-group.tsx>)。
- 源码证据 `function InputGroup({ className, ...props }: React.ComponentProps<"div">) {` [web/src/components/ui/input-group.tsx:9](</Users/silas/workspace/planloom/web/src/components/ui/input-group.tsx:9>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (154 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::src/components/ui/input.tsx::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [web/src/components/ui/input.tsx](</Users/silas/workspace/planloom/web/src/components/ui/input.tsx>)。
- 源码证据 `function Input({ className, type, ...props }: React.ComponentProps<"input">) {` [web/src/components/ui/input.tsx:4](</Users/silas/workspace/planloom/web/src/components/ui/input.tsx:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (15 LOC, 12 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/ui/label.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/ui/label.tsx](</Users/silas/workspace/planloom/web/src/components/ui/label.tsx>)。
- 源码证据 `function Label({` [web/src/components/ui/label.tsx:5](</Users/silas/workspace/planloom/web/src/components/ui/label.tsx:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (18 LOC, 4 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/ui/native-select.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/ui/native-select.tsx](</Users/silas/workspace/planloom/web/src/components/ui/native-select.tsx>)。
- 源码证据 `type NativeSelectProps = Omit<React.ComponentProps<"select">, "size"> & {` [web/src/components/ui/native-select.tsx:5](</Users/silas/workspace/planloom/web/src/components/ui/native-select.tsx:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (60 LOC, 5 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::src/components/ui/popover.tsx::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [web/src/components/ui/popover.tsx](</Users/silas/workspace/planloom/web/src/components/ui/popover.tsx>)。
- 源码证据 `function Popover({` [web/src/components/ui/popover.tsx:5](</Users/silas/workspace/planloom/web/src/components/ui/popover.tsx:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (86 LOC, 10 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/ui/separator.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/ui/separator.tsx](</Users/silas/workspace/planloom/web/src/components/ui/separator.tsx>)。
- 源码证据 `function Separator({` [web/src/components/ui/separator.tsx:7](</Users/silas/workspace/planloom/web/src/components/ui/separator.tsx:7>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (27 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/ui/skeleton.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/ui/skeleton.tsx](</Users/silas/workspace/planloom/web/src/components/ui/skeleton.tsx>)。
- 源码证据 `function Skeleton({ className, ...props }: React.ComponentProps<"div">) {` [web/src/components/ui/skeleton.tsx:3](</Users/silas/workspace/planloom/web/src/components/ui/skeleton.tsx:3>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (13 LOC, 9 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/ui/switch.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/ui/switch.tsx](</Users/silas/workspace/planloom/web/src/components/ui/switch.tsx>)。
- 源码证据 `function Switch({` [web/src/components/ui/switch.tsx:5](</Users/silas/workspace/planloom/web/src/components/ui/switch.tsx:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (30 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/components/ui/textarea.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/components/ui/textarea.tsx](</Users/silas/workspace/planloom/web/src/components/ui/textarea.tsx>)。
- 源码证据 `function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {` [web/src/components/ui/textarea.tsx:4](</Users/silas/workspace/planloom/web/src/components/ui/textarea.tsx:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (17 LOC, 4 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/audit/api/history.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/audit/api/history.ts](</Users/silas/workspace/planloom/web/src/features/audit/api/history.ts>)。
- 源码证据 `export function useEntityHistory(type: HistoryEntityType, id: string, enabled: boolean) {` [web/src/features/audit/api/history.ts:5](</Users/silas/workspace/planloom/web/src/features/audit/api/history.ts:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (18 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/audit/components/EntityHistory.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/audit/components/EntityHistory.tsx](</Users/silas/workspace/planloom/web/src/features/audit/components/EntityHistory.tsx>)。
- 源码证据 `export function HistoryCard({ type, id, entries }: { type: 'GOAL' \| 'TASK'; id: string; entries: HistoryEntry[] }) {` [web/src/features/audit/components/EntityHistory.tsx:12](</Users/silas/workspace/planloom/web/src/features/audit/components/EntityHistory.tsx:12>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (115 LOC, 3 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/audit/components/history-display.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/audit/components/history-display.ts](</Users/silas/workspace/planloom/web/src/features/audit/components/history-display.ts>)。
- 源码证据 `const objectLabels: Record<string, string> = {` [web/src/features/audit/components/history-display.ts:3](</Users/silas/workspace/planloom/web/src/features/audit/components/history-display.ts:3>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (166 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::src/features/dayplan/api/dayplan.ts::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [web/src/features/dayplan/api/dayplan.ts](</Users/silas/workspace/planloom/web/src/features/dayplan/api/dayplan.ts>)。
- 源码证据 `` export const dayPlanQueryKey = (date: string) => [`/api/days/${date}`] as const; `` [web/src/features/dayplan/api/dayplan.ts:10](</Users/silas/workspace/planloom/web/src/features/dayplan/api/dayplan.ts:10>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (128 LOC, 10 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 仅识别到传递测试关联

- 编号 `test_coverage::src/features/dayplan/api/validation.ts::transitive_only`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/dayplan/api/validation.ts](</Users/silas/workspace/planloom/web/src/features/dayplan/api/validation.ts>)。
- 源码证据 `export const planItemKindSchema = z.enum(['TASK', 'REVIEW', 'LIFE']);` [web/src/features/dayplan/api/validation.ts:5](</Users/silas/workspace/planloom/web/src/features/dayplan/api/validation.ts:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `No direct tests (53 LOC, 5 importers) — covered only via imports from tested modules`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/dayplan/components/DayDialog.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/dayplan/components/DayDialog.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayDialog.tsx>)。
- 源码证据 `type DayCommandRecovery, type DayRequest,` [web/src/features/dayplan/components/DayDialog.tsx:21](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayDialog.tsx:21>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (548 LOC, 8 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::src/features/dayplan/components/DayFrame.tsx::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [web/src/features/dayplan/components/DayFrame.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayFrame.tsx>)。
- 源码证据 `const localFormatters = new Map<string, Intl.DateTimeFormat>();` [web/src/features/dayplan/components/DayFrame.tsx:22](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayFrame.tsx:22>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (395 LOC, 18 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/dayplan/components/ExceptionEditor.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/dayplan/components/ExceptionEditor.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/ExceptionEditor.tsx>)。
- 源码证据 `type ExceptionChange =` [web/src/features/dayplan/components/ExceptionEditor.tsx:19](</Users/silas/workspace/planloom/web/src/features/dayplan/components/ExceptionEditor.tsx:19>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (239 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/dayplan/components/OrderedDayTimeline.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/dayplan/components/OrderedDayTimeline.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/OrderedDayTimeline.tsx>)。
- 源码证据 `export type ScheduleEntry = {` [web/src/features/dayplan/components/OrderedDayTimeline.tsx:9](</Users/silas/workspace/planloom/web/src/features/dayplan/components/OrderedDayTimeline.tsx:9>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (175 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/dayplan/components/PlanItemFields.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/dayplan/components/PlanItemFields.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/PlanItemFields.tsx>)。
- 源码证据 `export function PlanItemFields({ item, freeSlot, tags, zone, nextPlanVersion, dueRounds = [] }: {` [web/src/features/dayplan/components/PlanItemFields.tsx:12](</Users/silas/workspace/planloom/web/src/features/dayplan/components/PlanItemFields.tsx:12>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (89 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/dayplan/components/PlanVersions.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/dayplan/components/PlanVersions.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/PlanVersions.tsx>)。
- 源码证据 `export function PlanVersions({ date, zone, close, select, inDrawer = false }: {` [web/src/features/dayplan/components/PlanVersions.tsx:7](</Users/silas/workspace/planloom/web/src/features/dayplan/components/PlanVersions.tsx:7>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (90 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/dayplan/components/SchedulingConflicts.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/dayplan/components/SchedulingConflicts.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/SchedulingConflicts.tsx>)。
- 源码证据 `export const schedulingConflictLabels: Record<SchedulingConflictType, string> = {` [web/src/features/dayplan/components/SchedulingConflicts.tsx:6](</Users/silas/workspace/planloom/web/src/features/dayplan/components/SchedulingConflicts.tsx:6>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (35 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/dayplan/hooks/useDay.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/dayplan/hooks/useDay.ts](</Users/silas/workspace/planloom/web/src/features/dayplan/hooks/useDay.ts>)。
- 源码证据 `export function useDay(date: string) {` [web/src/features/dayplan/hooks/useDay.ts:9](</Users/silas/workspace/planloom/web/src/features/dayplan/hooks/useDay.ts:9>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (36 LOC, 3 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/dayplan/hooks/useDayCommandRecovery.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/dayplan/hooks/useDayCommandRecovery.ts](</Users/silas/workspace/planloom/web/src/features/dayplan/hooks/useDayCommandRecovery.ts>)。
- 源码证据 `export type DayRequest = { data: DayFields; key: string; workspace?: string; failedTimerReplay?: ProblemError };` [web/src/features/dayplan/hooks/useDayCommandRecovery.ts:8](</Users/silas/workspace/planloom/web/src/features/dayplan/hooks/useDayCommandRecovery.ts:8>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (78 LOC, 4 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/dayplan/hooks/useDayTaskReturn.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/dayplan/hooks/useDayTaskReturn.ts](</Users/silas/workspace/planloom/web/src/features/dayplan/hooks/useDayTaskReturn.ts>)。
- 源码证据 `type DayTaskReturn = { anchorId: string; scroll: number; selectedId?: string };` [web/src/features/dayplan/hooks/useDayTaskReturn.ts:4](</Users/silas/workspace/planloom/web/src/features/dayplan/hooks/useDayTaskReturn.ts:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (42 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/dayplan/pages/CurrentDayPage.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/dayplan/pages/CurrentDayPage.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/CurrentDayPage.tsx>)。
- 源码证据 `export function CurrentDayPage() {` [web/src/features/dayplan/pages/CurrentDayPage.tsx:7](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/CurrentDayPage.tsx:7>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (23 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/dayplan/pages/DayDraftPage.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/dayplan/pages/DayDraftPage.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayDraftPage.tsx>)。
- 源码证据 `const changeLabels: Record<DraftChangeKind, string> = {` [web/src/features/dayplan/pages/DayDraftPage.tsx:23](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayDraftPage.tsx:23>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (368 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::src/features/dayplan/pages/DayPlanPage.tsx::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [web/src/features/dayplan/pages/DayPlanPage.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayPlanPage.tsx>)。
- 源码证据 `interface HistoryState {` [web/src/features/dayplan/pages/DayPlanPage.tsx:30](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayPlanPage.tsx:30>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (673 LOC, 1 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/dayreview/api/dayreview.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/dayreview/api/dayreview.ts](</Users/silas/workspace/planloom/web/src/features/dayreview/api/dayreview.ts>)。
- 源码证据 `` export const dayReviewQueryKey = (date: string) => [`/api/days/${date}/review`] as const; `` [web/src/features/dayreview/api/dayreview.ts:5](</Users/silas/workspace/planloom/web/src/features/dayreview/api/dayreview.ts:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (19 LOC, 3 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/dayreview/components/ReviewTimeline.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/dayreview/components/ReviewTimeline.tsx](</Users/silas/workspace/planloom/web/src/features/dayreview/components/ReviewTimeline.tsx>)。
- 源码证据 `export type ReviewSelection = { kind: PendingCheckVO['ownerType']; id: string };` [web/src/features/dayreview/components/ReviewTimeline.tsx:7](</Users/silas/workspace/planloom/web/src/features/dayreview/components/ReviewTimeline.tsx:7>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (71 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/dayreview/pages/DayReviewPage.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/dayreview/pages/DayReviewPage.tsx](</Users/silas/workspace/planloom/web/src/features/dayreview/pages/DayReviewPage.tsx>)。
- 源码证据 `export function DayReviewPage({ date }: { date: string }) {` [web/src/features/dayreview/pages/DayReviewPage.tsx:24](</Users/silas/workspace/planloom/web/src/features/dayreview/pages/DayReviewPage.tsx:24>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (354 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/decision/components/DecisionSection.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/decision/components/DecisionSection.tsx](</Users/silas/workspace/planloom/web/src/features/decision/components/DecisionSection.tsx>)。
- 源码证据 `const statusLabel = { PENDING: '待处理', CONFIRMED: '已确认', SKIPPED: '跳过' };` [web/src/features/decision/components/DecisionSection.tsx:11](</Users/silas/workspace/planloom/web/src/features/decision/components/DecisionSection.tsx:11>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (118 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/execution/api/execution.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/execution/api/execution.ts](</Users/silas/workspace/planloom/web/src/features/execution/api/execution.ts>)。
- 源码证据 `export interface ExecutionWrite<Payload, Response> {` [web/src/features/execution/api/execution.ts:14](</Users/silas/workspace/planloom/web/src/features/execution/api/execution.ts:14>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (170 LOC, 3 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 仅识别到传递测试关联

- 编号 `test_coverage::src/features/execution/api/validation.ts::transitive_only`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/execution/api/validation.ts](</Users/silas/workspace/planloom/web/src/features/execution/api/validation.ts>)。
- 源码证据 `export const activityNameMax = 200;` [web/src/features/execution/api/validation.ts:6](</Users/silas/workspace/planloom/web/src/features/execution/api/validation.ts:6>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `No direct tests (86 LOC, 4 importers) — covered only via imports from tested modules`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/execution/components/DispositionField.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/execution/components/DispositionField.tsx](</Users/silas/workspace/planloom/web/src/features/execution/components/DispositionField.tsx>)。
- 源码证据 `const labels: Record<DispositionVO['kind'], string> = {` [web/src/features/execution/components/DispositionField.tsx:10](</Users/silas/workspace/planloom/web/src/features/execution/components/DispositionField.tsx:10>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (124 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::src/features/execution/components/ExecutionDetails.tsx::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [web/src/features/execution/components/ExecutionDetails.tsx](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx>)。
- 源码证据 `type QuickFeedbackVO, type UnplannedActivityVO } from '../types/execution';` [web/src/features/execution/components/ExecutionDetails.tsx:28](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:28>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (1452 LOC, 3 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/execution/components/UnplannedActivityDeletion.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/execution/components/UnplannedActivityDeletion.tsx](</Users/silas/workspace/planloom/web/src/features/execution/components/UnplannedActivityDeletion.tsx>)。
- 源码证据 `const blockers: Record<UnplannedActivityDeletionPreviewVO['blockedReasons'][number], string> = {` [web/src/features/execution/components/UnplannedActivityDeletion.tsx:14](</Users/silas/workspace/planloom/web/src/features/execution/components/UnplannedActivityDeletion.tsx:14>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (194 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/execution/hooks/useExecutionCommands.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/execution/hooks/useExecutionCommands.ts](</Users/silas/workspace/planloom/web/src/features/execution/hooks/useExecutionCommands.ts>)。
- 源码证据 `type DayRequest,` [web/src/features/execution/hooks/useExecutionCommands.ts:7](</Users/silas/workspace/planloom/web/src/features/execution/hooks/useExecutionCommands.ts:7>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (191 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/api/archive.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/api/archive.ts](</Users/silas/workspace/planloom/web/src/features/goal/api/archive.ts>)。
- 源码证据 `export const archiveVerb = { ARCHIVE: '归档', UNARCHIVE: '取消归档' };` [web/src/features/goal/api/archive.ts:13](</Users/silas/workspace/planloom/web/src/features/goal/api/archive.ts:13>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (232 LOC, 3 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::src/features/goal/api/goals.ts::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [web/src/features/goal/api/goals.ts](</Users/silas/workspace/planloom/web/src/features/goal/api/goals.ts>)。
- 源码证据 `function enumValue<T extends string>(value: unknown, values: Record<T, string>): T \| undefined {` [web/src/features/goal/api/goals.ts:8](</Users/silas/workspace/planloom/web/src/features/goal/api/goals.ts:8>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (194 LOC, 10 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/api/lifecycle.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/api/lifecycle.ts](</Users/silas/workspace/planloom/web/src/features/goal/api/lifecycle.ts>)。
- 源码证据 `function operationPath(target: LifecycleTarget, action: LifecycleAction \| ArchiveAction \| CompletionAction) {` [web/src/features/goal/api/lifecycle.ts:6](</Users/silas/workspace/planloom/web/src/features/goal/api/lifecycle.ts:6>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (65 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/api/outcome-evidence.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/api/outcome-evidence.ts](</Users/silas/workspace/planloom/web/src/features/goal/api/outcome-evidence.ts>)。
- 源码证据 `export interface EvidenceInput {` [web/src/features/goal/api/outcome-evidence.ts:8](</Users/silas/workspace/planloom/web/src/features/goal/api/outcome-evidence.ts:8>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (84 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 测试结构被归为快照密集

- 编号 `test_coverage::src/features/goal/api/route-deletion.ts::snapshot_heavy::goal-deletion.spec.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/goal/api/route-deletion.ts](</Users/silas/workspace/planloom/web/src/features/goal/api/route-deletion.ts>)。
- 源码证据 `export type DeletionTarget = { kind: 'phase' \| 'milestone' \| 'goal' \| 'task'; id: string; name: string };` [web/src/features/goal/api/route-deletion.ts:7](</Users/silas/workspace/planloom/web/src/features/goal/api/route-deletion.ts:7>)。
- 仓库 AGENTS.md 的 Testing 段要求测试比较确定性输出与版本控制的期望值。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Snapshot-heavy tests: goal-deletion.spec.ts has 5 snapshots vs 5 assertions`。
- 建议 维持 Expect Test 约定，针对当前快照核查可观察行为和断言边界。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/components/GoalActionsMenu.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/components/GoalActionsMenu.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalActionsMenu.tsx>)。
- 源码证据 `export type GoalMenuDialog = {` [web/src/features/goal/components/GoalActionsMenu.tsx:7](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalActionsMenu.tsx:7>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (56 LOC, 7 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/components/GoalArchiveAction.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/components/GoalArchiveAction.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalArchiveAction.tsx>)。
- 源码证据 `type ArchiveFocus = {` [web/src/features/goal/components/GoalArchiveAction.tsx:8](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalArchiveAction.tsx:8>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (129 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/components/GoalCardIndicators.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/components/GoalCardIndicators.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalCardIndicators.tsx>)。
- 源码证据 `export function GoalMetric({ label, value, children, dependencyLock = false }: {` [web/src/features/goal/components/GoalCardIndicators.tsx:9](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalCardIndicators.tsx:9>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (86 LOC, 3 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/components/GoalCompletionAction.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/components/GoalCompletionAction.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalCompletionAction.tsx>)。
- 源码证据 `type CompletionActionProps = { goal: GoalHeader; onApplied: (message: string) => void };` [web/src/features/goal/components/GoalCompletionAction.tsx:16](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalCompletionAction.tsx:16>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (168 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/components/GoalDeletionDialog.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/components/GoalDeletionDialog.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalDeletionDialog.tsx>)。
- 源码证据 `const labels = { goal: '目标', phase: '阶段', milestone: '里程碑' };` [web/src/features/goal/components/GoalDeletionDialog.tsx:19](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalDeletionDialog.tsx:19>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (294 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/components/GoalEditDialog.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/components/GoalEditDialog.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalEditDialog.tsx>)。
- 源码证据 `const labels = {` [web/src/features/goal/components/GoalEditDialog.tsx:21](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalEditDialog.tsx:21>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (351 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/components/GoalImpactRow.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/components/GoalImpactRow.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalImpactRow.tsx>)。
- 源码证据 `export function GoalImpactRow({ label, count, children }: { label: string; count?: number; children?: ReactNode }) {` [web/src/features/goal/components/GoalImpactRow.tsx:7](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalImpactRow.tsx:7>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (35 LOC, 4 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/components/GoalInvestment.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/components/GoalInvestment.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalInvestment.tsx>)。
- 源码证据 `export function GoalInvestment({ total, month }: { total: number \| null; month: number \| null }) {` [web/src/features/goal/components/GoalInvestment.tsx:3](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalInvestment.tsx:3>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (22 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/components/GoalLifecycleActions.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/components/GoalLifecycleActions.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalLifecycleActions.tsx>)。
- 源码证据 `type Props = { goalId: string; target: LifecycleTarget; allowed: readonly string[]; onApplied?: (message: string) => void };` [web/src/features/goal/components/GoalLifecycleActions.tsx:18](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalLifecycleActions.tsx:18>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (240 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/components/GoalListFilters.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/components/GoalListFilters.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalListFilters.tsx>)。
- 源码证据 `const defaultStatuses = ['active', 'paused'];` [web/src/features/goal/components/GoalListFilters.tsx:11](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalListFilters.tsx:11>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (227 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/components/GoalPendingChanges.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/components/GoalPendingChanges.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalPendingChanges.tsx>)。
- 源码证据 `export function GoalPendingChanges({ selection, changes, phases, milestones, focusSelection, onSelect, onClose, onResult, onLockChange }: {` [web/src/features/goal/components/GoalPendingChanges.tsx:19](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalPendingChanges.tsx:19>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (353 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/components/GoalPhasePanel.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/components/GoalPhasePanel.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalPhasePanel.tsx>)。
- 源码证据 `export function GoalPhasePanel({ goalId, phase, phases, milestones, sidebar, onViewMilestone, onDeleted, onApplied }: {` [web/src/features/goal/components/GoalPhasePanel.tsx:9](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalPhasePanel.tsx:9>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (159 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/components/GoalSummary.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/components/GoalSummary.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalSummary.tsx>)。
- 源码证据 `type Entry = {` [web/src/features/goal/components/GoalSummary.tsx:4](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalSummary.tsx:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (54 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/components/GoalTasks.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/components/GoalTasks.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalTasks.tsx>)。
- 源码证据 `const statusIcons: Record<TaskStatus, LucideIcon> = {` [web/src/features/goal/components/GoalTasks.tsx:11](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalTasks.tsx:11>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (89 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/components/MilestoneEvidenceActions.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/components/MilestoneEvidenceActions.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/MilestoneEvidenceActions.tsx>)。
- 源码证据 `export function MilestoneEvidenceActions({ milestone, phases, menu, onApplied }: {` [web/src/features/goal/components/MilestoneEvidenceActions.tsx:11](</Users/silas/workspace/planloom/web/src/features/goal/components/MilestoneEvidenceActions.tsx:11>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (100 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/components/OutcomeEvidence.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/components/OutcomeEvidence.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/OutcomeEvidence.tsx>)。
- 源码证据 `type Evidence = NonNullable<OutcomeCondition['evidence']>;` [web/src/features/goal/components/OutcomeEvidence.tsx:19](</Users/silas/workspace/planloom/web/src/features/goal/components/OutcomeEvidence.tsx:19>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (370 LOC, 4 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/components/PhaseRoute.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/components/PhaseRoute.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/PhaseRoute.tsx>)。
- 源码证据 `function routeColumns(phases: Phase[]) {` [web/src/features/goal/components/PhaseRoute.tsx:4](</Users/silas/workspace/planloom/web/src/features/goal/components/PhaseRoute.tsx:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (105 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/components/RouteDeletionDialog.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/components/RouteDeletionDialog.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/RouteDeletionDialog.tsx>)。
- 源码证据 `type Props<Kind extends DeletionTarget['kind']> = {` [web/src/features/goal/components/RouteDeletionDialog.tsx:17](</Users/silas/workspace/planloom/web/src/features/goal/components/RouteDeletionDialog.tsx:17>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (308 LOC, 3 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::src/features/goal/pages/GoalDetailPage.tsx::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [web/src/features/goal/pages/GoalDetailPage.tsx](</Users/silas/workspace/planloom/web/src/features/goal/pages/GoalDetailPage.tsx>)。
- 源码证据 `type RouteDeleted = (target: { kind: 'phase' \| 'milestone'; name: string }) => void;` [web/src/features/goal/pages/GoalDetailPage.tsx:39](</Users/silas/workspace/planloom/web/src/features/goal/pages/GoalDetailPage.tsx:39>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (407 LOC, 1 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/pages/GoalListPage.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/pages/GoalListPage.tsx](</Users/silas/workspace/planloom/web/src/features/goal/pages/GoalListPage.tsx>)。
- 源码证据 `const unfiltered = { status: 'all', includeArchived: true } as const;` [web/src/features/goal/pages/GoalListPage.tsx:23](</Users/silas/workspace/planloom/web/src/features/goal/pages/GoalListPage.tsx:23>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (252 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/pages/goal-display.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/pages/goal-display.ts](</Users/silas/workspace/planloom/web/src/features/goal/pages/goal-display.ts>)。
- 源码证据 `export function investment(seconds: number \| null) {` [web/src/features/goal/pages/goal-display.ts:3](</Users/silas/workspace/planloom/web/src/features/goal/pages/goal-display.ts:3>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (18 LOC, 4 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/goal/pages/goal-list-state.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/goal/pages/goal-list-state.ts](</Users/silas/workspace/planloom/web/src/features/goal/pages/goal-list-state.ts>)。
- 源码证据 `const key = 'planloom:goals:view';` [web/src/features/goal/pages/goal-list-state.ts:3](</Users/silas/workspace/planloom/web/src/features/goal/pages/goal-list-state.ts:3>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (30 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 仅识别到传递测试关联

- 编号 `test_coverage::src/features/goal/types/lifecycle.ts::transitive_only`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/types/lifecycle.ts](</Users/silas/workspace/planloom/web/src/features/goal/types/lifecycle.ts>)。
- 源码证据 `export const lifecycleActions = { PAUSE: '暂停', RESUME: '恢复', CANCEL: '取消' } as const;` [web/src/features/goal/types/lifecycle.ts:3](</Users/silas/workspace/planloom/web/src/features/goal/types/lifecycle.ts:3>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `No direct tests (69 LOC, 6 importers) — covered only via imports from tested modules`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 仅识别到传递测试关联

- 编号 `test_coverage::src/features/goal/types/pending-changes.ts::transitive_only`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `medium`。
- 涉及 [web/src/features/goal/types/pending-changes.ts](</Users/silas/workspace/planloom/web/src/features/goal/types/pending-changes.ts>)。
- 源码证据 `interface ConditionPair { content: string; referencedMilestone: Reference \| null }` [web/src/features/goal/types/pending-changes.ts:5](</Users/silas/workspace/planloom/web/src/features/goal/types/pending-changes.ts:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `No direct tests (38 LOC, 3 importers) — covered only via imports from tested modules`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/integration/api/integration.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/integration/api/integration.ts](</Users/silas/workspace/planloom/web/src/features/integration/api/integration.ts>)。
- 源码证据 `export const integrationQueryKey = ['/api/integrations'] as const;` [web/src/features/integration/api/integration.ts:6](</Users/silas/workspace/planloom/web/src/features/integration/api/integration.ts:6>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (41 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/integration/components/IntegrationPanel.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/integration/components/IntegrationPanel.tsx](</Users/silas/workspace/planloom/web/src/features/integration/components/IntegrationPanel.tsx>)。
- 源码证据 `const kinds: IntegrationKind[] = ['MCP', 'SKILL'];` [web/src/features/integration/components/IntegrationPanel.tsx:25](</Users/silas/workspace/planloom/web/src/features/integration/components/IntegrationPanel.tsx:25>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (605 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/pendingchange/api/pending-changes.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/pendingchange/api/pending-changes.ts](</Users/silas/workspace/planloom/web/src/features/pendingchange/api/pending-changes.ts>)。
- 源码证据 `const reject = z.strictObject({ reason: z.string().max(2000).nullable() });` [web/src/features/pendingchange/api/pending-changes.ts:6](</Users/silas/workspace/planloom/web/src/features/pendingchange/api/pending-changes.ts:6>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (28 LOC, 3 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/pendingchange/components/PendingChangeCard.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/pendingchange/components/PendingChangeCard.tsx](</Users/silas/workspace/planloom/web/src/features/pendingchange/components/PendingChangeCard.tsx>)。
- 源码证据 `export function PendingChangeCard<T extends PendingChange>({ change, label, onResult, onDismiss, onReviewLockChange,` [web/src/features/pendingchange/components/PendingChangeCard.tsx:10](</Users/silas/workspace/planloom/web/src/features/pendingchange/components/PendingChangeCard.tsx:10>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (184 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/repetition/api/repetition.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/repetition/api/repetition.ts](</Users/silas/workspace/planloom/web/src/features/repetition/api/repetition.ts>)。
- 源码证据 `const interval = z.int().min(1).max(2_147_483_647);` [web/src/features/repetition/api/repetition.ts:6](</Users/silas/workspace/planloom/web/src/features/repetition/api/repetition.ts:6>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (35 LOC, 3 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/repetition/api/review-sequences.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/repetition/api/review-sequences.ts](</Users/silas/workspace/planloom/web/src/features/repetition/api/review-sequences.ts>)。
- 源码证据 `const intervalSchema = z.object({` [web/src/features/repetition/api/review-sequences.ts:5](</Users/silas/workspace/planloom/web/src/features/repetition/api/review-sequences.ts:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (49 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/repetition/components/RepetitionFields.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/repetition/components/RepetitionFields.tsx](</Users/silas/workspace/planloom/web/src/features/repetition/components/RepetitionFields.tsx>)。
- 源码证据 `const rounds = ['round1Days', 'round2Days', 'round3Days', 'round4Days', 'round5Days'] as const;` [web/src/features/repetition/components/RepetitionFields.tsx:13](</Users/silas/workspace/planloom/web/src/features/repetition/components/RepetitionFields.tsx:13>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (78 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/repetition/components/ReviewRoundDetails.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/repetition/components/ReviewRoundDetails.tsx](</Users/silas/workspace/planloom/web/src/features/repetition/components/ReviewRoundDetails.tsx>)。
- 源码证据 `export function reviewRoundAnchor(review: { reviewSequenceId: string; round: number }) {` [web/src/features/repetition/components/ReviewRoundDetails.tsx:6](</Users/silas/workspace/planloom/web/src/features/repetition/components/ReviewRoundDetails.tsx:6>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (36 LOC, 5 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/repetition/components/TaskReviewPanel.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/repetition/components/TaskReviewPanel.tsx](</Users/silas/workspace/planloom/web/src/features/repetition/components/TaskReviewPanel.tsx>)。
- 源码证据 `const statuses = { ACTIVE: '进行中', PAUSED: '已暂停', ENDED: '已结束', VOIDED: '已作废' } as const;` [web/src/features/repetition/components/TaskReviewPanel.tsx:16](</Users/silas/workspace/planloom/web/src/features/repetition/components/TaskReviewPanel.tsx:16>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (202 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/rule/api/rules.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/rule/api/rules.ts](</Users/silas/workspace/planloom/web/src/features/rule/api/rules.ts>)。
- 源码证据 `export function useRules(includeDisabled: boolean) {` [web/src/features/rule/api/rules.ts:6](</Users/silas/workspace/planloom/web/src/features/rule/api/rules.ts:6>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (48 LOC, 3 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/rule/api/validation.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/rule/api/validation.ts](</Users/silas/workspace/planloom/web/src/features/rule/api/validation.ts>)。
- 源码证据 `const version = { baseVersion: z.number().int().nonnegative() };` [web/src/features/rule/api/validation.ts:4](</Users/silas/workspace/planloom/web/src/features/rule/api/validation.ts:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (44 LOC, 3 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/rule/components/RuleActionDialog.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/rule/components/RuleActionDialog.tsx](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleActionDialog.tsx>)。
- 源码证据 `const labels = {` [web/src/features/rule/components/RuleActionDialog.tsx:18](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleActionDialog.tsx:18>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (174 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/rule/components/RuleCard.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/rule/components/RuleCard.tsx](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleCard.tsx>)。
- 源码证据 `export function RuleCard({ rule, readOnly, proposal }: { rule: Rule; readOnly: boolean; proposal?: RuleProposal }) {` [web/src/features/rule/components/RuleCard.tsx:10](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleCard.tsx:10>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (104 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/rule/components/RuleHistoryDialog.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/rule/components/RuleHistoryDialog.tsx](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleHistoryDialog.tsx>)。
- 源码证据 `export function RuleHistoryDialog({ id, onClose, onBack }: { id: string; onClose: () => void; onBack: () => void }) {` [web/src/features/rule/components/RuleHistoryDialog.tsx:7](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleHistoryDialog.tsx:7>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (40 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/rule/components/RuleProposalCard.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/rule/components/RuleProposalCard.tsx](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleProposalCard.tsx>)。
- 源码证据 `const actions = {` [web/src/features/rule/components/RuleProposalCard.tsx:12](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleProposalCard.tsx:12>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (208 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/rule/components/RuleScope.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/rule/components/RuleScope.tsx](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleScope.tsx>)。
- 源码证据 `const kinds = {` [web/src/features/rule/components/RuleScope.tsx:4](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleScope.tsx:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (42 LOC, 3 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/rule/components/RuleTextDialog.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/rule/components/RuleTextDialog.tsx](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleTextDialog.tsx>)。
- 源码证据 `type Conflict = NonNullable<Problem['versionConflict']>;` [web/src/features/rule/components/RuleTextDialog.tsx:14](</Users/silas/workspace/planloom/web/src/features/rule/components/RuleTextDialog.tsx:14>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (142 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/rule/pages/RulesPage.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/rule/pages/RulesPage.tsx](</Users/silas/workspace/planloom/web/src/features/rule/pages/RulesPage.tsx>)。
- 源码证据 `const filters = [` [web/src/features/rule/pages/RulesPage.tsx:11](</Users/silas/workspace/planloom/web/src/features/rule/pages/RulesPage.tsx:11>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (93 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::src/features/schedule/api/schedule.ts::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [web/src/features/schedule/api/schedule.ts](</Users/silas/workspace/planloom/web/src/features/schedule/api/schedule.ts>)。
- 源码证据 `type ActivityTagsParams = { category?: ActivityTagCategory; includeDisabled?: boolean };` [web/src/features/schedule/api/schedule.ts:11](</Users/silas/workspace/planloom/web/src/features/schedule/api/schedule.ts:11>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (123 LOC, 10 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/schedule/api/validation.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/schedule/api/validation.ts](</Users/silas/workspace/planloom/web/src/features/schedule/api/validation.ts>)。
- 源码证据 `export const activityTagNameMax = 200;` [web/src/features/schedule/api/validation.ts:5](</Users/silas/workspace/planloom/web/src/features/schedule/api/validation.ts:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (67 LOC, 4 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/schedule/components/PreferenceFields.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/schedule/components/PreferenceFields.tsx](</Users/silas/workspace/planloom/web/src/features/schedule/components/PreferenceFields.tsx>)。
- 源码证据 `type PreferenceValues = Required<UpdateScheduleSettingsDTO>;` [web/src/features/schedule/components/PreferenceFields.tsx:10](</Users/silas/workspace/planloom/web/src/features/schedule/components/PreferenceFields.tsx:10>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (47 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/schedule/components/ScheduleCellEditor.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/schedule/components/ScheduleCellEditor.tsx](</Users/silas/workspace/planloom/web/src/features/schedule/components/ScheduleCellEditor.tsx>)。
- 源码证据 `export function ScheduleCellEditor({ selectionLabel, selected, cells, boundary, tags, draft, change, close, apply, narrow }: {` [web/src/features/schedule/components/ScheduleCellEditor.tsx:12](</Users/silas/workspace/planloom/web/src/features/schedule/components/ScheduleCellEditor.tsx:12>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (225 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/schedule/components/SchedulePreferencesDialog.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/schedule/components/SchedulePreferencesDialog.tsx](</Users/silas/workspace/planloom/web/src/features/schedule/components/SchedulePreferencesDialog.tsx>)。
- 源码证据 `type Settings = Pick<SchedulePageVO, 'settings' \| 'repetitionSettings'>;` [web/src/features/schedule/components/SchedulePreferencesDialog.tsx:16](</Users/silas/workspace/planloom/web/src/features/schedule/components/SchedulePreferencesDialog.tsx:16>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (232 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/schedule/components/ScheduleStates.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/schedule/components/ScheduleStates.tsx](</Users/silas/workspace/planloom/web/src/features/schedule/components/ScheduleStates.tsx>)。
- 源码证据 `export function ScheduleReadState({ pending, fetching, error, retry }: {` [web/src/features/schedule/components/ScheduleStates.tsx:9](</Users/silas/workspace/planloom/web/src/features/schedule/components/ScheduleStates.tsx:9>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (44 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/schedule/components/ScheduleTimeInput.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/schedule/components/ScheduleTimeInput.tsx](</Users/silas/workspace/planloom/web/src/features/schedule/components/ScheduleTimeInput.tsx>)。
- 源码证据 `type ChangeEvent, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';` [web/src/features/schedule/components/ScheduleTimeInput.tsx:4](</Users/silas/workspace/planloom/web/src/features/schedule/components/ScheduleTimeInput.tsx:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (329 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::src/features/schedule/components/ScheduleWeekMatrix.tsx::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [web/src/features/schedule/components/ScheduleWeekMatrix.tsx](</Users/silas/workspace/planloom/web/src/features/schedule/components/ScheduleWeekMatrix.tsx>)。
- 源码证据 `type GridCell, type GridSuggestion, type TemplateGrid,` [web/src/features/schedule/components/ScheduleWeekMatrix.tsx:12](</Users/silas/workspace/planloom/web/src/features/schedule/components/ScheduleWeekMatrix.tsx:12>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (596 LOC, 1 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/schedule/components/TagManager.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/schedule/components/TagManager.tsx](</Users/silas/workspace/planloom/web/src/features/schedule/components/TagManager.tsx>)。
- 源码证据 `type TagAction =` [web/src/features/schedule/components/TagManager.tsx:29](</Users/silas/workspace/planloom/web/src/features/schedule/components/TagManager.tsx:29>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (255 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/schedule/components/scheduleCellDraft.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/schedule/components/scheduleCellDraft.ts](</Users/silas/workspace/planloom/web/src/features/schedule/components/scheduleCellDraft.ts>)。
- 源码证据 `export type GridLocation = { column: number; start: number };` [web/src/features/schedule/components/scheduleCellDraft.ts:3](</Users/silas/workspace/planloom/web/src/features/schedule/components/scheduleCellDraft.ts:3>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (81 LOC, 5 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/schedule/components/schedulePresentation.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/schedule/components/schedulePresentation.ts](</Users/silas/workspace/planloom/web/src/features/schedule/components/schedulePresentation.ts>)。
- 源码证据 `export const weekdays = ['星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'];` [web/src/features/schedule/components/schedulePresentation.ts:4](</Users/silas/workspace/planloom/web/src/features/schedule/components/schedulePresentation.ts:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (28 LOC, 4 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/schedule/components/templateGrid.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/schedule/components/templateGrid.ts](</Users/silas/workspace/planloom/web/src/features/schedule/components/templateGrid.ts>)。
- 源码证据 `export type GridActivity = {` [web/src/features/schedule/components/templateGrid.ts:3](</Users/silas/workspace/planloom/web/src/features/schedule/components/templateGrid.ts:3>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (230 LOC, 6 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/schedule/hooks/useScheduleConnection.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/schedule/hooks/useScheduleConnection.ts](</Users/silas/workspace/planloom/web/src/features/schedule/hooks/useScheduleConnection.ts>)。
- 源码证据 `export function useScheduleConnection({ error, dataUpdatedAt, reload }: {` [web/src/features/schedule/hooks/useScheduleConnection.ts:7](</Users/silas/workspace/planloom/web/src/features/schedule/hooks/useScheduleConnection.ts:7>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (64 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/schedule/hooks/useScheduleTemplateDraft.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/schedule/hooks/useScheduleTemplateDraft.ts](</Users/silas/workspace/planloom/web/src/features/schedule/hooks/useScheduleTemplateDraft.ts>)。
- 源码证据 `type GridCell, type TemplateGrid,` [web/src/features/schedule/hooks/useScheduleTemplateDraft.ts:10](</Users/silas/workspace/planloom/web/src/features/schedule/hooks/useScheduleTemplateDraft.ts:10>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (282 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/schedule/pages/SchedulePage.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/schedule/pages/SchedulePage.tsx](</Users/silas/workspace/planloom/web/src/features/schedule/pages/SchedulePage.tsx>)。
- 源码证据 `type SchedulePanel = 'tags' \| 'preferences' \| 'restore';` [web/src/features/schedule/pages/SchedulePage.tsx:23](</Users/silas/workspace/planloom/web/src/features/schedule/pages/SchedulePage.tsx:23>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (185 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/settings/api/app-shell.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/settings/api/app-shell.ts](</Users/silas/workspace/planloom/web/src/features/settings/api/app-shell.ts>)。
- 源码证据 `export function useAppShell(enabled: boolean) {` [web/src/features/settings/api/app-shell.ts:5](</Users/silas/workspace/planloom/web/src/features/settings/api/app-shell.ts:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (12 LOC, 4 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 测试结构被归为快照密集

- 编号 `test_coverage::src/features/settings/api/health.ts::snapshot_heavy::http.test.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/features/settings/api/health.ts](</Users/silas/workspace/planloom/web/src/features/settings/api/health.ts>)。
- 源码证据 `export const WorkspaceAdmissionContext = createContext<{` [web/src/features/settings/api/health.ts:8](</Users/silas/workspace/planloom/web/src/features/settings/api/health.ts:8>)。
- 仓库 AGENTS.md 的 Testing 段要求测试比较确定性输出与版本控制的期望值。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Snapshot-heavy tests: http.test.ts has 1 snapshots vs 1 assertions`。
- 建议 维持 Expect Test 约定，针对当前快照核查可观察行为和断言边界。

### 未识别到测试关联

- 编号 `test_coverage::src/features/settings/api/settings.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/settings/api/settings.ts](</Users/silas/workspace/planloom/web/src/features/settings/api/settings.ts>)。
- 源码证据 `export const businessDaySettingsQueryKey = ['/api/settings/business-day'] as const;` [web/src/features/settings/api/settings.ts:12](</Users/silas/workspace/planloom/web/src/features/settings/api/settings.ts:12>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (74 LOC, 5 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/settings/components/BusinessDayConflictSegments.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/settings/components/BusinessDayConflictSegments.tsx](</Users/silas/workspace/planloom/web/src/features/settings/components/BusinessDayConflictSegments.tsx>)。
- 源码证据 `type Option<T> = { value: T; label: ReactNode };` [web/src/features/settings/components/BusinessDayConflictSegments.tsx:30](</Users/silas/workspace/planloom/web/src/features/settings/components/BusinessDayConflictSegments.tsx:30>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (61 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/settings/components/BusinessDayPanel.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/settings/components/BusinessDayPanel.tsx](</Users/silas/workspace/planloom/web/src/features/settings/components/BusinessDayPanel.tsx>)。
- 源码证据 `const wholeHours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0') + ':00');` [web/src/features/settings/components/BusinessDayPanel.tsx:18](</Users/silas/workspace/planloom/web/src/features/settings/components/BusinessDayPanel.tsx:18>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (321 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/settings/components/BusinessTimeZonePicker.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/settings/components/BusinessTimeZonePicker.tsx](</Users/silas/workspace/planloom/web/src/features/settings/components/BusinessTimeZonePicker.tsx>)。
- 源码证据 `type TimeZone = Omit<TimeZoneListVO['items'][number], 'offsetMinutes'>;` [web/src/features/settings/components/BusinessTimeZonePicker.tsx:8](</Users/silas/workspace/planloom/web/src/features/settings/components/BusinessTimeZonePicker.tsx:8>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (89 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/settings/components/PlanningSpacePanel.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/settings/components/PlanningSpacePanel.tsx](</Users/silas/workspace/planloom/web/src/features/settings/components/PlanningSpacePanel.tsx>)。
- 源码证据 `type SpaceNotice = { label: string; title: string; path?: string; kind: 'error' \| 'warning'; changeLocation?: boolean };` [web/src/features/settings/components/PlanningSpacePanel.tsx:26](</Users/silas/workspace/planloom/web/src/features/settings/components/PlanningSpacePanel.tsx:26>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (361 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/settings/components/RuntimePanel.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/settings/components/RuntimePanel.tsx](</Users/silas/workspace/planloom/web/src/features/settings/components/RuntimePanel.tsx>)。
- 源码证据 `const modeNames: Record<LaunchModeTarget, string> = {` [web/src/features/settings/components/RuntimePanel.tsx:22](</Users/silas/workspace/planloom/web/src/features/settings/components/RuntimePanel.tsx:22>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (242 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/settings/components/SettingsPathRow.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/settings/components/SettingsPathRow.tsx](</Users/silas/workspace/planloom/web/src/features/settings/components/SettingsPathRow.tsx>)。
- 源码证据 `export function shortSettingsPath(path: string) {` [web/src/features/settings/components/SettingsPathRow.tsx:7](</Users/silas/workspace/planloom/web/src/features/settings/components/SettingsPathRow.tsx:7>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (36 LOC, 3 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/settings/components/SettingsReadState.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/settings/components/SettingsReadState.tsx](</Users/silas/workspace/planloom/web/src/features/settings/components/SettingsReadState.tsx>)。
- 源码证据 `type SettingsReadStateProps = {` [web/src/features/settings/components/SettingsReadState.tsx:9](</Users/silas/workspace/planloom/web/src/features/settings/components/SettingsReadState.tsx:9>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (47 LOC, 4 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/settings/hooks/useRestartLocalService.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/settings/hooks/useRestartLocalService.ts](</Users/silas/workspace/planloom/web/src/features/settings/hooks/useRestartLocalService.ts>)。
- 源码证据 `type RestartState = 'idle' \| 'requesting' \| 'waiting' \| 'offline' \| 'failed' \| 'incomplete' \| 'relocation-changed';` [web/src/features/settings/hooks/useRestartLocalService.ts:8](</Users/silas/workspace/planloom/web/src/features/settings/hooks/useRestartLocalService.ts:8>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (108 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/settings/pages/SettingsPage.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/settings/pages/SettingsPage.tsx](</Users/silas/workspace/planloom/web/src/features/settings/pages/SettingsPage.tsx>)。
- 源码证据 `const sections: ReadonlyArray<{ category: SettingsCategory; title: string }> = [` [web/src/features/settings/pages/SettingsPage.tsx:15](</Users/silas/workspace/planloom/web/src/features/settings/pages/SettingsPage.tsx:15>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (210 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 仅识别到传递测试关联

- 编号 `test_coverage::src/features/setup/api/setup.ts::transitive_only`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `medium`。
- 涉及 [web/src/features/setup/api/setup.ts](</Users/silas/workspace/planloom/web/src/features/setup/api/setup.ts>)。
- 源码证据 `export const planningSpaceQueryKey = ['/api/settings/planning-space'] as const;` [web/src/features/setup/api/setup.ts:6](</Users/silas/workspace/planloom/web/src/features/setup/api/setup.ts:6>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `No direct tests (41 LOC, 12 importers) — covered only via imports from tested modules`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/stats/api/stats.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/stats/api/stats.ts](</Users/silas/workspace/planloom/web/src/features/stats/api/stats.ts>)。
- 源码证据 `const filters = /^(ALL\|UNASSIGNED\|[0-9]{1,19})$/;` [web/src/features/stats/api/stats.ts:6](</Users/silas/workspace/planloom/web/src/features/stats/api/stats.ts:6>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (35 LOC, 4 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/stats/components/StatsBreakdown.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/stats/components/StatsBreakdown.tsx](</Users/silas/workspace/planloom/web/src/features/stats/components/StatsBreakdown.tsx>)。
- 源码证据 `const goalColors = ['study', 'practice', 'review', 'work', 'planning', 'meal', 'exercise'] as const;` [web/src/features/stats/components/StatsBreakdown.tsx:7](</Users/silas/workspace/planloom/web/src/features/stats/components/StatsBreakdown.tsx:7>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (70 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/stats/components/StatsDuration.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/stats/components/StatsDuration.ts](</Users/silas/workspace/planloom/web/src/features/stats/components/StatsDuration.ts>)。
- 源码证据 `export function statsDuration(seconds: number \| null, compact = false) {` [web/src/features/stats/components/StatsDuration.ts:1](</Users/silas/workspace/planloom/web/src/features/stats/components/StatsDuration.ts:1>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (12 LOC, 4 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/stats/components/StatsMainChart.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/stats/components/StatsMainChart.tsx](</Users/silas/workspace/planloom/web/src/features/stats/components/StatsMainChart.tsx>)。
- 源码证据 `export function statsBucketLabel(bucket: StatsBucket, zone: string) {` [web/src/features/stats/components/StatsMainChart.tsx:10](</Users/silas/workspace/planloom/web/src/features/stats/components/StatsMainChart.tsx:10>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (122 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/stats/components/StatsTrend.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/stats/components/StatsTrend.tsx](</Users/silas/workspace/planloom/web/src/features/stats/components/StatsTrend.tsx>)。
- 源码证据 `const trendLabels = {` [web/src/features/stats/components/StatsTrend.tsx:7](</Users/silas/workspace/planloom/web/src/features/stats/components/StatsTrend.tsx:7>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (77 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/stats/pages/StatsPage.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/stats/pages/StatsPage.tsx](</Users/silas/workspace/planloom/web/src/features/stats/pages/StatsPage.tsx>)。
- 源码证据 `const periods = [['DAY', '日'], ['WEEK', '周'], ['MONTH', '月']] as const;` [web/src/features/stats/pages/StatsPage.tsx:21](</Users/silas/workspace/planloom/web/src/features/stats/pages/StatsPage.tsx:21>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (258 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/task/api/attribution-correction.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/task/api/attribution-correction.ts](</Users/silas/workspace/planloom/web/src/features/task/api/attribution-correction.ts>)。
- 源码证据 `const goalId = z.string().regex(/^[0-9]{1,19}$/);` [web/src/features/task/api/attribution-correction.ts:6](</Users/silas/workspace/planloom/web/src/features/task/api/attribution-correction.ts:6>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (38 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::src/features/task/api/tasks.ts::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [web/src/features/task/api/tasks.ts](</Users/silas/workspace/planloom/web/src/features/task/api/tasks.ts>)。
- 源码证据 `function option<T extends string>(value: unknown, options: Record<T, string>): T \| undefined {` [web/src/features/task/api/tasks.ts:8](</Users/silas/workspace/planloom/web/src/features/task/api/tasks.ts:8>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (160 LOC, 11 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/task/components/CreateIndependentTaskDialog.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/task/components/CreateIndependentTaskDialog.tsx](</Users/silas/workspace/planloom/web/src/features/task/components/CreateIndependentTaskDialog.tsx>)。
- 源码证据 `type Created = { taskId: string; name: string };` [web/src/features/task/components/CreateIndependentTaskDialog.tsx:17](</Users/silas/workspace/planloom/web/src/features/task/components/CreateIndependentTaskDialog.tsx:17>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (131 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/task/components/TaskAttributionCorrection.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/task/components/TaskAttributionCorrection.tsx](</Users/silas/workspace/planloom/web/src/features/task/components/TaskAttributionCorrection.tsx>)。
- 源码证据 `const noGoal = '不归属任何目标';` [web/src/features/task/components/TaskAttributionCorrection.tsx:17](</Users/silas/workspace/planloom/web/src/features/task/components/TaskAttributionCorrection.tsx:17>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (188 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/task/components/TaskAttributionProposals.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/task/components/TaskAttributionProposals.tsx](</Users/silas/workspace/planloom/web/src/features/task/components/TaskAttributionProposals.tsx>)。
- 源码证据 `export function TaskAttributionProposals({ changes, refresh, fallbackFocus }: {` [web/src/features/task/components/TaskAttributionProposals.tsx:6](</Users/silas/workspace/planloom/web/src/features/task/components/TaskAttributionProposals.tsx:6>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (41 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/task/components/TaskComparisonTable.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/task/components/TaskComparisonTable.tsx](</Users/silas/workspace/planloom/web/src/features/task/components/TaskComparisonTable.tsx>)。
- 源码证据 `const fields = { DUE_DATE: '截止日期', PRIORITY: '优先级', LAST_EXECUTED: '最近执行', UPDATED_AT: '最近更新', NAME: '名称' };` [web/src/features/task/components/TaskComparisonTable.tsx:12](</Users/silas/workspace/planloom/web/src/features/task/components/TaskComparisonTable.tsx:12>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (354 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/task/components/TaskCompletionDialog.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/task/components/TaskCompletionDialog.tsx](</Users/silas/workspace/planloom/web/src/features/task/components/TaskCompletionDialog.tsx>)。
- 源码证据 `export type TaskCompletionAction = {` [web/src/features/task/components/TaskCompletionDialog.tsx:19](</Users/silas/workspace/planloom/web/src/features/task/components/TaskCompletionDialog.tsx:19>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (277 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/task/components/TaskDependencyLock.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/task/components/TaskDependencyLock.tsx](</Users/silas/workspace/planloom/web/src/features/task/components/TaskDependencyLock.tsx>)。
- 源码证据 `export function describeTaskPredecessors(predecessors: { name: string; status: TaskStatus }[]) {` [web/src/features/task/components/TaskDependencyLock.tsx:6](</Users/silas/workspace/planloom/web/src/features/task/components/TaskDependencyLock.tsx:6>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (39 LOC, 6 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/task/components/TaskEditDialog.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/task/components/TaskEditDialog.tsx](</Users/silas/workspace/planloom/web/src/features/task/components/TaskEditDialog.tsx>)。
- 源码证据 `const detailsFields = [` [web/src/features/task/components/TaskEditDialog.tsx:19](</Users/silas/workspace/planloom/web/src/features/task/components/TaskEditDialog.tsx:19>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (357 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/task/pages/TaskDetailPage.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/task/pages/TaskDetailPage.tsx](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskDetailPage.tsx>)。
- 源码证据 `type TaskList, type TaskStatus, type TaskTransition,` [web/src/features/task/pages/TaskDetailPage.tsx:28](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskDetailPage.tsx:28>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (521 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/task/pages/TaskListPage.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/task/pages/TaskListPage.tsx](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskListPage.tsx>)。
- 源码证据 `const allGoals = { status: 'all', includeArchived: true } as const;` [web/src/features/task/pages/TaskListPage.tsx:17](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskListPage.tsx:17>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (195 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/features/task/pages/task-list-state.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/features/task/pages/task-list-state.ts](</Users/silas/workspace/planloom/web/src/features/task/pages/task-list-state.ts>)。
- 源码证据 `const key = 'planloom:tasks:view:comparison';` [web/src/features/task/pages/task-list-state.ts:3](</Users/silas/workspace/planloom/web/src/features/task/pages/task-list-state.ts:3>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (34 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/layouts/MainLayout.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/layouts/MainLayout.tsx](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx>)。
- 源码证据 `const connectionStates = {` [web/src/layouts/MainLayout.tsx:19](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx:19>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (247 LOC, 1 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/lib/business-time.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/lib/business-time.ts](</Users/silas/workspace/planloom/web/src/lib/business-time.ts>)。
- 源码证据 `const minute = 60_000;` [web/src/lib/business-time.ts:4](</Users/silas/workspace/planloom/web/src/lib/business-time.ts:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (31 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/lib/editorDraft.ts::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/lib/editorDraft.ts](</Users/silas/workspace/planloom/web/src/lib/editorDraft.ts>)。
- 源码证据 `export function useEditorPlanningSpace() {` [web/src/lib/editorDraft.ts:4](</Users/silas/workspace/planloom/web/src/lib/editorDraft.ts:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (39 LOC, 3 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 测试结构被归为快照密集

- 编号 `test_coverage::src/lib/http.ts::snapshot_heavy::http.test.ts`。核对状态 **误报**。扫描状态 `open`，T3，工具置信度 `low`。
- 涉及 [web/src/lib/http.ts](</Users/silas/workspace/planloom/web/src/lib/http.ts>)。
- 源码证据 `export const healthQueryKey = ['/api/health'] as const;` [web/src/lib/http.ts:5](</Users/silas/workspace/planloom/web/src/lib/http.ts:5>)。
- 仓库 AGENTS.md 的 Testing 段要求测试比较确定性输出与版本控制的期望值。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Snapshot-heavy tests: http.test.ts has 1 snapshots vs 1 assertions`。
- 建议 维持 Expect Test 约定，针对当前快照核查可观察行为和断言边界。

### 关键模块未识别到直接测试

- 编号 `test_coverage::src/lib/useIdempotencyKey.ts::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [web/src/lib/useIdempotencyKey.ts](</Users/silas/workspace/planloom/web/src/lib/useIdempotencyKey.ts>)。
- 源码证据 `export function useIdempotencyKey() {` [web/src/lib/useIdempotencyKey.ts:3](</Users/silas/workspace/planloom/web/src/lib/useIdempotencyKey.ts:3>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (15 LOC, 23 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 关键模块未识别到直接测试

- 编号 `test_coverage::src/lib/useWriteReadBack.ts::untested_critical`。核对状态 **待核查**。扫描状态 `open`，T2，工具置信度 `high`。
- 涉及 [web/src/lib/useWriteReadBack.ts](</Users/silas/workspace/planloom/web/src/lib/useWriteReadBack.ts>)。
- 源码证据 `export function isUncertainWrite(error: unknown): boolean {` [web/src/lib/useWriteReadBack.ts:5](</Users/silas/workspace/planloom/web/src/lib/useWriteReadBack.ts:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested critical module (42 LOC, 19 importers) — high blast radius`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/main.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/main.tsx](</Users/silas/workspace/planloom/web/src/main.tsx>)。
- 源码证据 `function trackInput(event: Event) {` [web/src/main.tsx:10](</Users/silas/workspace/planloom/web/src/main.tsx:10>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (25 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/pages/RouteRecovery.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/pages/RouteRecovery.tsx](</Users/silas/workspace/planloom/web/src/pages/RouteRecovery.tsx>)。
- 源码证据 `const businessDate = z.iso.date();` [web/src/pages/RouteRecovery.tsx:4](</Users/silas/workspace/planloom/web/src/pages/RouteRecovery.tsx:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (24 LOC, 4 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/routes/day.$date.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/routes/day.$date.tsx](</Users/silas/workspace/planloom/web/src/routes/day.$date.tsx>)。
- 源码证据 `export const Route = createFileRoute('/day/$date')({` [web/src/routes/day.$date.tsx:5](</Users/silas/workspace/planloom/web/src/routes/day.$date.tsx:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (11 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/routes/day.$date_.draft.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/routes/day.$date_.draft.tsx](</Users/silas/workspace/planloom/web/src/routes/day.$date_.draft.tsx>)。
- 源码证据 `export const Route = createFileRoute('/day/$date_/draft')({` [web/src/routes/day.$date_.draft.tsx:5](</Users/silas/workspace/planloom/web/src/routes/day.$date_.draft.tsx:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (11 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/routes/day.$date_.review.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/routes/day.$date_.review.tsx](</Users/silas/workspace/planloom/web/src/routes/day.$date_.review.tsx>)。
- 源码证据 `export const Route = createFileRoute('/day/$date_/review')({` [web/src/routes/day.$date_.review.tsx:5](</Users/silas/workspace/planloom/web/src/routes/day.$date_.review.tsx:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (11 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/routes/goals.$goalId.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/routes/goals.$goalId.tsx](</Users/silas/workspace/planloom/web/src/routes/goals.$goalId.tsx>)。
- 源码证据 `export const Route = createFileRoute('/goals/$goalId')({` [web/src/routes/goals.$goalId.tsx:4](</Users/silas/workspace/planloom/web/src/routes/goals.$goalId.tsx:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (15 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/routes/goals.index.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/routes/goals.index.tsx](</Users/silas/workspace/planloom/web/src/routes/goals.index.tsx>)。
- 源码证据 `export const Route = createFileRoute('/goals/')({` [web/src/routes/goals.index.tsx:5](</Users/silas/workspace/planloom/web/src/routes/goals.index.tsx:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (16 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/routes/rules.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/routes/rules.tsx](</Users/silas/workspace/planloom/web/src/routes/rules.tsx>)。
- 源码证据 `export const Route = createFileRoute('/rules')({ component: RulesWorkbench });` [web/src/routes/rules.tsx:7](</Users/silas/workspace/planloom/web/src/routes/rules.tsx:7>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (23 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/routes/settings.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/routes/settings.tsx](</Users/silas/workspace/planloom/web/src/routes/settings.tsx>)。
- 源码证据 `export type SettingsCategory = 'business-day' \| 'ai' \| 'local-service' \| 'data';` [web/src/routes/settings.tsx:4](</Users/silas/workspace/planloom/web/src/routes/settings.tsx:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (16 LOC, 2 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/routes/tasks.$taskId.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/routes/tasks.$taskId.tsx](</Users/silas/workspace/planloom/web/src/routes/tasks.$taskId.tsx>)。
- 源码证据 `export const Route = createFileRoute('/tasks/$taskId')({` [web/src/routes/tasks.$taskId.tsx:4](</Users/silas/workspace/planloom/web/src/routes/tasks.$taskId.tsx:4>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (12 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

### 未识别到测试关联

- 编号 `test_coverage::src/routes/tasks.index.tsx::untested_module`。核对状态 **待核查**。扫描状态 `open`，T3，工具置信度 `high`。
- 涉及 [web/src/routes/tasks.index.tsx](</Users/silas/workspace/planloom/web/src/routes/tasks.index.tsx>)。
- 源码证据 `export const Route = createFileRoute('/tasks/')({` [web/src/routes/tasks.index.tsx:5](</Users/silas/workspace/planloom/web/src/routes/tasks.index.tsx:5>)。
- 检测类型和计量值见下面的原始信号。
- 原始检测 `Untested module (16 LOC, 0 importers)`。
- 建议 核对页面、主命令或 MCP 测试是否经正常入口覆盖该模块。仅为缺失且可观察的行为补独立 Expect Test。

