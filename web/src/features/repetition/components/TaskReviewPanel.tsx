import { useQuery } from '@tanstack/react-query';
import { useLocation } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Field, FieldGroup, FieldLabel } from '../../../components/ui/field';
import { Input } from '../../../components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { useServiceUnavailable } from '../../../app/service-health';
import { getSchedulePage, schedulePageQueryKey } from '../../schedule/api/schedule';
import { appendReviewRound, endReviewSequence, transitionReviewSequence, updateReviewIntervals, type ReviewInterval } from '../api/review-sequences';
import type { ReviewSequence } from '../types/repetition';
import { reviewRoundAnchor } from './ReviewRoundDetails';
import './task-review.css';

const statuses = { ACTIVE: '进行中', PAUSED: '已暂停', ENDED: '已结束', VOIDED: '已作废' } as const;

function shortDate(date: string) {
  const [, month, day] = date.split('-');
  return `${Number(month)}月${Number(day)}日`;
}

type ReviewCommand = { baseVersion: number } & (
  { action: 'append'; round: number; days: number } | { action: 'end' }
  | { action: 'pause' | 'resume' } | { action: 'intervals'; intervals: ReviewInterval[] }
);
type IntervalBaseline = Pick<ReviewSequence, 'version' | 'rounds'>;
type ReviewDraft = { base: IntervalBaseline; appending: boolean; intervals: Record<number, string>; days: string };

function intervalBaseline(sequence: ReviewSequence): IntervalBaseline {
  return { version: sequence.version, rounds: sequence.rounds.map(({ investments: _investments, ...round }) => round) };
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
    {review.sequences.map(sequence => <SequenceCard key={sequence.reviewSequenceId}
      sequence={sequence} taskName={taskName} refresh={refresh} />)}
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
  const [error, setError] = useState<unknown>();
  const sequenceId = sequence.reviewSequenceId;
  const [draft, setDraft] = useState<ReviewDraft>();
  const edit = draft?.base;
  const appending = draft?.appending;
  const active = useRef(false);
  const intervalTrigger = useRef<HTMLButtonElement>(null);
  const disconnected = useServiceUnavailable();

  function updateDraft(next?: ReviewDraft) {
    setDraft(next);
    setError(undefined);
  }

  async function submitCommand(command: ReviewCommand) {
    if (disconnected || active.current) return;
    active.current = true;
    setSubmitting(true);
    setError(undefined);
    try {
      switch (command.action) {
        case 'append': await appendReviewRound(sequenceId, command.baseVersion, command.days); break;
        case 'end': await endReviewSequence(sequenceId, command.baseVersion); break;
        case 'intervals': await updateReviewIntervals(sequenceId, command.baseVersion, command.intervals); break;
        default: await transitionReviewSequence(sequenceId, command.action, command.baseVersion);
      }
      updateDraft();
      await refresh();
    } catch (failure) {
      setError(failure);
    } finally {
      active.current = false;
      setSubmitting(false);
    }
  }

  const adjusting = actions.includes('ADJUST_INTERVALS');
  const canAppend = actions.includes('APPEND_ROUND');
  const canEnd = actions.includes('END');
  const editingBlocked = disconnected || submitting;

  function transition(action: 'pause' | 'resume') {
    return submitCommand({ action, baseVersion: sequence.version });
  }

  function saveIntervals(baseVersion: number, intervals: ReviewInterval[]) {
    return submitCommand({ action: 'intervals', baseVersion, intervals });
  }

  return <section className="task-review-sequence">
    <div className="task-review-sequence-head">
      <h3>{sequence.learningCompletion?.topic ?? (sequence.learningCompletion ? '整项学习' : '复习序列')}</h3>
      <p className="muted">{shortDate(sequence.baseBusinessDate)}{sequence.learningCompletion ? '学完' : '开始'} · {statuses[sequence.status]}</p>
    </div>
    {sequence.learningCompletion && <p className="task-review-learning-content">{sequence.learningCompletion.content}</p>}
    <ol>{sequence.rounds.map(round => <li key={round.round}
      id={reviewRoundAnchor({ reviewSequenceId: sequence.reviewSequenceId, round: round.round })} tabIndex={-1}>
      <strong>第 {round.round} 轮</strong>
      <span className="muted">{round.dueDate
        ? `到期 ${shortDate(round.dueDate)} · 间隔 ${round.intervalDays} 天`
        : `上一轮完成后 ${round.intervalDays} 天`}
        {round.overdueDays && ` · 逾期 ${round.overdueDays} 天`}</span>
      {round.passBusinessDate
        ? <span>{shortDate(round.passBusinessDate)} 达标</span>
        : current?.round === round.round && (sequence.status === 'ACTIVE' || sequence.status === 'PAUSED')
          ? <span>{sequence.status === 'PAUSED' ? '未达标' : '待确认达标'}</span>
          : null}
    </li>)}</ol>
    {!edit && error != null && <Feedback error={error} />}
    {(actions.length > 0 || edit) && <div className="task-review-actions">
      {(adjusting || canAppend || edit) && <Popover open={Boolean(edit)} onOpenChange={next => {
        if (!active.current) {
          updateDraft(next ? { base: intervalBaseline(sequence), appending: !adjusting, intervals: {}, days: '' } : undefined);
        }
      }}>
        <PopoverTrigger asChild><button ref={intervalTrigger} type="button" className="task-detail-edit" disabled={submitting}>
          {adjusting || (edit && !appending) ? '调整剩余间隔' : '追加一轮'}
        </button></PopoverTrigger>
        {draft && <PopoverContent align="end" className="task-review-editor"
          aria-label={appending ? '追加复习轮次' : '调整剩余复习间隔'}
          onInteractOutside={event => {
            if (submitting || draft.days !== '' || Object.keys(draft.intervals).length > 0) {
              event.preventDefault();
            }
          }}
          onCloseAutoFocus={event => {
            if (document.activeElement === document.body) {
              event.preventDefault();
              intervalTrigger.current?.focus({ preventScroll: true });
            }
          }}>
          {appending ? <AppendRoundForm round={draft.base.rounds.length + 1} error={error}
            days={draft.days} setDays={days => updateDraft({ ...draft, days })} pending={false} submitting={submitting}
            close={() => updateDraft()}
            save={days => void submitCommand({ action: 'append', baseVersion: draft.base.version, round: draft.base.rounds.length + 1, days })} />
            : <>
              <IntervalForm sequence={draft.base} taskName={taskName} error={error}
                values={draft.intervals} setValues={intervals => updateDraft({ ...draft, intervals })}
                locked={!adjusting} submitting={submitting}
                close={() => updateDraft()}
                save={intervals => void saveIntervals(draft.base.version, intervals)} />
              <div className="task-review-actions">
                {canAppend && <Button type="button" variant="ghost" disabled={editingBlocked}
                  onClick={() => updateDraft({ ...draft, appending: true })}>追加一轮</Button>}
                {canEnd && <Button type="button" variant="outline" disabled={editingBlocked}
                  onClick={() => void submitCommand({ action: 'end', baseVersion: draft.base.version })}>结束复习</Button>}
              </div>
            </>}
        </PopoverContent>}
      </Popover>}
      {actions.includes('PAUSE') && <button type="button" className="button" disabled={editingBlocked}
        onClick={() => void transition('pause')}>暂停复习</button>}
      {actions.includes('RESUME') && <button type="button" className="button-secondary" disabled={editingBlocked}
        onClick={() => void transition('resume')}>恢复复习</button>}
    </div>}
  </section>;
}

function IntervalForm({ sequence, taskName, error, locked, submitting, close, save, values, setValues }: {
  sequence: IntervalBaseline;
  taskName: string;
  error: unknown;
  locked: boolean;
  submitting: boolean;
  values: Record<number, string>;
  setValues: (values: Record<number, string>) => void;
  close?: () => void;
  save: (intervals: ReviewInterval[]) => void;
}) {
  const remaining = sequence.rounds.filter(round => !round.passBusinessDate);
  const latest = sequence.rounds.findLast(round => round.passBusinessDate);
  const changed = remaining.filter(round => values[round.round] !== undefined
    && Number(values[round.round]) !== round.intervalDays);

  const disconnected = useServiceUnavailable();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!locked && changed.length) save(changed.map(round => ({ round: round.round, days: Number(values[round.round]) })));
  }

  return <form className="stack" onSubmit={submit}>
    <h3>调整剩余复习间隔</h3>
    <p className="muted">{taskName}{latest?.passBusinessDate
      && ` · 第 ${latest.round} 轮已于 ${shortDate(latest.passBusinessDate)} 达标，间隔 ${latest.intervalDays} 天不再修改`}</p>
    {remaining.map(round => <label className="task-review-editor-row" key={round.round}>
      <span>第 {round.round} 轮</span>
      <Input type="number" min="0" max="2147483647" step="1" required disabled={submitting || locked}
        aria-label={`第 ${round.round} 轮（天）`} value={values[round.round] ?? String(round.intervalDays)}
        onChange={event => setValues({ ...values, [round.round]: event.target.value })} />
      <span>天</span>
      <small className="muted">{round.dueDate ? `到期 ${shortDate(round.dueDate)}`
        : '上一轮完成后推导'}</small>
    </label>)}
    <p className="task-review-editor-note">保存后重新计算剩余轮次的到期日。已完成轮次与默认间隔保持原值。</p>
    <Feedback error={error} />
    <div className="task-review-actions">
      <button type="button" className="button" disabled={submitting || !close} onClick={close}>取消</button>
      <button type="submit" className="button-primary" disabled={disconnected || submitting || locked || !changed.length}>
        {submitting ? '保存中…' : '保存间隔'}
      </button>
    </div>
  </form>;
}

function AppendRoundForm({ round, error, pending, submitting, close, save, days, setDays }: {
  round: number;
  error: unknown;
  pending: boolean;
  submitting: boolean;
  days: string;
  setDays: (days: string) => void;
  close?: () => void;
  save: (days: number) => void;
}) {
  const id = useId();
  const disconnected = useServiceUnavailable();
  return <form className="task-review-editor-form" onSubmit={event => {
    event.preventDefault();
    if (!pending) save(Number(days));
  }}>
    <FieldGroup>
      <Field data-disabled={submitting}>
        <FieldLabel htmlFor={id}>新增轮次间隔（天）</FieldLabel>
        <Input id={id} type="number" min="0" max="2147483647" step="1" required disabled={submitting || pending}
          value={days} onChange={event => setDays(event.target.value)} />
      </Field>
    </FieldGroup>
    <p className="muted">第 {round} 轮从上一轮实际完成的业务日期起算。</p>
    <Feedback error={error} />
    <div className="task-review-actions">
      <Button type="button" variant="outline" disabled={submitting || !close} onClick={close}>取消</Button>
      <Button type="submit" disabled={disconnected || submitting || pending || days === ''}>保存轮次</Button>
    </div>
  </form>;
}
