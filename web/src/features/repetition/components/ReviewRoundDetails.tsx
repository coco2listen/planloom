import { ChevronDown, CircleCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ReviewRoundVO } from '../../dayplan/types/dayplan';
import { displayBusinessTime, displayDuration, displayMonthDay, displayRange } from '../../../lib/business-time';

export function reviewRoundAnchor(review: { reviewSequenceId: string; round: number }) {
  return `review-round-${review.reviewSequenceId}-${review.round}`;
}

export function ReviewRoundDetails({ review, zone, action }: { review: ReviewRoundVO; zone: string; action?: ReactNode }) {
  const passed = review.passedAt && displayBusinessTime(review.passedAt, zone);
  return <section className="day-detail-section day-plan-review-round" aria-label="复习轮次">
    <details className="day-plan-review-scope">
      <summary>复习范围与完成标准 <ChevronDown size={16} aria-hidden /></summary>
      <dl className="day-review-requirements">
        <dt>{review.topic ? `主题「${review.topic}」（原任务「${review.sourceTaskName}」）`
          : `锁定范围（原任务「${review.sourceTaskName}」）`}</dt>
        <dd>{review.lockedScope || '未填写'}</dd>
        <dt>完成标准</dt><dd>{review.completionCriteria || '未填写'}</dd>
      </dl>
    </details>
    {review.roundPlanItems.length > 1 && <p className="day-panel-note">
      第 {review.round} 轮共 {review.roundPlanItems.length} 个计划项：
      {review.roundPlanItems.map(item => displayRange(item.timeRange, zone)).join('、')}
    </p>}
    {!!review.investments?.length && <details className="day-plan-review-scope">
      <summary>实际投入（{review.investments.length} 段） <ChevronDown size={16} aria-hidden /></summary>
      <ul className="day-panel-note">
        {review.investments.map(segment => <li key={segment.segmentId}>
          {displayMonthDay(segment.businessDate)} · {displayDuration(
            Math.floor((Date.parse(segment.endedAt) - Date.parse(segment.startedAt)) / 1000))}
        </li>)}
      </ul>
    </details>}
    {passed ? <div className="day-row day-review-passed-row">
      <span className="day-review-passed"><CircleCheck size={15} aria-hidden />第 {review.round} 轮已于 {passed} 确认达标</span>
      {action}
    </div>
      : action && <div className="day-row">
        <p className="day-panel-note">同一轮只需确认一次。确认后保留各计划项的执行状态与记录。</p>
        {action}
      </div>}
  </section>;
}
