import type { SchedulingConflictType, SchedulingConflictVO } from '../../../api/generated/model';
import { displayTime } from './DayFrame';

const labels: Record<SchedulingConflictType, string> = {
  TIME_OVERLAP: '计划时段重叠',
  CAPACITY_EXCEEDED: '容量超出',
  DEPENDENCY_UNMET: '依赖尚未满足',
  FIXED_OCCUPATION: '占用固定活动',
  SLEEP_OR_FREE_TIME: '占用睡眠或自由时间',
  MISSING_BREAK: '缺少必要休息',
  NOT_SCHEDULABLE: '不可排程',
};

export function SchedulingConflicts({ conflicts, zone, select }: {
  conflicts: SchedulingConflictVO[];
  zone: string;
  select?: (id: string) => void;
}) {
  return <>{conflicts.map((conflict, index) => <div className="day-alert" key={`${conflict.type}-${conflict.anchorAt}-${index}`}>
    {labels[conflict.type]} · {displayTime(conflict.anchorAt, zone)}
    {select && <button type="button" className="day-link" onClick={() => select(conflict.planItemIds[0])}>定位到计划项</button>}
  </div>)}</>;
}
