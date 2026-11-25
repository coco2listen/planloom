import type { GoalDetail } from '../types/goal';
import { investment } from '../pages/goal-display';

function percentage(done: number, total: number) {
  return Math.min(100, done / total * 100);
}

function ProgressTrack({ name, value, percent, segments = 0, filled = 0 }: {
  name: string;
  value: string;
  percent: number;
  segments?: number;
  filled?: number;
}) {
  return <span className="goal-detail-progress-track" role="progressbar" aria-label={name}
    aria-valuenow={Math.round(percent)} aria-valuetext={value}>
    {segments > 0
      ? Array.from({ length: segments }, (_, index) =>
        <span className="goal-detail-progress-segment" data-achieved={index < filled || undefined} key={index} />)
      : <span className="goal-detail-progress-segment">
        <span className="goal-progress-fill" style={{ width: percent + '%' }} />
      </span>}
  </span>;
}

export function GoalProgress({ progress }: { progress: GoalDetail['progress'] }) {
  const { milestoneCounts, tasks, totalInvestmentSeconds: total, monthInvestmentSeconds: month } = progress;
  const milestoneTotal = milestoneCounts.achieved + milestoneCounts.paused + milestoneCounts.notAchieved;
  if (!milestoneTotal && !tasks.total && total === null) return null;

  const milestoneValue = milestoneCounts.achieved + ' / ' + milestoneTotal;
  const taskValue = tasks.done + ' / ' + tasks.total;
  const share = total !== null && total > 0 && month !== null ? percentage(month, total) : null;

  return <section className="goal-detail-progress" aria-label="目标进展">
    <dl>
      {milestoneTotal > 0 && <div>
        <dt>里程碑</dt>
        <dd>{milestoneValue}</dd>
        <dd><ProgressTrack name="里程碑达成" value={milestoneValue}
          percent={percentage(milestoneCounts.achieved, milestoneTotal)}
          segments={milestoneTotal <= 24 ? milestoneTotal : 0} filled={milestoneCounts.achieved} /></dd>
      </div>}
      {tasks.total > 0 && <div>
        <dt>任务完成</dt>
        <dd>{taskValue}</dd>
        <dd><ProgressTrack name="任务完成" value={taskValue} percent={percentage(tasks.done, tasks.total)} /></dd>
      </div>}
      {total !== null && <div className="goal-investment-pair">
        <dt>累计投入</dt>
        <dd>{investment(total)}</dd>
        {month !== null && share !== null && <dd>
          <ProgressTrack name="本月投入占比" percent={share}
            value={`本月 ${investment(month)}，占累计投入 ${investment(total)}的 ${Math.round(share)}%`} />
        </dd>}
        <dd className="goal-detail-investment-month">{month === null ? '本月未记录' : '本月 ' + investment(month)}</dd>
      </div>}
    </dl>
  </section>;
}
