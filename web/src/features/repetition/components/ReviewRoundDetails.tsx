import { ChevronDown } from 'lucide-react';
import type { ReviewRoundVO } from '../../dayplan/types/dayplan';

export function ReviewRoundDetails({ review }: { review: ReviewRoundVO }) {
  return <section className="day-detail-section" aria-label="复习轮次">
    {review.passedAt && <span className="day-badge">本轮已确认达标</span>}
    <details className="day-feedback-extra">
      <summary>复习范围与完成标准 <ChevronDown size={16} aria-hidden /></summary>
      <div className="day-detail-field">
        <span>锁定范围（原任务「{review.sourceTaskName}」）</span>
        <span>{review.lockedScope || '未填写'}</span>
      </div>
      <div className="day-detail-field">
        <span>完成标准</span><span>{review.completionCriteria || '未填写'}</span>
      </div>
    </details>
  </section>;
}
