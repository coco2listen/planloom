import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useContext, useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Field, FieldGroup, FieldLabel } from '../../../components/ui/field';
import { Input } from '../../../components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { useOnServiceRecovery, useServiceUnavailable } from '../../../app/service-health';
import { getWorkspaceAdmission, WorkspaceAdmissionContext } from '../../../app/workspace-admission';
import { readEditorDraft, storeEditorDraft } from '../../../lib/editorDraft';
import { isUncertainWrite } from '../../../lib/useWriteReadBack';
import { EntityHistory } from '../../audit/components/EntityHistory';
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
const pendingCommands = new Map<string, ReviewCommand>();

function reviewStorageKey(kind: 'draft' | 'pending', workspace: string | undefined, sequenceId: string) {
  return `planloom.review.${kind}:${JSON.stringify([workspace, sequenceId])}`;
}

function intervalBaseline(sequence: ReviewSequence): IntervalBaseline {
  return { version: sequence.version, rounds: sequence.rounds.map(({ investments: _investments, ...round }) => round) };
}

type ReadSequences = () => Promise<ReviewSequence[]>;

export function TaskReviewPanel({ review, taskName, refresh, readSequences }: {
  review: { needsReview: boolean; locked: boolean; sequences: ReviewSequence[] };
  taskName: string;
  refresh: () => Promise<unknown>;
  readSequences: ReadSequences;
}) {
  const workspace = useContext(WorkspaceAdmissionContext).workspace?.path;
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
  useLayoutEffect(() => {
    if (!workspace || !disclosure.current) return;
    if (review.sequences.some(({ reviewSequenceId }) =>
      readEditorDraft(reviewStorageKey('draft', workspace, reviewSequenceId))
      || readEditorDraft(reviewStorageKey('pending', workspace, reviewSequenceId)))) {
      disclosure.current.open = true;
    }
  }, [workspace, review.sequences]);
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
    {review.sequences.map(sequence => <SequenceCard key={JSON.stringify([workspace, sequence.reviewSequenceId])}
      sequence={sequence} workspace={workspace} taskName={taskName} refresh={refresh} readSequences={readSequences} />)}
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

function SequenceCard({ sequence, workspace, taskName, refresh, readSequences }: {
  sequence: ReviewSequence;
  workspace?: string;
  taskName: string;
  refresh: () => Promise<unknown>;
  readSequences: ReadSequences;
}) {
  const actions = sequence.allowedActions;
  const current = sequence.rounds.find(round => !round.passBusinessDate);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>();
  const sequenceId = sequence.reviewSequenceId;
  const scope = JSON.stringify([workspace, sequenceId]);
  const draftKey = reviewStorageKey('draft', workspace, sequenceId);
  const pendingKey = reviewStorageKey('pending', workspace, sequenceId);
  const [draft, setDraft] = useState(() => workspace ? readEditorDraft<ReviewDraft>(draftKey) : undefined);
  const edit = draft?.base;
  const appending = draft?.appending;
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(() => {
    if (!workspace) return undefined;
    return pendingCommands.get(scope) ?? readEditorDraft<ReviewCommand>(pendingKey);
  });
  const [matching, setMatching] = useState(false);
  const [observed, setObserved] = useState<ReviewSequence>();
  const [message, setMessage] = useState<string>();
  const [reading, setReading] = useState(false);
  const readingRef = useRef(false);
  const active = useRef(false);
  const intervalTrigger = useRef<HTMLButtonElement>(null);
  const disconnected = useServiceUnavailable();

  async function refreshAfterWrite() {
    await Promise.all([
      refresh(),
      queryClient.invalidateQueries({ queryKey: ['entity-history', 'REVIEW_SEQUENCE', sequenceId] }),
    ]);
  }

  function updateDraft(next?: ReviewDraft) {
    if (workspace) storeEditorDraft(draftKey, next);
    setDraft(next);
    setError(undefined);
  }

  function resolveCommand() {
    pendingCommands.delete(scope);
    storeEditorDraft(pendingKey, undefined);
    setPending(undefined);
    setObserved(undefined);
    setError(undefined);
  }

  async function readBack(command: ReviewCommand) {
    if (readingRef.current || pendingCommands.get(scope) !== command
      || getWorkspaceAdmission().workspace?.path !== workspace) return;
    readingRef.current = true;
    setReading(true);
    setError(undefined);
    setObserved(undefined);
    setMatching(false);
    try {
      const latest = (await readSequences()).find(row => row.reviewSequenceId === sequenceId);
      if (pendingCommands.get(scope) !== command || getWorkspaceAdmission().workspace?.path !== workspace) return;
      if (!latest) throw new Error('找不到原复习序列。');
      const round = command.action === 'append' ? latest.rounds.find(row => row.round === command.round) : undefined;
      const manuallyEnded = latest.status === 'ENDED' && !latest.allowedActions.includes('APPEND_ROUND');
      const matches = latest.version > command.baseVersion && (() => {
        switch (command.action) {
          case 'append': return round?.intervalDays === command.days;
          case 'end': return manuallyEnded;
          case 'pause': return latest.status === 'PAUSED';
          case 'resume': return latest.status === 'ACTIVE';
          case 'intervals': return command.intervals.every(interval =>
            latest.rounds.some(row => row.round === interval.round && row.intervalDays === interval.days));
        }
      })();
      if (matches) {
        const fact = command.action === 'append' ? `已读回第 ${command.round} 轮，间隔 ${command.days} 天。`
          : command.action === 'end' ? '已读回复习已结束，原轮次和达标记录可查。'
            : command.action === 'intervals' ? '已读回所填的复习间隔。' : `当前复习状态为「${statuses[latest.status]}」。`;
        setMessage(fact + '原请求结果仍待核实。');
        setMatching(true);
      }
      setObserved(latest);
    } catch (failure) {
      setError(new Error('暂时无法核实复习序列，请重新读取。', { cause: failure }));
    } finally {
      readingRef.current = false;
      setReading(false);
    }
  }

  const resumeRead = useEffectEvent(() => {
    if (pending && !observed) {
      if (!pendingCommands.has(scope)) pendingCommands.set(scope, pending);
      void readBack(pending);
    }
  });
  useEffect(() => { resumeRead(); }, []);
  useOnServiceRecovery(() => { if (!active.current) resumeRead(); });

  async function submitCommand(command: ReviewCommand) {
    if (disconnected || active.current || readingRef.current || !workspace
      || getWorkspaceAdmission().workspace?.path !== workspace) return;
    if (pendingCommands.has(scope)) return;
    pendingCommands.set(scope, command);
    storeEditorDraft(pendingKey, command);
    active.current = true;
    setSubmitting(true);
    setError(undefined);
    setMessage(undefined);
    setObserved(undefined);
    try {
      switch (command.action) {
        case 'append': await appendReviewRound(sequenceId, command.baseVersion, command.days); break;
        case 'end': await endReviewSequence(sequenceId, command.baseVersion); break;
        case 'intervals': await updateReviewIntervals(sequenceId, command.baseVersion, command.intervals); break;
        default: await transitionReviewSequence(sequenceId, command.action, command.baseVersion);
      }
      resolveCommand();
      updateDraft();
    } catch (failure) {
      if (isUncertainWrite(failure)) {
        setPending(command);
        await readBack(command);
      } else {
        resolveCommand();
        setError(failure);
      }
    } finally {
      try {
        await refreshAfterWrite();
      } finally {
        active.current = false;
        setSubmitting(false);
      }
    }
  }

  const adjusting = actions.includes('ADJUST_INTERVALS');
  const canAppend = actions.includes('APPEND_ROUND');
  const canEnd = actions.includes('END');
  const commandPending = Boolean(pending);
  const editingBlocked = disconnected || submitting || commandPending;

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
    {!edit && !pending && error != null && <Feedback error={error} />}
    {message && pending && <Feedback><p>{message}</p></Feedback>}
    {pending && <div className="task-review-recovery">
      <Feedback error={error} retry={reading || disconnected ? undefined : () => void readBack(pending)}>
        <p>{pending.action === 'append'
          ? `追加第 ${pending.round} 轮（${pending.days} 天）的结果待核实。`
          : '复习变更结果待核实。'}</p>
        {observed && !matching && <p>{observed.version === pending.baseVersion
          ? '当前序列仍为提交时的版本。'
          : '当前序列已变更。请核对页面中的复习轮次和状态。'}</p>}
      </Feedback>
      {observed && !matching && <p role="status">再次提交可能覆盖更新后的间隔或追加一轮，请先核对当前复习序列。</p>}
      {observed && <Button type="button" variant="outline" disabled={reading || submitting} onClick={() => {
        if (matching) updateDraft();
        else if (draft) updateDraft({ ...draft, base: intervalBaseline(observed) });
        resolveCommand();
      }}>{matching ? '完成核实' : edit ? '保留输入，继续编辑' : '关闭核实'}</Button>}
    </div>}
    {(actions.length > 0 || edit) && <div className="task-review-actions">
      {(adjusting || canAppend || edit) && <Popover open={Boolean(edit)} onOpenChange={next => {
        if (!active.current && !commandPending) {
          updateDraft(next ? { base: intervalBaseline(sequence), appending: !adjusting, intervals: {}, days: '' } : undefined);
        }
      }}>
        <PopoverTrigger asChild><button ref={intervalTrigger} type="button" className="task-detail-edit" disabled={submitting || commandPending}>
          {adjusting || (edit && !appending) ? '调整剩余间隔' : '追加一轮'}
        </button></PopoverTrigger>
        {draft && <PopoverContent align="end" className="task-review-editor"
          aria-label={appending ? '追加复习轮次' : '调整剩余复习间隔'}
          onInteractOutside={event => {
            if (commandPending || draft.days !== '' || Object.keys(draft.intervals).length > 0
              || (event.target instanceof Element && event.target.closest('.task-review-recovery'))) {
              event.preventDefault();
            }
          }}
          onCloseAutoFocus={event => {
            if (document.activeElement === document.body) {
              event.preventDefault();
              intervalTrigger.current?.focus({ preventScroll: true });
            }
          }}>
          {appending ? <AppendRoundForm round={draft.base.rounds.length + 1} error={pending ? undefined : error}
            days={draft.days} setDays={days => updateDraft({ ...draft, days })} pending={commandPending} submitting={submitting}
            close={commandPending ? undefined : () => updateDraft()}
            save={days => void submitCommand({ action: 'append', baseVersion: draft.base.version, round: draft.base.rounds.length + 1, days })} />
            : <>
              <IntervalForm sequence={draft.base} taskName={taskName} error={pending ? undefined : error}
                values={draft.intervals} setValues={intervals => updateDraft({ ...draft, intervals })}
                locked={!adjusting || commandPending} submitting={submitting}
                close={commandPending ? undefined : () => updateDraft()}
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
    {sequence.rounds.length > 5 && <EntityHistory type="REVIEW_SEQUENCE" id={sequenceId} inline />}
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
