import { investment } from '../pages/goal-display';

export function GoalInvestment({ total, month }: { total: number | null; month: number | null }) {
  if (total === null) return null;

  const percentage = total > 0 && month !== null ? Math.min(100, month / total * 100) : null;
  const totalTime = investment(total);
  const monthTime = month === null ? null : investment(month);

  return <div>
    <dt>累计投入</dt>
    <dd>
      <p>{totalTime}</p>
      {percentage !== null && <span className="goal-investment-track" role="progressbar" aria-label="本月投入占比"
        aria-valuenow={Math.round(percentage)}
        aria-valuetext={'本月 ' + monthTime + '，占累计投入 ' + totalTime + '的 ' + Math.round(percentage) + '%'}>
        <span style={{ width: percentage + '%' }} />
      </span>}
      <p className="muted">{monthTime === null ? '本月未记录' : '本月 ' + monthTime}</p>
    </dd>
  </div>;
}
