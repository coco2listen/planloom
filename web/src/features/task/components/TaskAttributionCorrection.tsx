import { useServiceUnavailable } from '../../../app/service-health';
import { CircleCheck, Info } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { BusinessDatePicker } from '../../../components/common/BusinessDatePicker';
import { Feedback } from '../../../components/common/Feedback';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { ProblemError } from '../../../lib/http';
import { checkEditorPlanningSpace, useEditorPlanningSpace } from '../../../lib/editorDraft';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { readEntityHistory } from '../../audit/api/history';
import { historyDate } from '../../audit/components/history-display';
import type { HistoryEntry } from '../../audit/types/history';
import { readTaskDetail } from '../api/tasks';
import { useListGoals } from '../../goal/api/goals';
import { investment } from '../../goal/pages/goal-display';
import { useCurrentBusinessDate } from '../../settings/api/app-shell';
import { attributionScope, correctTaskAttribution, readCorrectionSegments, useAttributionCorrectionPreview, type CorrectionSegment } from '../api/attribution-correction';
import type { AttributionCorrectionPreview } from '../types/attribution-correction';
import type { TaskDetail } from '../types/task';
import './task-attribution-correction.css';

const noGoal = '不归属任何目标';

type CorrectionScope = NonNullable<ReturnType<typeof attributionScope.safeParse>['data']>;
type CorrectionHistory = Pick<HistoryEntry, 'operationId' | 'occurredAt' | 'channel' | 'viaPendingChange'> & {
  from: string; to: string; dateFrom: string; dateTo: string;
};
type Observation = {
  approvedCount: number | undefined;
  segments: CorrectionSegment[];
  history: CorrectionHistory[];
  matches: number;
  dateFrom: string;
  dateTo: string;
};

export function TaskAttributionCorrection({ data, onApplied }: {
  data: TaskDetail;
  onApplied: () => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const [applied, setApplied] = useState(false);
  const submitting = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const [unverified, setUnverified] = useState(false);

  return <>
    <Dialog open={open} onOpenChange={next => {
      if (!submitting.current && !unverified) {
        if (next) setApplied(false);
        setOpen(next);
      }
    }}>
      <DialogTrigger asChild><button ref={trigger} type="button" className="task-correction-trigger">
        更正历史归属
      </button></DialogTrigger>
      <DialogContent className="task-create-dialog task-correction-dialog" showCloseButton={!unverified}
        overlayClassName="ui-dialog-scrim"
        onCloseAutoFocus={event => { event.preventDefault(); trigger.current?.focus({ preventScroll: true }); }}>
        <DialogTitle>更正历史归属</DialogTitle>
        <DialogDescription>{data.task.name} · 仅调整所选范围内的历史投入归属</DialogDescription>
        {open && <CorrectionForm data={data} submitting={submitting} setUnverified={setUnverified}
          close={() => { setUnverified(false); setOpen(false); }}
          onApplied={() => { setOpen(false); setApplied(true); void onApplied(); }} />}
      </DialogContent>
    </Dialog>
    {applied && <p className="task-correction-success" role="status"><CircleCheck size={15} aria-hidden="true" />已更正历史归属</p>}
  </>;
}

function CorrectionForm({ data, submitting, setUnverified, close, onApplied }: {
  data: TaskDetail;
  submitting: { current: boolean };
  setUnverified: (value: boolean) => void;
  close: () => void;
  onApplied: () => void;
}) {
  const { task, attributions } = data;
  const today = useCurrentBusinessDate();
  const lastDate = data.recentExecutionDays[0]?.businessDate ?? today ?? '';
  const [draft, setDraft] = useState(() => ({
    dateFrom: data.started.firstExecutedDate ?? lastDate, dateTo: lastDate, fromGoalId: '', toGoalId: '',
  }));
  const [fromValid, setFromValid] = useState(false);
  const [toValid, setToValid] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>();
  const space = useEditorPlanningSpace();
  const original = useRef<{ space: string; scope: CorrectionScope; segmentIds?: string[] }>(undefined);
  const [currentVersion, setCurrentVersion] = useState<number>();
  const [observed, setObserved] = useState<Observation>();
  const recovery = useWriteReadBack(async () => {
    if (!original.current) return;
    const { space, scope, segmentIds } = original.current;
    await checkEditorPlanningSpace(space);
    const [current, segments, history] = await Promise.all([
      readTaskDetail(task.taskId), readCorrectionSegments(task.taskId, scope), readCorrectionHistory(task.taskId, scope),
    ]);
    await checkEditorPlanningSpace(space);
    const approvedIds = new Set(segmentIds);
    const selected = segments.filter(segment => approvedIds.has(segment.segmentId));
    const matches = selected.filter(segment => segment.goals.every(goal => goal.id !== scope.fromGoalId)
      && (scope.toGoalId == null || segment.goals.some(goal => goal.id === scope.toGoalId))).length;
    setCurrentVersion(current.task.version);
    setObserved({ approvedCount: segmentIds?.length, segments: selected, history, matches,
      dateFrom: scope.dateFrom, dateTo: scope.dateTo });
  }, { autoRead: true });
  const disconnected = useServiceUnavailable();
  const goals = useListGoals({ status: 'all', includeArchived: true, sort: 'NAME' });
  const scope = fromValid && toValid ? attributionScope.safeParse({
    ...draft, baseVersion: currentVersion ?? task.version, toGoalId: draft.toGoalId === 'none' ? null : draft.toGoalId,
  }).data : undefined;
  const preview = useAttributionCorrectionPreview(task.taskId, original.current ? undefined : scope);
  const initialDates = useRef({ from: draft.dateFrom, to: draft.dateTo });
  const dirty = Boolean(draft.fromGoalId || draft.toGoalId ||
    draft.dateFrom !== initialDates.current.from || draft.dateTo !== initialDates.current.to);

  function change(name: keyof typeof draft, value: string) {
    setError(undefined);
    setDraft(previous => ({
      ...previous, [name]: value,
      ...(name === 'fromGoalId' && previous.toGoalId === value ? { toGoalId: '' } : {}),
    }));
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disconnected || !space || original.current || !scope || !preview.data || preview.isFetching || preview.isError || submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setError(undefined);
    setObserved(undefined);
    try {
      const input = { ...scope, previewBasis: preview.data.previewBasis };
      await checkEditorPlanningSpace(space);
      await correctTaskAttribution(task.taskId, input);
      onApplied();
    } catch (failure) {
      setError(failure);
      if (isUncertainWrite(failure)) {
        original.current = { space, scope, segmentIds: preview.data.affectedSegmentIds };
        setUnverified(true);
        recovery.requireFor(failure);
      }
      if (failure instanceof ProblemError && failure.problem.code === 'PREVIEW_OUTDATED') {
        await preview.refetch();
      }
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  return <form onSubmit={event => void confirm(event)}>
    <fieldset disabled={saving || !!original.current}>
      <div className="task-correction-date"><span>开始日期</span><BusinessDatePicker label="开始日期" today={today} fullWidth
        value={draft.dateFrom} onChange={value => change('dateFrom', value)} onValidityChange={setFromValid} /></div>
      <div className="task-correction-date"><span>结束日期</span><BusinessDatePicker label="结束日期" today={today} fullWidth
        value={draft.dateTo} onChange={value => change('dateTo', value)} onValidityChange={setToValid} /></div>
      <label>原目标<select value={draft.fromGoalId} required onChange={event => change('fromGoalId', event.target.value)}>
        <option value="" disabled>{goals.isPending ? '正在读取目标…' : '选择原目标'}</option>
        {goals.data?.items.map(goal => <option key={goal.goalId} value={goal.goalId}>{goal.name}</option>)}
      </select></label>
      <label>新目标<select value={draft.toGoalId} required onChange={event => change('toGoalId', event.target.value)}>
        <option value="" disabled>选择新目标</option>
        {attributions.filter(row => row.goal.id !== draft.fromGoalId)
          .map(row => <option key={row.goal.id} value={row.goal.id}>{row.goal.name}</option>)}
        <option value="none">{noGoal}</option>
      </select></label>
    </fieldset>
    <small className="muted">新目标只能是当前有效的目标归属，或「{noGoal}」。</small>
    {goals.error && <Feedback error={goals.error} retry={() => void goals.refetch()} />}
    {preview.isFetching && <p className="muted" role="status">正在计算投入变化…</p>}
    {preview.isError && <Feedback error={preview.error} retry={() => void preview.refetch()} />}
    {draft.dateFrom && draft.dateTo && draft.dateFrom > draft.dateTo && <p role="alert">开始日期须早于或等于结束日期。</p>}
    {preview.data && !preview.isError && <AttributionImpact preview={preview.data} />}
    {!observed && Boolean(error) && <Feedback error={error} retry={recovery.required ? () => void recovery.read() : undefined} />}
    <Feedback error={recovery.error} />
    {observed && <CorrectionReadBack observation={observed} />}
    <footer>
      {dirty && !original.current && <small className="muted">有未保存的修改</small>}
      <button type="button" className="button-secondary" disabled={saving || recovery.reading} onClick={close}>
        {original.current ? '关闭核实' : '取消'}
      </button>
      {observed && original.current && <button type="button" className="button-secondary"
        onClick={() => {
          original.current = undefined;
          setUnverified(false);
          recovery.clear();
          setError(undefined);
        }}>重新预览</button>}
      <button type="submit" className="button-primary" disabled={disconnected || !!original.current || !scope || !preview.data || preview.isFetching || preview.isError || saving}>
        {saving ? '确认中…' : '确认更正'}
      </button>
    </footer>
  </form>;
}

async function readCorrectionHistory(taskId: string, scope: CorrectionScope) {
  const history: CorrectionHistory[] = [];
  let cursor: string | null = null;
  do {
    const page = await readEntityHistory('TASK', taskId, { before: cursor });
    for (const row of page.items) {
      for (const { subject, newValue } of row.changes) {
        if (subject.id !== taskId || newValue?.type !== 'ATTRIBUTION_CORRECTION') continue;
        const correction = newValue.attributionCorrection;
        if (correction.dateTo < scope.dateFrom || correction.dateFrom > scope.dateTo) continue;
        history.push({ ...row, from: goalName(correction.fromGoal), to: goalName(correction.toGoal),
          dateFrom: correction.dateFrom, dateTo: correction.dateTo });
      }
    }
    cursor = page.nextCursor;
  } while (cursor && history.length < 5);
  return history.slice(0, 5);
}

function CorrectionReadBack({ observation }: { observation: Observation }) {
  const { approvedCount, segments, history, matches, dateFrom, dateTo } = observation;
  return <div role="status" className="wrap-anywhere flex flex-col gap-2">
    <p>原请求仍待核实。请核对最新影响后再决定是否提交独立更正。</p>
    <p>已批准的范围：{dateFrom} 至 {dateTo}</p>
    {approvedCount == null ? <p>原预览缺少受影响时段标识，无法逐条核对。</p>
      : approvedCount === 0 ? <p>原预览没有受影响的现有时段。</p>
        : <p>原预览的 {approvedCount} 条时段中，{matches} 条当前归属符合更正目标，{segments.length - matches} 条当前归属不同，
          {approvedCount - segments.length} 条在当前范围内未读到。</p>}
    {segments.length > 0 && <ul>
      {segments.map(segment => <li key={segment.segmentId}>
        {segment.businessDate} · {historyDate(segment.startedAt)} · {segment.goals.map(goalName).join('、') || noGoal}
        {segment.voided ? '（已作废，当前不计入投入）' : segment.endedAt == null ? '（未结束，当前不计入投入）'
          : ' · ' + investment((Date.parse(segment.endedAt) - Date.parse(segment.startedAt)) / 1000)}
      </li>)}
    </ul>}
    {history.length > 0 ? <ul aria-label="最近的相关更正">
      {history.map(row => <li key={row.operationId}>
        {row.dateFrom} 至 {row.dateTo} · {row.from} → {row.to}（{row.viaPendingChange
          ? row.viaPendingChange.proposedChannel + ' 提议，' + row.channel + ' 确认'
          : row.channel}）
      </li>)}
    </ul> : <p>已读历史中未找到覆盖该范围的更正。</p>}
  </div>;
}

export function AttributionImpact({ preview, pending = false }: {
  preview: AttributionCorrectionPreview;
  pending?: boolean;
}) {
  const impacts = <>
    <p>涉及本任务的执行时段 {preview.segmentCount} 条（{preview.dayCount} 天），{preview.totalSeconds === null
      ? '未记录耗时' : '共 ' + investment(preview.totalSeconds)}</p>
    <dl className="task-correction-deltas">
      {preview.deltas.map(delta => <div key={delta.goal.id + delta.month + delta.alreadyCounted}>
        <dt>{goalName(delta.goal)}{pending && ' · ' + delta.month}</dt>
        <dd>{delta.alreadyCounted ? '不变：这些时段已计入' : formatDelta(delta.month, delta.deltaSeconds, pending)}</dd>
      </div>)}
      {preview.globalTotalUnchanged && <div><dt>全局总投入</dt><dd>不变</dd></div>}
    </dl>
  </>;
  if (pending) return <div className="task-correction-review">
    <p className="task-correction-subject">更正本任务的历史投入归属</p>
    <div className="task-correction-preview-panel">
      <p className="task-correction-range"><span>更正范围</span>
        <span>{preview.dateFrom} 至 {preview.dateTo} · {goalName(preview.fromGoal)} → {goalName(preview.toGoal)}</span>
      </p>
      {impacts}
      {preview.futureBackfillApplies && <small className="muted">之后在该范围内补录的执行时段，也按更正后的归属统计。</small>}
    </div>
  </div>;
  return <>
    <div className="task-correction-impact">
      <h3>影响预览</h3>
      {impacts}
    </div>
    <p className="task-correction-notice"><Info size={16} aria-hidden="true" />
      <span>更正保留执行时段、实际耗时与已冻结的计划版本。确认时会重新校验历史记录与归属。
        {preview.futureBackfillApplies && ' 之后在该范围内补录的时段也应用此更正。'}</span>
    </p>
  </>;
}

function formatDelta(month: string, seconds: number, pending: boolean) {
  if (!seconds) return '不变';
  const prefix = pending ? '' : Number(month.slice(5)) + ' 月';
  return prefix + (seconds > 0 ? '增加 ' : '减少 ') + investment(Math.abs(seconds));
}

function goalName(goal: { name: string | null } | null) {
  return goal ? goal.name ?? '已删除的目标' : noGoal;
}
