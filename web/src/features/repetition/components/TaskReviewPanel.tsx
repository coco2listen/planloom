import { useQuery } from '@tanstack/react-query';
import { useLocation } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Input } from '../../../components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { useServiceUnavailable } from '../../../app/service-health';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { getSchedulePage, schedulePageQueryKey } from '../../schedule/api/schedule';
import { transitionReviewSequence, updateReviewIntervals, type ReviewInterval } from '../api/review-sequences';
import type { ReviewSequence } from '../types/repetition';
import { reviewRoundAnchor } from './ReviewRoundDetails';
import './task-review.css';

const statuses = { ACTIVE: '进行中', PAUSED: '已暂停', ENDED: '已结束', VOIDED: '已作废' } as const;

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
  const disclosure = useRef<HTMLDetailsElement>(null);
  const heading = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!hash.startsWith('review-round-')) return;
    if (disclosure.current) disclosure.current.open = true;
    const frame = requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return;
      const round = document.getElementById(hash) ?? heading.current;
      round?.focus({ preventScroll: true });
      round?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash]);
  if (!review.needsReview && !review.sequences.length) return null;
  const activeRound = review.sequences.filter(sequence => sequence.status === 'ACTIVE')
    .flatMap(sequence => sequence.rounds.filter(round => !round.passBusinessDate && round.dueDate))
    .sort((left, right) => (left.dueDate ?? '').localeCompare(right.dueDate ?? ''))[0];
  return <details ref={disclosure} className="panel task-detail-section task-detail-collapse task-review-panel">
    <summary ref={heading}>
      <span>复习</span>
      {activeRound?.dueDate && <span className="task-review-next muted">
        {activeRound.overdueDays ? `逾期 ${activeRound.overdueDays} 天` : `${shortDate(activeRound.dueDate)}到期`}
      </span>}
      <ChevronRight size={16} aria-hidden="true" />
    </summary>
    {!review.locked && review.needsReview && <IntervalExplanation />}
    {review.sequences.map(sequence => <SequenceCard key={sequence.reviewSequenceId} sequence={sequence}
      taskName={taskName} refresh={refresh} />)}
  </details>;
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
    <summary>复习间隔 <ChevronRight size={16} aria-hidden="true" /></summary>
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
  const intervalTrigger = useRef<HTMLButtonElement>(null);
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
      <h3>{sequence.learningCompletion?.topic ?? (sequence.learningCompletion ? '整项学习' : '复习序列')}</h3>
      <p className="muted">{shortDate(sequence.baseBusinessDate)}{sequence.learningCompletion ? '学完' : '开始'} · {statuses[sequence.status]}</p>
      {sequence.learningCompletion && <p>{sequence.learningCompletion.content}</p>}
    </div>
    <ol>{sequence.rounds.map(round => <li key={round.round}
      id={reviewRoundAnchor({ reviewSequenceId: sequence.reviewSequenceId, round: round.round })} tabIndex={-1}>
      <strong>第 {round.round} 轮</strong>
      <span className="muted">{round.dueDate
        ? `到期 ${shortDate(round.dueDate)} · 间隔 ${round.intervalDays} 天`
        : `上一轮完成后 ${round.intervalDays} 天`}
        {round.overdueDays && ` · 逾期 ${round.overdueDays} 天`}</span>
      {round.passBusinessDate
        ? <span>{shortDate(round.passBusinessDate)} 达标</span>
        : current?.round === round.round && sequence.status !== 'VOIDED'
          ? <span>{sequence.status === 'PAUSED' ? '未达标' : '待确认达标'}</span>
          : null}
    </li>)}</ol>
    {!edit && error != null && <Feedback error={error} />}
    {actions.length > 0 && <div className="task-review-actions">
      {actions.includes('ADJUST_INTERVALS') && <Popover open={Boolean(edit)} onOpenChange={next => {
        if (!active.current) {
          setEdit(next ? sequence : undefined);
          setError(undefined);
        }
      }}>
        <PopoverTrigger asChild><button ref={intervalTrigger} type="button" className="task-detail-edit" disabled={submitting}>
          调整剩余间隔
        </button></PopoverTrigger>
        {edit && <PopoverContent align="end" className="task-review-editor" aria-label="调整剩余复习间隔"
          onCloseAutoFocus={event => {
            if (document.activeElement === document.body) {
              event.preventDefault();
              intervalTrigger.current?.focus({ preventScroll: true });
            }
          }}>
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
