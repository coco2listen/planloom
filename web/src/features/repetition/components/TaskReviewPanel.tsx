import { useQuery } from '@tanstack/react-query';
import { useLocation } from '@tanstack/react-router';
import { ChevronDown } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { StatusBadge } from '../../../components/common/StatusBadge';
import { Input } from '../../../components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { useServiceUnavailable } from '../../settings/api/health';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { getSchedulePage, schedulePageQueryKey } from '../../schedule/api/schedule';
import { transitionReviewSequence, updateReviewIntervals, type ReviewInterval } from '../api/review-sequences';
import type { ReviewSequence } from '../types/repetition';
import { reviewRoundAnchor } from './ReviewRoundDetails';
import './task-review.css';

const statuses = { ACTIVE: '进行中', PAUSED: '已暂停', ENDED: '已结束', VOIDED: '已作废' } as const;
const tones = { ACTIVE: 'ACTIVE', PAUSED: 'PAUSED', ENDED: 'COMPLETED', VOIDED: 'CANCELLED' } as const;

function shortDate(date: string) {
  const [, month, day] = date.split('-');
  return `${Number(month)}月${Number(day)}日`;
}

export function TaskReviewPanel({ review, taskName, refresh }: {
  review: { needsReview: boolean; locked: boolean; sequences: ReviewSequence[] };
  taskName: string;
  refresh: () => Promise<unknown>;
}) {
  const hash = useLocation({ select: location => location.hash });
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (!hash.startsWith('review-round-')) return;
    const frame = requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return;
      const round = document.getElementById(hash) ?? heading.current;
      round?.focus({ preventScroll: true });
      round?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash]);
  return <section className="panel task-detail-section task-review-panel">
    <h2 ref={heading} tabIndex={-1}>复习</h2>
    <dl className="task-detail-facts"><div><dt>需要复习</dt>
      <dd>{review.needsReview ? '是' : '否'}{review.locked && '（已锁定）'}</dd></div></dl>
    {!review.locked && <small className="muted">{review.needsReview
      ? '确认任务完成后开启复习序列，并锁定「需要复习」。'
      : '设为「是」后，确认任务完成时开启复习序列。'}</small>}
    {!review.locked && review.needsReview && <IntervalExplanation />}
    {review.sequences.map(sequence => <SequenceCard key={sequence.reviewSequenceId} sequence={sequence}
      taskName={taskName} refresh={refresh} />)}
  </section>;
}

function IntervalExplanation() {
  const [expanded, setExpanded] = useState(false);
  const defaults = useQuery({
    queryKey: schedulePageQueryKey(),
    queryFn: ({ signal }) => getSchedulePage(signal),
    enabled: expanded,
  });
  const settings = defaults.data?.data.data.repetitionSettings;
  return <details className="task-detail-collapse task-review-explanation"
    onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary>{expanded ? '收起复习间隔' : '查看复习间隔'} <ChevronDown size={16} aria-hidden="true" /></summary>
    {settings && <p>确认任务完成后开启复习序列：第 1 轮在完成确认日期后 {settings.round1Days} 天到期，之后各轮在上一次复习完成日期后 {[settings.round2Days, settings.round3Days, settings.round4Days, settings.round5Days].join('、')} 天到期（间隔取开启时作息页的默认值）；「需要复习」随之锁定。</p>}
    {defaults.isPending && expanded && <p role="status">正在读取默认复习间隔…</p>}
    {defaults.error && <Feedback error={defaults.error} retry={() => void defaults.refetch()} />}
  </details>;
}

function SequenceCard({ sequence, taskName, refresh }: {
  sequence: ReviewSequence;
  taskName: string;
  refresh: () => Promise<unknown>;
}) {
  const actions = sequence.allowedActions;
  const current = sequence.rounds.find(round => !round.passBusinessDate);
  const [submitting, setSubmitting] = useState(false);
  const [edit, setEdit] = useState<ReviewSequence>();
  const [error, setError] = useState<unknown>();
  const active = useRef(false);
  const key = useIdempotencyKey();
  const disconnected = useServiceUnavailable();

  async function write(action: 'pause' | 'resume' | 'intervals', baseVersion: number, intervals: ReviewInterval[] = []) {
    if (disconnected || active.current) return;
    active.current = true;
    setSubmitting(true);
    setError(undefined);
    try {
      const headers = key.headers({ action, baseVersion, intervals }).headers;
      if (action === 'intervals') await updateReviewIntervals(sequence.reviewSequenceId, baseVersion, intervals, headers);
      else await transitionReviewSequence(sequence.reviewSequenceId, action, baseVersion, headers);
      key.clear();
      setEdit(undefined);
    } catch (failure) {
      setError(failure);
    } finally {
      await refresh();
      active.current = false;
      setSubmitting(false);
    }
  }

  return <section className="task-review-sequence">
    <div className="task-review-sequence-head">
      <h3>复习序列 <StatusBadge status={tones[sequence.status]}>{statuses[sequence.status]}</StatusBadge></h3>
      <p className="muted">基准：{shortDate(sequence.baseBusinessDate)} 确认完成</p>
    </div>
    <ol>{sequence.rounds.map(round => <li key={round.round}
      id={reviewRoundAnchor({ reviewSequenceId: sequence.reviewSequenceId, round: round.round })} tabIndex={-1}>
      <strong>第 {round.round} 轮</strong>
      <span className="muted">间隔 {round.intervalDays} 天</span>
      <span className="muted">{round.dueDate ? `到期 ${shortDate(round.dueDate)}` : `上一轮完成后 ${round.intervalDays} 天`}
        {round.overdueDays && ` · 逾期 ${round.overdueDays} 天`}</span>
      {round.passBusinessDate
        ? <StatusBadge status="COMPLETED">{shortDate(round.passBusinessDate)} 达标</StatusBadge>
        : current?.round === round.round && sequence.status !== 'VOIDED'
          ? <StatusBadge status={sequence.status === 'PAUSED' ? 'NOT_ACHIEVED' : 'PAUSED'}>
            {sequence.status === 'PAUSED' ? '未达标' : '待确认达标'}
          </StatusBadge>
          : null}
    </li>)}</ol>
    {sequence.status === 'ACTIVE' && <small className="muted task-review-confirm-hint">
      复习达标在承载它的复习计划项或计划外活动上确认。
    </small>}
    {sequence.status === 'PAUSED' && current && <small className="muted">
      恢复后继续第 {current.round} 轮，到期日仍按上一次确认的业务日期推导。
    </small>}
    {sequence.status === 'ENDED' && <small className="muted">五轮全部达标，不能通过恢复新增轮次。</small>}
    {!edit && error != null && <Feedback error={error} />}
    {actions.length > 0 && <div className="task-review-actions">
      {actions.includes('ADJUST_INTERVALS') && <Popover open={Boolean(edit)} onOpenChange={next => {
        if (!active.current) {
          setEdit(next ? sequence : undefined);
          setError(undefined);
        }
      }}>
        <PopoverTrigger asChild><button type="button" className="task-detail-edit" disabled={submitting}>
          调整剩余间隔
        </button></PopoverTrigger>
        {edit && <PopoverContent align="end" className="task-review-editor" aria-label="调整剩余复习间隔">
          <IntervalForm sequence={edit} taskName={taskName} error={error} submitting={submitting}
            close={() => { setEdit(undefined); setError(undefined); }}
            save={intervals => void write('intervals', edit.version, intervals)} />
        </PopoverContent>}
      </Popover>}
      {actions.includes('PAUSE') && <button type="button" className="button" disabled={disconnected || submitting}
        onClick={() => void write('pause', sequence.version)}>暂停复习</button>}
      {actions.includes('RESUME') && <button type="button" className="button-secondary" disabled={disconnected || submitting}
        onClick={() => void write('resume', sequence.version)}>恢复复习</button>}
    </div>}
  </section>;
}

function IntervalForm({ sequence, taskName, error, submitting, close, save }: {
  sequence: ReviewSequence;
  taskName: string;
  error: unknown;
  submitting: boolean;
  close: () => void;
  save: (intervals: ReviewInterval[]) => void;
}) {
  const remaining = sequence.rounds.filter(round => !round.passBusinessDate);
  const latest = sequence.rounds.findLast(round => round.passBusinessDate);
  const [values, setValues] = useState<Record<number, string>>({});
  const changed = remaining.filter(round => values[round.round] !== undefined
    && Number(values[round.round]) !== round.intervalDays);

  const disconnected = useServiceUnavailable();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (changed.length) save(changed.map(round => ({ round: round.round, days: Number(values[round.round]) })));
  }

  return <form className="stack" onSubmit={submit}>
    <h3>调整剩余复习间隔</h3>
    <p className="muted">{taskName}{latest?.passBusinessDate
      && ` · 第 ${latest.round} 轮已于 ${shortDate(latest.passBusinessDate)} 达标，间隔 ${latest.intervalDays} 天不再修改`}</p>
    {remaining.map(round => <label className="task-review-editor-row" key={round.round}>
      <span>第 {round.round} 轮</span>
      <Input type="number" min="1" max="2147483647" step="1" required disabled={submitting}
        aria-label={`第 ${round.round} 轮（天）`} value={values[round.round] ?? String(round.intervalDays)}
        onChange={event => setValues({ ...values, [round.round]: event.target.value })} />
      <span>天</span>
      <small className="muted">{round.dueDate ? `到期 ${shortDate(round.dueDate)}`
        : '上一轮完成后推导'}</small>
    </label>)}
    <p className="task-review-editor-note">保存后重新计算剩余轮次的到期日。已完成轮次与默认间隔保持原值。</p>
    <Feedback error={error} />
    <div className="task-review-actions">
      <button type="button" className="button" disabled={submitting} onClick={close}>取消</button>
      <button type="submit" className="button-primary" disabled={disconnected || submitting || !changed.length}>
        {submitting ? '保存中…' : '保存间隔'}
      </button>
    </div>
  </form>;
}
