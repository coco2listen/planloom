import { ChevronDown, CircleCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ReviewRoundVO } from '../../dayplan/types/dayplan';
import { displayRange } from '../../dayplan/components/DayFrame';

export function reviewRoundAnchor(review: { reviewSequenceId: string; round: number }) {
  return `review-round-${review.reviewSequenceId}-${review.round}`;
}

export function ReviewRoundDetails({ review, zone, action }: { review: ReviewRoundVO; zone: string; action?: ReactNode }) {
  const passed = review.passedAt && new Intl.DateTimeFormat('zh-CN', {
    timeZone: zone, month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(review.passedAt));
  return <section className="day-detail-section day-plan-review-round" aria-label="复习轮次">
    <details className="day-plan-review-scope">
      <summary>复习范围与完成标准 <ChevronDown size={16} aria-hidden /></summary>
      <dl className="day-review-requirements">
        <dt>锁定范围（原任务「{review.sourceTaskName}」）</dt>
        <dd>{review.lockedScope || '未填写'}</dd>
        <dt>完成标准</dt><dd>{review.completionCriteria || '未填写'}</dd>
      </dl>
    </details>
    {review.roundPlanItems.length > 1 && <p className="day-panel-note">
      第 {review.round} 轮共 {review.roundPlanItems.length} 个计划项：
      {review.roundPlanItems.map(item => displayRange(item.timeRange, zone)).join('、')}
    </p>}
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
