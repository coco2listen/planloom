import { goalPrecedenceMessage, phasePrecedenceMessage } from '../../task/components/TaskDependencyLock';
import { notSchedulableReasons } from '../../task/types/task';
import type { SchedulingConflictType, SchedulingConflictVO } from '../types/dayplan';
import { displayRange, displayTime } from '../../../lib/business-time';

const schedulingConflictLabels: Record<SchedulingConflictType, string> = {
  TIME_OVERLAP: '计划时段重叠',
  CAPACITY_EXCEEDED: '容量超出',
  DEPENDENCY_UNMET: '依赖尚未满足',
  FIXED_OCCUPATION: '占用固定活动',
  SLEEP_OR_FREE_TIME: '占用睡眠或自由时间',
  MISSING_BREAK: '缺少必要休息',
  NOT_SCHEDULABLE: '不可排程',
};

type Dependency = NonNullable<SchedulingConflictVO['dependency']>;

export function schedulingDependencyKey(dependency: Dependency) {
  if (dependency.goal) return `goal:${dependency.goal.id}`;
  if (dependency.phase) return `phase:${dependency.phase.id}`;
  return `task:${dependency.taskId}`;
}

export function schedulingDependencyLabel(dependency: Dependency) {
  if (dependency.goal) return goalPrecedenceMessage([dependency.goal]);
  if (dependency.phase) return phasePrecedenceMessage([dependency.phase]);
  return `前置任务「${dependency.taskName}」${dependency.predecessorCancelled ? '已取消' : '尚未完成'}`;
}

function breakConflictText({ gapMinutes, requiredMinutes, focusLimitMinutes, delayedRestUnavailable }:
  NonNullable<SchedulingConflictVO['missingBreak']>) {
  if (focusLimitMinutes) return `专注时段超过 ${focusLimitMinutes} 分钟，请分段或另选时段。`;
  if (delayedRestUnavailable) return `随后只有 ${gapMinutes} 分钟可休息，需要连续 ${requiredMinutes} 分钟。`;
  return `休息间隔 ${gapMinutes} 分钟，至少需要休息 ${requiredMinutes} 分钟。`;
}

export function SchedulingConflicts({ conflicts, zone }: {
  conflicts: SchedulingConflictVO[];
  zone: string;
}) {
  return <>{conflicts.map((conflict, index) => <div className="day-alert" key={`${conflict.type}-${conflict.anchorAt}-${index}`}>
    {schedulingConflictLabels[conflict.type]} · {displayTime(conflict.anchorAt, zone)}
    {conflict.occupation && <p>{conflict.occupation.activityTag.name} · {displayRange(conflict.occupation.timeRange, zone)}</p>}
    {conflict.dependency && <p>{schedulingDependencyLabel(conflict.dependency)}</p>}
    {conflict.missingBreak && <p>{breakConflictText(conflict.missingBreak)}</p>}
    {conflict.notSchedulable && <p>{notSchedulableReasons[conflict.notSchedulable.reason]}</p>}
  </div>)}</>;
}
