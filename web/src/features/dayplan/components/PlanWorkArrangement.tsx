import type { DayPlanItemVO } from '../types/dayplan';

export function PlanWorkArrangement({ workIntent }: Pick<DayPlanItemVO, 'workIntent'>) {
  if (!workIntent) return null;
  return <small className="day-panel-note">{workIntent === 'OUTCOME' ? '预期完成成果' : '按参与时间推进'}</small>;
}
