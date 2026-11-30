import { AlertTriangle } from 'lucide-react';
import { notSchedulableReasons } from '../../task/types/task';
import type { SchedulingConflictType, SchedulingConflictVO } from '../types/dayplan';
import { displayDuration, displayRange, displayTime } from '../../../lib/business-time';

export const schedulingConflictLabels: Record<SchedulingConflictType, string> = {
  TIME_OVERLAP: '计划时段重叠',
  CAPACITY_EXCEEDED: '容量超出',
  DEPENDENCY_UNMET: '依赖尚未满足',
  FIXED_OCCUPATION: '占用固定活动',
  SLEEP_OR_FREE_TIME: '占用睡眠或自由时间',
  MISSING_BREAK: '缺少必要休息',
  NOT_SCHEDULABLE: '不可排程',
};

export function SchedulingConflicts({ conflicts, zone, select, taskDraft }: {
  conflicts: SchedulingConflictVO[];
  zone: string;
  select?: (id: string) => void;
  taskDraft?: boolean;
}) {
  return <>{conflicts.map((conflict, index) => <div className="day-alert" id={select ? `draft-conflict-${index}` : undefined}
    tabIndex={select ? -1 : undefined} data-task-conflict={taskDraft || undefined} key={`${conflict.type}-${conflict.anchorAt}-${index}`}>
    {taskDraft ? <div><AlertTriangle size={14} aria-hidden />{schedulingConflictLabels[conflict.type]}{conflict.capacity?.scheduleNotConfigured
      ? ' · 作息未配置' : ` · ${displayTime(conflict.anchorAt, zone)}`}</div>
      : <>{schedulingConflictLabels[conflict.type]} · {displayTime(conflict.anchorAt, zone)}</>}
    {taskDraft && conflict.capacity?.scheduleNotConfigured && conflict.capacity.scheduledMinutes > 0 &&
      <p>草稿已安排 {displayDuration(conflict.capacity.scheduledMinutes * 60).replace(/(小时 \d+) 分钟$/, '$1 分')}。配置作息后重新计算可分配时间与排程冲突。</p>}
    {conflict.occupation && <p>{conflict.occupation.activityTag.name} · {displayRange(conflict.occupation.timeRange, zone)}</p>}
    {conflict.dependency && <p>{conflict.dependency.taskName}{conflict.dependency.predecessorCancelled ? ' · 依赖已取消' : '尚未完成'}</p>}
    {conflict.missingBreak && <p>相邻任务间隔 {conflict.missingBreak.gapMinutes} 分钟，至少需要休息 {conflict.missingBreak.requiredMinutes} 分钟。</p>}
    {conflict.notSchedulable && <p>{notSchedulableReasons[conflict.notSchedulable.reason]}</p>}
    {select && <button type="button" className="day-link" onClick={() => select(conflict.planItemIds[0])}>定位到计划项</button>}
  </div>)}</>;
}
