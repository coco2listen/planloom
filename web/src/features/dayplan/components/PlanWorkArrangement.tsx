import { displayRange } from '../../../lib/business-time';
import type { DayPlanItemVO } from '../types/dayplan';

export function PlanWorkArrangement({ item, zone }: {
  item: Pick<DayPlanItemVO, 'timeRange' | 'workIntent' | 'delayedRest'>;
  zone: string;
}) {
  const { workIntent, delayedRest, timeRange } = item;
  const startAt = timeRange.endAt;
  const restRange = delayedRest && {
    startAt,
    endAt: new Date(Date.parse(startAt) + delayedRest.restMinutes * 60_000).toISOString(),
  };
  return <>
    {workIntent && <small className="day-panel-note">{workIntent === 'OUTCOME' ? '预期完成成果' : '按参与时间推进'}</small>}
    {delayedRest && restRange && <small className="day-panel-note">
      {displayRange(restRange, zone)} 休息 · 休息晚 {delayedRest.delayMinutes} 分钟
    </small>}
  </>;
}
