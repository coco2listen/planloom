import { Calendar, CalendarOff, CircleAlert, Clock, Flag, Minus } from 'lucide-react';
import type { ReactNode } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { TaskDependencyLock } from '../../task/components/TaskDependencyLock';
import { dateLabel, deadlineHint } from '../pages/goal-display';
import { goalDeadlinePosition, type GoalDeadlineWindow } from '../pages/goal-deadline-window';
import { priorities, type GoalListItem, type Priority, type ProgressRatio } from '../types/goal';

export function GoalMetric({ label, value, children, dependencyLock = false }: {
  label: string;
  value: ReactNode;
  children: ReactNode;
  dependencyLock?: boolean;
}) {
  const accessibleName = typeof value === 'string' ? `${label}：${value}` : label;
  const trigger = <PopoverTrigger className="goal-metric" type="button" aria-label={accessibleName}>
    <span className="goal-metric-graphic" aria-hidden="true">{children}</span>
  </PopoverTrigger>;
  return <Popover>
    {dependencyLock ? <TaskDependencyLock message={value}>{trigger}</TaskDependencyLock> : trigger}
    <PopoverContent className="goal-metric-popover" aria-label={label} sideOffset={5} collisionPadding={10}>
      <span>{label}</span>
      <div>{value}</div>
    </PopoverContent>
  </Popover>;
}

const priorityChevronPositions = { HIGH: [3, 9, 15], MEDIUM: [6, 12], LOW: [9] };

export function PriorityGlyph({ priority }: { priority: Priority }) {
  return <svg className="goal-priority-glyph" data-priority={priority} width="20" height="20" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" focusable="false" aria-hidden="true">
    {priorityChevronPositions[priority].map(y => <path key={y} d={`M7 ${y + 5}l5-5 5 5`} />)}
  </svg>;
}

export function GoalPriorityMetric({ priority }: { priority: Priority }) {
  return <GoalMetric label="优先级" value={priorities[priority]}><PriorityGlyph priority={priority} /></GoalMetric>;
}

export function GoalProgressMetric({ tasks, milestones }: { tasks: ProgressRatio; milestones: ProgressRatio }) {
  const hasTasks = tasks.total > 0;
  const { done, total } = hasTasks ? tasks : milestones;
  const value = total > 0 ? Math.max(0, Math.min(done, total)) : 0;
  const detail = total > 0 ? `${hasTasks ? '任务' : '里程碑'}完成 ${value} / ${total}` : '暂无任务或里程碑';
  const reading = total > 0 ? `${value} / ${total}${hasTasks ? ' 任务' : ''}` : '';
  return <GoalMetric label="完成计数" value={detail}>
    <span className="goal-progress-graphic" data-zero={total > 0 && value === 0 || undefined}>
      {total > 0 ? <>
        <span className="goal-metric-reading">{reading}</span>
        <progress className="goal-progress-native" value={value} max={total} />
        {!hasTasks && <Flag size={12} />}
      </> : <Minus className="goal-progress-missing" size={12} />}
    </span>
  </GoalMetric>;
}

export function GoalDeadlineMetric({ date, hint, window }: {
  date: GoalListItem['deadlineDate'];
  hint: GoalListItem['deadlineHint'];
  window: GoalDeadlineWindow | null;
}) {
  const marker = date && window ? goalDeadlinePosition(date, window) : null;
  if (!date) return <GoalMetric label="截止日期" value="无截止日期"><CalendarOff size={21} /></GoalMetric>;
  const [year, month, day] = date.split('-').map(Number);
  const currentYear = window ? new Date(window.today).getUTCFullYear() : undefined;
  const shortDate = currentYear === year ? `${month}月${day}日` : `${year}/${month}/${day}`;
  const reading = <time className="goal-metric-reading" dateTime={date}>{shortDate}</time>;
  if (!marker) {
    const details = hint && hint.kind !== 'DAYS_LEFT' ? ' · ' + deadlineHint(hint) : '';
    return <GoalMetric label="截止日期" value={dateLabel(date) + details}><Calendar size={16} />{reading}</GoalMetric>;
  }

  const { edge, days } = marker;
  const state = days < 0 ? 'overdue' : days === 0 ? 'today' : 'upcoming';
  const timing = days < 0 ? ` · 逾期 ${-days} 天` : days === 0 ? ' · 今天截止' : '';
  const outOfRange = edge === 'early' ? ' · 早于近期范围' : edge === 'late' ? ' · 晚于近期范围' : '';
  const StateIcon = state === 'overdue' ? CircleAlert : state === 'today' ? Clock : null;
  return <GoalMetric label="截止日期" value={dateLabel(date) + timing + outOfRange}>
    <span className="goal-deadline-reading" data-deadline-state={state}>
      <Calendar size={16} strokeWidth={1.75} />
      {reading}
      {StateIcon && <StateIcon size={12} aria-hidden="true" />}
    </span>
  </GoalMetric>;
}
