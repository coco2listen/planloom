import { useQuery } from '@tanstack/react-query';
import { useLocation } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Field, FieldGroup, FieldLabel } from '../../../components/ui/field';
import { Input } from '../../../components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { useServiceUnavailable } from '../../../app/service-health';
import { displayMonthDay } from '../../../lib/business-time';
import { getSchedulePage, schedulePageQueryKey } from '../../schedule/api/schedule';
import { appendReviewRound, endReviewSequence, transitionReviewSequence, updateReviewIntervals, type ReviewInterval } from '../api/review-sequences';
import type { ReviewSequence } from '../types/repetition';
import { reviewRoundAnchor } from './ReviewRoundDetails';

const statuses = { ACTIVE: '进行中', PAUSED: '已暂停', ENDED: '已结束', VOIDED: '已作废' } as const;
type ReviewCommand = { action: 'append'; days: number } | { action: 'end' } | { action: 'pause' | 'resume' } | { action: 'intervals'; intervals: ReviewInterval[] };
type IntervalBaseline = Pick<ReviewSequence, 'rounds'>;
type ReviewDraft = { base: IntervalBaseline; appending: boolean; intervals: Record<number, string>; days: string };

export function TaskReviewPanel({ review, taskName, refresh }: {
  review: { needsReview: boolean; locked: boolean; sequences: ReviewSequence[] }; taskName: string; refresh: () => Promise<unknown>;
}) {
  const hash = useLocation({ select: l => l.hash }), disclosure = useRef<HTMLDetailsElement>(null), heading = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!hash.startsWith('review-round-')) return;
    if (disclosure.current) disclosure.current.open = true;
    const frame = requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return;
      const el = document.getElementById(hash) ?? heading.current;
      el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash]);

  if (!review.needsReview && !review.sequences.length) return null;
  const activeRound = review.sequences.filter(s => s.status === 'ACTIVE')
    .flatMap(s => s.rounds.filter(r => !r.passBusinessDate && r.dueDate))
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))[0];
  return <details ref={disclosure} className="panel task-detail-section task-detail-collapse !p-[15px] !pb-[11px] !gap-1.5">
    <summary ref={heading}>
      <span>复习</span>
      {activeRound?.dueDate && <span className="ml-auto text-[var(--text-sm)] text-end muted">{activeRound.overdueDays ? `逾期 ${activeRound.overdueDays} 天` : `${displayMonthDay(activeRound.dueDate)}到期`}</span>}
      <ChevronRight size={16} aria-hidden="true" />
    </summary>
    {!review.locked && review.needsReview && <IntervalExplanation />}
    {review.sequences.map(s => <SequenceCard key={s.reviewSequenceId} sequence={s} taskName={taskName} refresh={refresh} />)}
  </details>;
}

function IntervalExplanation() {
  const [expanded, setExpanded] = useState(false);
  const defaults = useQuery({ queryKey: schedulePageQueryKey(), queryFn: ({ signal }) => getSchedulePage(signal), enabled: expanded });
  const s = defaults.data?.data.data.repetitionSettings;
  return <details className="task-detail-collapse px-2.5 text-[var(--text-sm)] mt-0" onToggle={e => setExpanded(e.currentTarget.open)}>
    <summary className="min-h-7">复习间隔 <ChevronRight size={16} aria-hidden="true" /></summary>
    {s && <p className="text-[var(--color-muted-foreground)] text-[var(--text-sm)] leading-[18px]">确认任务完成后开启复习序列：第 1 轮在完成确认日期后 {s.round1Days} 天到期，之后各轮在上一次复习完成日期后 {[s.round2Days, s.round3Days, s.round4Days, s.round5Days].join('、')} 天到期（间隔取开启时作息页的默认值）；「需要复习」随之锁定。</p>}
    {defaults.isPending && expanded && <p className="text-[var(--color-muted-foreground)] text-[var(--text-sm)] leading-[18px]" role="status">正在读取默认复习间隔…</p>}
    {defaults.error && <Feedback error={defaults.error} retry={() => void defaults.refetch()} />}
  </details>;
}

function SequenceCard({ sequence, taskName, refresh }: { sequence: ReviewSequence; taskName: string; refresh: () => Promise<unknown> }) {
  const actions = sequence.allowedActions, current = sequence.rounds.find(r => !r.passBusinessDate), id = sequence.reviewSequenceId;
  const [submitting, setSubmitting] = useState(false), [error, setError] = useState<unknown>(), [draft, setDraft] = useState<ReviewDraft>();
  const active = useRef(false), trigger = useRef<HTMLButtonElement>(null), appendId = useId(), disconnected = useServiceUnavailable();
  const updateDraft = (next?: ReviewDraft) => { setDraft(next); setError(undefined); };

  async function submitCommand(cmd: ReviewCommand) {
    if (disconnected || active.current) return;
    active.current = true; setSubmitting(true); setError(undefined);
    try {
      if (cmd.action === 'append') await appendReviewRound(id, cmd.days);
      else if (cmd.action === 'end') await endReviewSequence(id);
      else if (cmd.action === 'intervals') await updateReviewIntervals(id, cmd.intervals);
      else await transitionReviewSequence(id, cmd.action);
      updateDraft(); await refresh();
    } catch (f) { setError(f); } finally { active.current = false; setSubmitting(false); }
  }

  const adjusting = actions.includes('ADJUST_INTERVALS'), canAppend = actions.includes('APPEND_ROUND'), canEnd = actions.includes('END');
  const blocked = disconnected || submitting, edit = draft?.base, appending = draft?.appending;
  const remaining = edit ? edit.rounds.filter(r => !r.passBusinessDate) : [];
  const latest = edit?.rounds.findLast(r => r.passBusinessDate);
  const changed = draft ? remaining.filter(r => draft.intervals[r.round] !== undefined && Number(draft.intervals[r.round]) !== r.intervalDays) : [];

  return <section className="grid gap-2">
    <div className="flex items-center justify-between flex-wrap gap-x-2 gap-y-1">
      <h3 className="block min-w-0 break-words font-semibold text-[var(--text-sm)] leading-[22px]">{sequence.learningCompletion?.topic ?? (sequence.learningCompletion ? '整项学习' : '复习序列')}</h3>
      <p className="muted text-[var(--text-sm)] leading-[var(--leading-sm)]">{displayMonthDay(sequence.baseBusinessDate)}{sequence.learningCompletion ? '学完' : '开始'} · {statuses[sequence.status]}</p>
    </div>
    {sequence.learningCompletion && <p className="whitespace-pre-wrap break-words text-[var(--text-sm)]">{sequence.learningCompletion.content}</p>}
    <ol className="grid m-0 p-0 rounded-[var(--radius-md)] shadow-[inset_0_0_0_1px_var(--color-border)] divide-y divide-[var(--color-divider)]">{sequence.rounds.map(r => <li key={r.round} id={reviewRoundAnchor({ reviewSequenceId: id, round: r.round })} tabIndex={-1}
      className="grid grid-cols-[48px_minmax(0,1fr)_max-content] max-[380px]:grid-cols-[max-content_minmax(0,1fr)] max-[380px]:py-1 gap-x-2.5 gap-y-1 items-center min-h-[35px] first:min-h-[34px] px-2.5 text-[var(--text-sm)] focus-visible:outline-2 focus-visible:outline-[var(--color-ring)] focus-visible:-outline-offset-2">
      <strong className="font-medium">第 {r.round} 轮</strong>
      <span className="muted">{r.dueDate ? `到期 ${displayMonthDay(r.dueDate)} · 间隔 ${r.intervalDays} 天` : `上一轮完成后 ${r.intervalDays} 天`}{r.overdueDays && ` · 逾期 ${r.overdueDays} 天`}</span>
      {r.passBusinessDate ? <span>{displayMonthDay(r.passBusinessDate)} 达标</span>
        : current?.round === r.round && (sequence.status === 'ACTIVE' || sequence.status === 'PAUSED') ? <span>{sequence.status === 'PAUSED' ? '未达标' : '待确认达标'}</span> : null}
    </li>)}</ol>
    {!edit && error != null && <Feedback error={error} />}
    {(actions.length > 0 || edit) && <div className="flex items-center justify-end flex-wrap gap-2">
      {(adjusting || canAppend || edit) && <Popover open={Boolean(edit)} onOpenChange={next => {
        if (!active.current) updateDraft(next ? { base: { rounds: sequence.rounds.map(({ investments: _, ...r }) => r) }, appending: !adjusting, intervals: {}, days: '' } : undefined);
      }}>
        <PopoverTrigger asChild><button ref={trigger} type="button" className="task-detail-edit min-h-8 px-2.5 text-[var(--text-sm)]" disabled={submitting}>{adjusting || (edit && !appending) ? '调整剩余间隔' : '追加一轮'}</button></PopoverTrigger>
        {draft && <PopoverContent align="end" className="w-[min(400px,calc(100vw-32px))] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto p-4" aria-label={appending ? '追加复习轮次' : '调整剩余复习间隔'}
          onInteractOutside={e => { if (submitting || draft.days !== '' || Object.keys(draft.intervals).length > 0) e.preventDefault(); }}
          onCloseAutoFocus={e => { if (document.activeElement === document.body) { e.preventDefault(); trigger.current?.focus({ preventScroll: true }); } }}>
          {appending ? <form className="grid gap-3" onSubmit={e => { e.preventDefault(); void submitCommand({ action: 'append', days: Number(draft.days) }); }}>
            <FieldGroup><Field data-disabled={submitting}><FieldLabel htmlFor={appendId}>新增轮次间隔（天）</FieldLabel>
              <Input id={appendId} type="number" min="0" max="2147483647" step="1" required disabled={submitting} value={draft.days} onChange={e => updateDraft({ ...draft, days: e.target.value })} />
            </Field></FieldGroup>
            <p className="muted">第 {draft.base.rounds.length + 1} 轮从上一轮实际完成的业务日期起算。</p>
            <Feedback error={error} />
            <div className="flex items-center justify-end flex-wrap gap-2">
              <Button type="button" variant="outline" disabled={submitting} onClick={() => updateDraft()}>取消</Button>
              <Button type="submit" disabled={blocked || draft.days === ''}>保存轮次</Button>
            </div>
          </form> : <>
            <form className="stack" onSubmit={e => { e.preventDefault(); if (adjusting && changed.length) void submitCommand({ action: 'intervals', intervals: changed.map(r => ({ round: r.round, days: Number(draft.intervals[r.round]) })) }); }}>
              <h3>调整剩余复习间隔</h3>
              <p className="muted">{taskName}{latest?.passBusinessDate && ` · 第 ${latest.round} 轮已于 ${displayMonthDay(latest.passBusinessDate)} 达标，间隔 ${latest.intervalDays} 天不再修改`}</p>
              {remaining.map(r => <label className="grid grid-cols-[max-content_84px_max-content_1fr] items-center gap-2" key={r.round}>
                <span>第 {r.round} 轮</span>
                <Input type="number" min="0" max="2147483647" step="1" required disabled={submitting || !adjusting} aria-label={`第 ${r.round} 轮（天）`}
                  value={draft.intervals[r.round] ?? String(r.intervalDays)} onChange={e => updateDraft({ ...draft, intervals: { ...draft.intervals, [r.round]: e.target.value } })} />
                <span>天</span><small className="muted">{r.dueDate ? `到期 ${displayMonthDay(r.dueDate)}` : '上一轮完成后推导'}</small>
              </label>)}
              <p className="px-2.5 py-2 rounded-[var(--radius-md)] bg-[var(--color-info-soft)]">保存后重新计算剩余轮次的到期日。已完成轮次与默认间隔保持原值。</p>
              <Feedback error={error} />
              <div className="flex items-center justify-end flex-wrap gap-2">
                <button type="button" className="button min-h-8 px-3.5" disabled={submitting} onClick={() => updateDraft()}>取消</button>
                <button type="submit" className="button-primary min-h-8" disabled={blocked || !adjusting || !changed.length}>{submitting ? '保存中…' : '保存间隔'}</button>
              </div>
            </form>
            <div className="flex items-center justify-end flex-wrap gap-2 mt-2">
              {canAppend && <Button type="button" variant="ghost" disabled={blocked} onClick={() => updateDraft({ ...draft, appending: true })}>追加一轮</Button>}
              {canEnd && <Button type="button" variant="outline" disabled={blocked} onClick={() => void submitCommand({ action: 'end' })}>结束复习</Button>}
            </div>
          </>}
        </PopoverContent>}
      </Popover>}
      {actions.includes('PAUSE') && <button type="button" className="button min-h-8 px-3.5" disabled={blocked} onClick={() => void submitCommand({ action: 'pause' })}>暂停复习</button>}
      {actions.includes('RESUME') && <button type="button" className="button-secondary min-h-8" disabled={blocked} onClick={() => void submitCommand({ action: 'resume' })}>恢复复习</button>}
    </div>}
  </section>;
}
