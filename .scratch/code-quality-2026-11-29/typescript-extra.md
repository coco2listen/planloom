# TypeScript 导出、编译与构建检查

Desloppify 1.0 的未使用声明检测器会生成继承 `tsconfig.app.json` 的配置。两个子项目各自使用 `tsconfig.json`，评估代码另有 `tsconfig.evals.json`。本次使用实际配置运行 TypeScript 6.0.3，另在隔离环境运行 Knip 6.49.0 的 `--include exports,types --reporter json --no-gitignore`。下列记录独立于原生评分。

## web 的导出使用线索

### web-K001 · pixelCalibration

Knip 未识别到该值导出的外部使用者。 [web/tests/visual-evidence.ts:130](</Users/silas/workspace/planloom/web/tests/visual-evidence.ts:130>)

源码 `` export async function pixelCalibration(info: TestInfo, original: Buffer, repeat: Buffer, options: { ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `pixelCalibration` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K002 · sidebarFrame

Knip 未识别到该值导出的外部使用者。 [web/tests/sidebar-wheel.ts:6](</Users/silas/workspace/planloom/web/tests/sidebar-wheel.ts:6>)

源码 `` export async function sidebarFrame(page: Page, selector: string) { ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `sidebarFrame` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K003 · taskDetailKey

Knip 未识别到该值导出的外部使用者。 [web/src/features/task/api/tasks.ts:83](</Users/silas/workspace/planloom/web/src/features/task/api/tasks.ts:83>)

源码 `` export const taskDetailKey = (taskId: string) => ['tasks', 'detail', taskId] as const; ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `taskDetailKey` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K004 · quickFeedbackKindSchema

Knip 未识别到该值导出的外部使用者。 [web/src/features/execution/api/validation.ts:9](</Users/silas/workspace/planloom/web/src/features/execution/api/validation.ts:9>)

源码 `` export const quickFeedbackKindSchema = z.enum(['TIME_SHORT', 'TIME_LONG', 'NOT_NOW']); ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `quickFeedbackKindSchema` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K005 · EntryPill

Knip 未识别到该值导出的外部使用者。 [web/src/components/common/DesignPills.tsx:5](</Users/silas/workspace/planloom/web/src/components/common/DesignPills.tsx:5>)

源码 `` export function EntryPill({ tone, ...props }: Omit<ComponentProps<typeof Button>, 'variant'> & { ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `EntryPill` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K006 · getEffectiveSchedule

Knip 未识别到该值导出的外部使用者。 [web/src/features/schedule/api/schedule.ts:34](</Users/silas/workspace/planloom/web/src/features/schedule/api/schedule.ts:34>)

源码 `` export function getEffectiveSchedule(date: string, signal?: AbortSignal) { ``。同名文本见 [web/tests/channel-cases.ts:19](</Users/silas/workspace/planloom/web/tests/channel-cases.ts:19>)；仅凭同名引用无法确认导出是否使用。

建议：用 TypeScript 引用查找核对 `getEffectiveSchedule` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K007 · listActivityTags

Knip 未识别到该值导出的外部使用者。 [web/src/features/schedule/api/schedule.ts:38](</Users/silas/workspace/planloom/web/src/features/schedule/api/schedule.ts:38>)

源码 `` export function listActivityTags(params?: ActivityTagsParams, signal?: AbortSignal) { ``。同名文本见 [web/tests/channel-cases.ts:25](</Users/silas/workspace/planloom/web/tests/channel-cases.ts:25>)；仅凭同名引用无法确认导出是否使用。

建议：用 TypeScript 引用查找核对 `listActivityTags` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K008 · PopoverDescription

Knip 未识别到该值导出的外部使用者。 [web/src/components/ui/popover.tsx:82](</Users/silas/workspace/planloom/web/src/components/ui/popover.tsx:82>)

源码 `` PopoverDescription, ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：核对组件库是否有意提供 `PopoverDescription` 作为组合入口；保留约定的扩展面，对仅供本文件使用的成员收回导出。

### web-K009 · PopoverHeader

Knip 未识别到该值导出的外部使用者。 [web/src/components/ui/popover.tsx:83](</Users/silas/workspace/planloom/web/src/components/ui/popover.tsx:83>)

源码 `` PopoverHeader, ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：核对组件库是否有意提供 `PopoverHeader` 作为组合入口；保留约定的扩展面，对仅供本文件使用的成员收回导出。

### web-K010 · PopoverTitle

Knip 未识别到该值导出的外部使用者。 [web/src/components/ui/popover.tsx:84](</Users/silas/workspace/planloom/web/src/components/ui/popover.tsx:84>)

源码 `` PopoverTitle, ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：核对组件库是否有意提供 `PopoverTitle` 作为组合入口；保留约定的扩展面，对仅供本文件使用的成员收回导出。

### web-K011 · businessDaySettingsQueryKey

Knip 未识别到该值导出的外部使用者。 [web/src/features/settings/api/settings.ts:12](</Users/silas/workspace/planloom/web/src/features/settings/api/settings.ts:12>)

源码 `` export const businessDaySettingsQueryKey = ['/api/settings/business-day'] as const; ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `businessDaySettingsQueryKey` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K012 · getBusinessDaySettings

Knip 未识别到该值导出的外部使用者。 [web/src/features/settings/api/settings.ts:39](</Users/silas/workspace/planloom/web/src/features/settings/api/settings.ts:39>)

源码 `` export function getBusinessDaySettings(signal?: AbortSignal) { ``。同名文本见 [web/tests/channel-cases.ts:16](</Users/silas/workspace/planloom/web/tests/channel-cases.ts:16>)；仅凭同名引用无法确认导出是否使用。

建议：用 TypeScript 引用查找核对 `getBusinessDaySettings` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K013 · listTimeZones

Knip 未识别到该值导出的外部使用者。 [web/src/features/settings/api/settings.ts:43](</Users/silas/workspace/planloom/web/src/features/settings/api/settings.ts:43>)

源码 `` export function listTimeZones(signal?: AbortSignal) { ``。同名文本见 [web/tests/channel-cases.ts:28](</Users/silas/workspace/planloom/web/tests/channel-cases.ts:28>)；仅凭同名引用无法确认导出是否使用。

建议：用 TypeScript 引用查找核对 `listTimeZones` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K014 · DialogFooter

Knip 未识别到该值导出的外部使用者。 [web/src/components/ui/dialog.tsx:164](</Users/silas/workspace/planloom/web/src/components/ui/dialog.tsx:164>)

源码 `` DialogFooter, ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：核对组件库是否有意提供 `DialogFooter` 作为组合入口；保留约定的扩展面，对仅供本文件使用的成员收回导出。

### web-K015 · DialogHeader

Knip 未识别到该值导出的外部使用者。 [web/src/components/ui/dialog.tsx:165](</Users/silas/workspace/planloom/web/src/components/ui/dialog.tsx:165>)

源码 `` DialogHeader, ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：核对组件库是否有意提供 `DialogHeader` 作为组合入口；保留约定的扩展面，对仅供本文件使用的成员收回导出。

### web-K016 · DialogOverlay

Knip 未识别到该值导出的外部使用者。 [web/src/components/ui/dialog.tsx:166](</Users/silas/workspace/planloom/web/src/components/ui/dialog.tsx:166>)

源码 `` DialogOverlay, ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：核对组件库是否有意提供 `DialogOverlay` 作为组合入口；保留约定的扩展面，对仅供本文件使用的成员收回导出。

### web-K017 · DialogPortal

Knip 未识别到该值导出的外部使用者。 [web/src/components/ui/dialog.tsx:167](</Users/silas/workspace/planloom/web/src/components/ui/dialog.tsx:167>)

源码 `` DialogPortal, ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：核对组件库是否有意提供 `DialogPortal` 作为组合入口；保留约定的扩展面，对仅供本文件使用的成员收回导出。

### web-K018 · badgeVariants

Knip 未识别到该值导出的外部使用者。 [web/src/components/reui/badge.tsx:99](</Users/silas/workspace/planloom/web/src/components/reui/badge.tsx:99>)

源码 `` export { Badge, badgeVariants, type BadgeProps } ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：核对组件库是否有意提供 `badgeVariants` 作为组合入口；保留约定的扩展面，对仅供本文件使用的成员收回导出。

### web-K019 · BadgeProps

Knip 未识别到该类型导出的外部使用者。 [web/src/components/reui/badge.tsx:99](</Users/silas/workspace/planloom/web/src/components/reui/badge.tsx:99>)

源码 `` export { Badge, badgeVariants, type BadgeProps } ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：核对组件库是否有意提供 `BadgeProps` 作为组合入口；保留约定的扩展面，对仅供本文件使用的成员收回导出。

### web-K020 · HistoryCard

Knip 未识别到该值导出的外部使用者。 [web/src/features/audit/components/EntityHistory.tsx:12](</Users/silas/workspace/planloom/web/src/features/audit/components/EntityHistory.tsx:12>)

源码 `` export function HistoryCard({ type, id, entries }: { type: 'GOAL' | 'TASK'; id: string; entries: HistoryEntry[] }) { ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `HistoryCard` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K021 · AlertDialogAction

Knip 未识别到该值导出的外部使用者。 [web/src/components/ui/alert-dialog.tsx:190](</Users/silas/workspace/planloom/web/src/components/ui/alert-dialog.tsx:190>)

源码 `` AlertDialogAction, ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：核对组件库是否有意提供 `AlertDialogAction` 作为组合入口；保留约定的扩展面，对仅供本文件使用的成员收回导出。

### web-K022 · AlertDialogOverlay

Knip 未识别到该值导出的外部使用者。 [web/src/components/ui/alert-dialog.tsx:197](</Users/silas/workspace/planloom/web/src/components/ui/alert-dialog.tsx:197>)

源码 `` AlertDialogOverlay, ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：核对组件库是否有意提供 `AlertDialogOverlay` 作为组合入口；保留约定的扩展面，对仅供本文件使用的成员收回导出。

### web-K023 · AlertDialogPortal

Knip 未识别到该值导出的外部使用者。 [web/src/components/ui/alert-dialog.tsx:198](</Users/silas/workspace/planloom/web/src/components/ui/alert-dialog.tsx:198>)

源码 `` AlertDialogPortal, ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：核对组件库是否有意提供 `AlertDialogPortal` 作为组合入口；保留约定的扩展面，对仅供本文件使用的成员收回导出。

### web-K024 · ruleActionFields

Knip 未识别到该值导出的外部使用者。 [web/src/features/rule/api/validation.ts:20](</Users/silas/workspace/planloom/web/src/features/rule/api/validation.ts:20>)

源码 `` export const ruleActionFields = z.object({ selected: goals, from: optionalDate, to: optionalDate }); ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `ruleActionFields` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K025 · duration

Knip 未识别到该值导出的外部使用者。 [web/src/features/schedule/components/schedulePresentation.ts:15](</Users/silas/workspace/planloom/web/src/features/schedule/components/schedulePresentation.ts:15>)

源码 `` export function duration(minutes: number, minuteUnit = '分钟') { ``。同名文本见 [web/tests/cross-site-consistency.spec.ts:53](</Users/silas/workspace/planloom/web/tests/cross-site-consistency.spec.ts:53>)；仅凭同名引用无法确认导出是否使用。

建议：用 TypeScript 引用查找核对 `duration` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K026 · FieldDescription

Knip 未识别到该值导出的外部使用者。 [web/src/components/ui/field.tsx:228](</Users/silas/workspace/planloom/web/src/components/ui/field.tsx:228>)

源码 `` FieldDescription, ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：核对组件库是否有意提供 `FieldDescription` 作为组合入口；保留约定的扩展面，对仅供本文件使用的成员收回导出。

### web-K027 · FieldError

Knip 未识别到该值导出的外部使用者。 [web/src/components/ui/field.tsx:229](</Users/silas/workspace/planloom/web/src/components/ui/field.tsx:229>)

源码 `` FieldError, ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：核对组件库是否有意提供 `FieldError` 作为组合入口；保留约定的扩展面，对仅供本文件使用的成员收回导出。

### web-K028 · FieldLegend

Knip 未识别到该值导出的外部使用者。 [web/src/components/ui/field.tsx:231](</Users/silas/workspace/planloom/web/src/components/ui/field.tsx:231>)

源码 `` FieldLegend, ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：核对组件库是否有意提供 `FieldLegend` 作为组合入口；保留约定的扩展面，对仅供本文件使用的成员收回导出。

### web-K029 · FieldSeparator

Knip 未识别到该值导出的外部使用者。 [web/src/components/ui/field.tsx:232](</Users/silas/workspace/planloom/web/src/components/ui/field.tsx:232>)

源码 `` FieldSeparator, ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：核对组件库是否有意提供 `FieldSeparator` 作为组合入口；保留约定的扩展面，对仅供本文件使用的成员收回导出。

### web-K030 · FieldSet

Knip 未识别到该值导出的外部使用者。 [web/src/components/ui/field.tsx:233](</Users/silas/workspace/planloom/web/src/components/ui/field.tsx:233>)

源码 `` FieldSet, ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：核对组件库是否有意提供 `FieldSet` 作为组合入口；保留约定的扩展面，对仅供本文件使用的成员收回导出。

### web-K031 · FieldContent

Knip 未识别到该值导出的外部使用者。 [web/src/components/ui/field.tsx:234](</Users/silas/workspace/planloom/web/src/components/ui/field.tsx:234>)

源码 `` FieldContent, ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：核对组件库是否有意提供 `FieldContent` 作为组合入口；保留约定的扩展面，对仅供本文件使用的成员收回导出。

### web-K032 · FieldTitle

Knip 未识别到该值导出的外部使用者。 [web/src/components/ui/field.tsx:235](</Users/silas/workspace/planloom/web/src/components/ui/field.tsx:235>)

源码 `` FieldTitle, ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：核对组件库是否有意提供 `FieldTitle` 作为组合入口；保留约定的扩展面，对仅供本文件使用的成员收回导出。

### web-K033 · NativeSelectOptGroup

Knip 未识别到该值导出的外部使用者。 [web/src/components/ui/native-select.tsx:60](</Users/silas/workspace/planloom/web/src/components/ui/native-select.tsx:60>)

源码 `` export { NativeSelect, NativeSelectOptGroup, NativeSelectOption } ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：核对组件库是否有意提供 `NativeSelectOptGroup` 作为组合入口；保留约定的扩展面，对仅供本文件使用的成员收回导出。

### web-K034 · CalendarDayButton

Knip 未识别到该值导出的外部使用者。 [web/src/components/ui/calendar.tsx:220](</Users/silas/workspace/planloom/web/src/components/ui/calendar.tsx:220>)

源码 `` export { Calendar, CalendarDayButton } ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：核对组件库是否有意提供 `CalendarDayButton` 作为组合入口；保留约定的扩展面，对仅供本文件使用的成员收回导出。

### web-K035 · historyReference

Knip 未识别到该值导出的外部使用者。 [web/src/features/audit/components/history-display.ts:77](</Users/silas/workspace/planloom/web/src/features/audit/components/history-display.ts:77>)

源码 `` export function historyReference(ref: HistoryReference) { ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `historyReference` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K036 · MultiFilter

Knip 未识别到该值导出的外部使用者。 [web/src/components/common/ListFilters.tsx:8](</Users/silas/workspace/planloom/web/src/components/common/ListFilters.tsx:8>)

源码 `` export function MultiFilter({ label, values, selected, disabled, onChange, clear, normalize = value => value.toLowerCase(), note }: { ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `MultiFilter` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K037 · DeadlineFilter

Knip 未识别到该值导出的外部使用者。 [web/src/components/common/ListFilters.tsx:74](</Users/silas/workspace/planloom/web/src/components/common/ListFilters.tsx:74>)

源码 `` export function DeadlineFilter<Deadline extends string>({ label, values, deadline, deadlineFrom, deadlineTo, change, disabled }: { ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `DeadlineFilter` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K038 · InputGroupTextarea

Knip 未识别到该值导出的外部使用者。 [web/src/components/ui/input-group.tsx:153](</Users/silas/workspace/planloom/web/src/components/ui/input-group.tsx:153>)

源码 `` InputGroupTextarea, ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：核对组件库是否有意提供 `InputGroupTextarea` 作为组合入口；保留约定的扩展面，对仅供本文件使用的成员收回导出。

### web-K039 · BusinessDayIntervalVO

Knip 未识别到该类型导出的外部使用者。 [web/src/features/settings/types/settings.ts:42](</Users/silas/workspace/planloom/web/src/features/settings/types/settings.ts:42>)

源码 `` export interface BusinessDayIntervalVO { ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `BusinessDayIntervalVO` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K040 · ReviewRefDTO

Knip 未识别到该类型导出的外部使用者。 [web/src/features/dayplan/types/dayplan.ts:15](</Users/silas/workspace/planloom/web/src/features/dayplan/types/dayplan.ts:15>)

源码 `` export type ReviewRefDTO = z.output<typeof reviewRefSchema>; ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `ReviewRefDTO` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K041 · EffectiveScheduleSource

Knip 未识别到该类型导出的外部使用者。 [web/src/features/schedule/types/schedule.ts:57](</Users/silas/workspace/planloom/web/src/features/schedule/types/schedule.ts:57>)

源码 `` export type EffectiveScheduleSource = 'BASE_TEMPLATE' | 'WEEKDAY_OVERRIDE' | 'EXCEPTION' | 'UNCONFIGURED' | 'UNSCHEDULED' | 'MIXED'; ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `EffectiveScheduleSource` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K042 · ScheduleTemplateSlotDTO

Knip 未识别到该类型导出的外部使用者。 [web/src/features/schedule/types/schedule.ts:113](</Users/silas/workspace/planloom/web/src/features/schedule/types/schedule.ts:113>)

源码 `` export interface ScheduleTemplateSlotDTO { ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `ScheduleTemplateSlotDTO` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K043 · StatsDimension

Knip 未识别到该类型导出的外部使用者。 [web/src/features/stats/types/stats.ts:2](</Users/silas/workspace/planloom/web/src/features/stats/types/stats.ts:2>)

源码 `` export type StatsDimension = 'GOAL' | 'ACTIVITY_TAG'; ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `StatsDimension` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K044 · StatsPeak

Knip 未识别到该类型导出的外部使用者。 [web/src/features/stats/types/stats.ts:29](</Users/silas/workspace/planloom/web/src/features/stats/types/stats.ts:29>)

源码 `` export interface StatsPeak { ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `StatsPeak` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K045 · CoverageIssueVO

Knip 未识别到该类型导出的外部使用者。 [web/src/types/api.ts:60](</Users/silas/workspace/planloom/web/src/types/api.ts:60>)

源码 `` export interface CoverageIssueVO { ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `CoverageIssueVO` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K046 · TaskDeadline

Knip 未识别到该类型导出的外部使用者。 [web/src/features/task/types/task.ts:18](</Users/silas/workspace/planloom/web/src/features/task/types/task.ts:18>)

源码 `` export type TaskDeadline = keyof typeof taskDeadlines; ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `TaskDeadline` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K047 · Started

Knip 未识别到该类型导出的外部使用者。 [web/src/features/task/types/task.ts:20](</Users/silas/workspace/planloom/web/src/features/task/types/task.ts:20>)

源码 `` export type Started = keyof typeof startedOptions; ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `Started` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K048 · ReviewSequenceAction

Knip 未识别到该类型导出的外部使用者。 [web/src/features/repetition/types/repetition.ts:29](</Users/silas/workspace/planloom/web/src/features/repetition/types/repetition.ts:29>)

源码 `` export type ReviewSequenceAction = 'PAUSE' | 'RESUME' | 'ADJUST_INTERVALS'; ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `ReviewSequenceAction` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K049 · EvidenceSummary

Knip 未识别到该类型导出的外部使用者。 [web/src/features/goal/types/goal.ts:97](</Users/silas/workspace/planloom/web/src/features/goal/types/goal.ts:97>)

源码 `` export interface EvidenceSummary { ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `EvidenceSummary` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K050 · IntegrationState

Knip 未识别到该类型导出的外部使用者。 [web/src/features/integration/types/integration.ts:7](</Users/silas/workspace/planloom/web/src/features/integration/types/integration.ts:7>)

源码 `` export type IntegrationState = 'INSTALLED' | 'WRITTEN_UNTRUSTED' | 'PARTIAL' | 'NOT_INSTALLED' | 'CONFLICT' | 'UNKNOWN'; ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `IntegrationState` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K051 · IntegrationInstallOutcome

Knip 未识别到该类型导出的外部使用者。 [web/src/features/integration/types/integration.ts:44](</Users/silas/workspace/planloom/web/src/features/integration/types/integration.ts:44>)

源码 `` export type IntegrationInstallOutcome = 'INSTALLED' | 'ALREADY_INSTALLED' | 'CONFLICT' | 'FAILED' | 'UNCONFIRMED'; ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `IntegrationInstallOutcome` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K052 · RuleReference

Knip 未识别到该类型导出的外部使用者。 [web/src/features/rule/types/rule.ts:4](</Users/silas/workspace/planloom/web/src/features/rule/types/rule.ts:4>)

源码 `` export interface RuleReference { ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `RuleReference` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K053 · RuleStatusPreview

Knip 未识别到该类型导出的外部使用者。 [web/src/features/rule/types/rule.ts:26](</Users/silas/workspace/planloom/web/src/features/rule/types/rule.ts:26>)

源码 `` export interface RuleStatusPreview { ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `RuleStatusPreview` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K054 · DecisionStatus

Knip 未识别到该类型导出的外部使用者。 [web/src/features/decision/types/decision.ts:1](</Users/silas/workspace/planloom/web/src/features/decision/types/decision.ts:1>)

源码 `` export type DecisionStatus = 'PENDING' | 'CONFIRMED' | 'SKIPPED'; ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `DecisionStatus` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K055 · LinkTargetType

Knip 未识别到该类型导出的外部使用者。 [web/src/features/decision/types/decision.ts:2](</Users/silas/workspace/planloom/web/src/features/decision/types/decision.ts:2>)

源码 `` export type LinkTargetType = 'GOAL' | 'PHASE' | 'MILESTONE' | 'TASK' | 'RULE'; ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `LinkTargetType` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K056 · DecisionDependency

Knip 未识别到该类型导出的外部使用者。 [web/src/features/decision/types/decision.ts:10](</Users/silas/workspace/planloom/web/src/features/decision/types/decision.ts:10>)

源码 `` export interface DecisionDependency { ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `DecisionDependency` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K057 · PendingChangeStatus

Knip 未识别到该类型导出的外部使用者。 [web/src/features/pendingchange/types/pending-change.ts:1](</Users/silas/workspace/planloom/web/src/features/pendingchange/types/pending-change.ts:1>)

源码 `` export type PendingChangeStatus = 'PENDING' | 'APPLIED' | 'REJECTED' | 'INVALIDATED' | 'SUPERSEDED'; ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `PendingChangeStatus` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K058 · CloudSyncVO

Knip 未识别到该类型导出的外部使用者。 [web/src/features/setup/types/setup.ts:6](</Users/silas/workspace/planloom/web/src/features/setup/types/setup.ts:6>)

源码 `` export interface CloudSyncVO { ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `CloudSyncVO` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K059 · CellConflict

Knip 未识别到该类型导出的外部使用者。 [web/src/features/schedule/components/scheduleCellDraft.ts:15](</Users/silas/workspace/planloom/web/src/features/schedule/components/scheduleCellDraft.ts:15>)

源码 `` export type CellConflict = { ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `CellConflict` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K060 · GoalStatusImpact

Knip 未识别到该类型导出的外部使用者。 [web/src/features/goal/types/lifecycle.ts:44](</Users/silas/workspace/planloom/web/src/features/goal/types/lifecycle.ts:44>)

源码 `` export interface GoalStatusImpact extends StatusImpact { ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `GoalStatusImpact` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K061 · MilestoneStatusImpact

Knip 未识别到该类型导出的外部使用者。 [web/src/features/goal/types/lifecycle.ts:54](</Users/silas/workspace/planloom/web/src/features/goal/types/lifecycle.ts:54>)

源码 `` export interface MilestoneStatusImpact extends StatusImpact { ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `MilestoneStatusImpact` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### web-K062 · EvidenceInput

Knip 未识别到该类型导出的外部使用者。 [web/src/features/goal/api/outcome-evidence.ts:8](</Users/silas/workspace/planloom/web/src/features/goal/api/outcome-evidence.ts:8>)

源码 `` export interface EvidenceInput { ``。在该子项目其他 TS/TSX/JS/MJS 源文件中没有找到同名标识符。

建议：用 TypeScript 引用查找核对 `EvidenceInput` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

## local 的导出使用线索

### local-K001 · goalPlanningJourney

Knip 未识别到该值导出的外部使用者。 [local/evals/goal-planning-journey.ts:145](</Users/silas/workspace/planloom/local/evals/goal-planning-journey.ts:145>)

源码 `` export async function goalPlanningJourney(service: IsolatedInstance, cwd: string, executable: string, evidence: string) { ``。同名导入见 [local/evals/installed-journey.ts:8](</Users/silas/workspace/planloom/local/evals/installed-journey.ts:8>)。应先按模块路径核对其来源，尤其注意评估脚本和拆行导入。

建议：从 `local/evals/run.ts`、各 CLI 场景及脚本入口追踪 `goalPlanningJourney`；如属于命令入口，将其纳入 Knip 配置，否则按实际使用范围收窄导出。

### local-K002 · review

Knip 未识别到该值导出的外部使用者。 [local/src/mcp/read-context.ts:24](</Users/silas/workspace/planloom/local/src/mcp/read-context.ts:24>)

源码 `` export const review = z.looseObject({ ``。同名导入见 [local/evals/read-context.ts:5](</Users/silas/workspace/planloom/local/evals/read-context.ts:5>)。应先按模块路径核对其来源，尤其注意评估脚本和拆行导入。

建议：用 TypeScript 引用查找核对 `review` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### local-K003 · dueRounds

Knip 未识别到该值导出的外部使用者。 [local/src/mcp/read-context.ts:49](</Users/silas/workspace/planloom/local/src/mcp/read-context.ts:49>)

源码 `` export const dueRounds = z.looseObject({ ``。同名导入见 [local/evals/read-context.ts:5](</Users/silas/workspace/planloom/local/evals/read-context.ts:5>)。应先按模块路径核对其来源，尤其注意评估脚本和拆行导入。

建议：用 TypeScript 引用查找核对 `dueRounds` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### local-K004 · stats

Knip 未识别到该值导出的外部使用者。 [local/src/mcp/read-context.ts:71](</Users/silas/workspace/planloom/local/src/mcp/read-context.ts:71>)

源码 `` export const stats = z.looseObject({ ``。同名导入见 [local/evals/read-context.ts:5](</Users/silas/workspace/planloom/local/evals/read-context.ts:5>)。应先按模块路径核对其来源，尤其注意评估脚本和拆行导入。

建议：用 TypeScript 引用查找核对 `stats` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### local-K005 · history

Knip 未识别到该值导出的外部使用者。 [local/src/mcp/read-context.ts:162](</Users/silas/workspace/planloom/local/src/mcp/read-context.ts:162>)

源码 `` export const history = z.looseObject({ ``。同名导入见 [local/evals/goal-write-recovery.ts:3](</Users/silas/workspace/planloom/local/evals/goal-write-recovery.ts:3>)。应先按模块路径核对其来源，尤其注意评估脚本和拆行导入。

建议：用 TypeScript 引用查找核对 `history` 的别名导入、重导出与测试；确认仅在文件内使用后移除 `export`，并以本项目的类型检查和测试验证调用方。

### local-K006 · readCodexTrace

Knip 未识别到该值导出的外部使用者。 [local/evals/codex.ts:123](</Users/silas/workspace/planloom/local/evals/codex.ts:123>)

源码 `` export async function readCodexTrace(trace: string, expectedSessionId?: string, allowIncomplete = false) { ``。同名导入见 [local/evals/goal-workflow.ts:6](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:6>)。应先按模块路径核对其来源，尤其注意评估脚本和拆行导入。

建议：从 `local/evals/run.ts`、各 CLI 场景及脚本入口追踪 `readCodexTrace`；如属于命令入口，将其纳入 Knip 配置，否则按实际使用范围收窄导出。

### local-K007 · approvalTurn

Knip 未识别到该值导出的外部使用者。 [local/evals/codex-approval.ts:32](</Users/silas/workspace/planloom/local/evals/codex-approval.ts:32>)

源码 `` export async function approvalTurn({ prompt, trace, approvedTool, authorizeArguments, observeApproval, ...client }: Client & Turn) { ``。同名导入见 [local/evals/installed-journey.ts:7](</Users/silas/workspace/planloom/local/evals/installed-journey.ts:7>)。应先按模块路径核对其来源，尤其注意评估脚本和拆行导入。

建议：从 `local/evals/run.ts`、各 CLI 场景及脚本入口追踪 `approvalTurn`；如属于命令入口，将其纳入 Knip 配置，否则按实际使用范围收窄导出。

### local-K008 · progressFooter

Knip 未识别到该值导出的外部使用者。 [local/evals/goal-workflow-progress.ts:3](</Users/silas/workspace/planloom/local/evals/goal-workflow-progress.ts:3>)

源码 `` export function progressFooter(answer: string | undefined) { ``。同名导入见 [local/evals/goal-workflow.ts:10](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:10>)。应先按模块路径核对其来源，尤其注意评估脚本和拆行导入。

建议：从 `local/evals/run.ts`、各 CLI 场景及脚本入口追踪 `progressFooter`；如属于命令入口，将其纳入 Knip 配置，否则按实际使用范围收窄导出。

### local-K009 · setupTime

Knip 未识别到该值导出的外部使用者。 [local/evals/instance.ts:11](</Users/silas/workspace/planloom/local/evals/instance.ts:11>)

源码 `` export const setupTime = '2026-03-01T13:30:00Z' ``。同名导入见 [local/evals/plan-tools.ts:5](</Users/silas/workspace/planloom/local/evals/plan-tools.ts:5>)。应先按模块路径核对其来源，尤其注意评估脚本和拆行导入。

建议：从 `local/evals/run.ts`、各 CLI 场景及脚本入口追踪 `setupTime`；如属于命令入口，将其纳入 Knip 配置，否则按实际使用范围收窄导出。

### local-K010 · anchorTime

Knip 未识别到该值导出的外部使用者。 [local/evals/instance.ts:12](</Users/silas/workspace/planloom/local/evals/instance.ts:12>)

源码 `` export const anchorTime = '2026-03-18T13:30:00Z' ``。同名导入见 [local/evals/skill-rollout.ts:6](</Users/silas/workspace/planloom/local/evals/skill-rollout.ts:6>)。应先按模块路径核对其来源，尤其注意评估脚本和拆行导入。

建议：从 `local/evals/run.ts`、各 CLI 场景及脚本入口追踪 `anchorTime`；如属于命令入口，将其纳入 Knip 配置，否则按实际使用范围收窄导出。

### local-K011 · midnightTime

Knip 未识别到该值导出的外部使用者。 [local/evals/instance.ts:13](</Users/silas/workspace/planloom/local/evals/instance.ts:13>)

源码 `` export const midnightTime = '2026-03-18T17:30:00Z' ``。同名导入见 [local/evals/world-check.ts:4](</Users/silas/workspace/planloom/local/evals/world-check.ts:4>)。应先按模块路径核对其来源，尤其注意评估脚本和拆行导入。

建议：从 `local/evals/run.ts`、各 CLI 场景及脚本入口追踪 `midnightTime`；如属于命令入口，将其纳入 Knip 配置，否则按实际使用范围收窄导出。

### local-K012 · isolatedRoot

Knip 未识别到该值导出的外部使用者。 [local/evals/instance.ts:19](</Users/silas/workspace/planloom/local/evals/instance.ts:19>)

源码 `` export async function isolatedRoot<T>(use: (root: string) => Promise<T>): Promise<T> { ``。同名导入见 [local/evals/world-check.ts:4](</Users/silas/workspace/planloom/local/evals/world-check.ts:4>)。应先按模块路径核对其来源，尤其注意评估脚本和拆行导入。

建议：从 `local/evals/run.ts`、各 CLI 场景及脚本入口追踪 `isolatedRoot`；如属于命令入口，将其纳入 Knip 配置，否则按实际使用范围收窄导出。

### local-K013 · absoluteSetting

Knip 未识别到该值导出的外部使用者。 [local/evals/instance.ts:212](</Users/silas/workspace/planloom/local/evals/instance.ts:212>)

源码 `` export function absoluteSetting(name: string, fallback?: string): string { ``。同名导入见 [local/evals/world-check.ts:4](</Users/silas/workspace/planloom/local/evals/world-check.ts:4>)。应先按模块路径核对其来源，尤其注意评估脚本和拆行导入。

建议：从 `local/evals/run.ts`、各 CLI 场景及脚本入口追踪 `absoluteSetting`；如属于命令入口，将其纳入 Knip 配置，否则按实际使用范围收窄导出。

### local-K014 · compareSnapshot

Knip 未识别到该值导出的外部使用者。 [local/evals/snapshots.ts:10](</Users/silas/workspace/planloom/local/evals/snapshots.ts:10>)

源码 `` export async function compareSnapshot(expectedFile: string | string[], evidence: string, observed: unknown) { ``。同名导入见 [local/evals/world-check.ts:5](</Users/silas/workspace/planloom/local/evals/world-check.ts:5>)。应先按模块路径核对其来源，尤其注意评估脚本和拆行导入。

建议：从 `local/evals/run.ts`、各 CLI 场景及脚本入口追踪 `compareSnapshot`；如属于命令入口，将其纳入 Knip 配置，否则按实际使用范围收窄导出。

### local-K015 · WorkflowTrace

Knip 未识别到该类型导出的外部使用者。 [local/evals/goal-workflow-cases.ts:4](</Users/silas/workspace/planloom/local/evals/goal-workflow-cases.ts:4>)

源码 `` export type WorkflowTrace = Awaited<ReturnType<CodexSession['turn']>> ``。同名导入见 [local/evals/goal-write-recovery.ts:4](</Users/silas/workspace/planloom/local/evals/goal-write-recovery.ts:4>)。应先按模块路径核对其来源，尤其注意评估脚本和拆行导入。

建议：从 `local/evals/run.ts`、各 CLI 场景及脚本入口追踪 `WorkflowTrace`；如属于命令入口，将其纳入 Knip 配置，否则按实际使用范围收窄导出。

## 编译器与构建器的两项补充发现

### TS-01 · 评估脚本导入了未使用的函数

在 `local/tsconfig.evals.json` 上启用 `--noEmit --noUnusedLocals --noUnusedParameters` 得到 `evals/discovery.ts(3,26): error TS6133: 'readFile' is declared but its value is never read.` 文件其余位置没有使用该标识符。建议移除该命名导入，并把评估配置纳入同一只读检查。[local/evals/discovery.ts:3](</Users/silas/workspace/planloom/local/evals/discovery.ts:3>)

### BUILD-01 · Web 主脚本超过构建器的体积提示线

生产构建生成单个 1,875.23 kB 的 JS 入口，gzip 后为 575.05 kB。Vite 对压缩前超过 500 kB 的块给出提示。路由插件配置了 `autoCodeSplitting: false`，紧邻的注释说明已打开页面在本地服务停止后仍须能切换路由。当前数据仅证明包体积，未测量启动延迟。建议先测量本机冷启动与解析时间；若确有成本，优先移除无用依赖或裁剪大组件，保留离线路由可用性。[web/vite.config.ts:11](</Users/silas/workspace/planloom/web/vite.config.ts:11>)
