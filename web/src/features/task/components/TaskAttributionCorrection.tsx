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
import { readTaskDetail } from '../api/tasks';
import { useListGoals } from '../../goal/api/goals';
import { investment } from '../../goal/pages/goal-display';
import { useCurrentBusinessDate } from '../../settings/api/app-shell';
import { attributionScope, correctTaskAttribution, useAttributionCorrectionPreview } from '../api/attribution-correction';
import type { AttributionCorrectionPreview } from '../types/attribution-correction';
import type { TaskDetail } from '../types/task';
import './task-attribution-correction.css';

const noGoal = '不归属任何目标';


export function TaskAttributionCorrection({ data, onApplied }: {
  data: TaskDetail;
  onApplied: () => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const [applied, setApplied] = useState(false);
  const submitting = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);

  return <>
    <Dialog open={open} onOpenChange={next => {
      if (!submitting.current) {
        if (next) setApplied(false);
        setOpen(next);
      }
    }}>
      <DialogTrigger asChild><button ref={trigger} type="button" className="task-correction-trigger">
        更正历史归属
      </button></DialogTrigger>
      <DialogContent className="task-create-dialog task-correction-dialog"
        overlayClassName="ui-dialog-scrim"
        onCloseAutoFocus={event => { event.preventDefault(); trigger.current?.focus({ preventScroll: true }); }}>
        <DialogTitle>更正历史归属</DialogTitle>
        <DialogDescription>{data.task.name} · 仅调整所选范围内的历史投入归属</DialogDescription>
        {open && <CorrectionForm data={data} submitting={submitting} close={() => setOpen(false)}
          onApplied={() => { setOpen(false); setApplied(true); void onApplied(); }} />}
      </DialogContent>
    </Dialog>
    {applied && <p className="task-correction-success" role="status"><CircleCheck size={15} aria-hidden="true" />已更正历史归属</p>}
  </>;
}

function CorrectionForm({ data, submitting, close, onApplied }: {
  data: TaskDetail;
  submitting: { current: boolean };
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
  const original = useRef<{ space: string; scope: NonNullable<typeof scope> }>(undefined);
  const [currentVersion, setCurrentVersion] = useState<number>();
  const [observed, setObserved] = useState<string>();
  const recovery = useWriteReadBack(async () => {
    if (!original.current) return;
    const { space, scope } = original.current;
    await checkEditorPlanningSpace(space);
    const current = await readTaskDetail(task.taskId);
    let cursor: string | null = null;
    let match;
    do {
      const page = await readEntityHistory('TASK', task.taskId, { before: cursor });
      match = page.items.find(row => row.changes.some(({ subject, newValue }) => {
        if (subject.id !== task.taskId || newValue?.type !== 'ATTRIBUTION_CORRECTION') return false;
        const correction = newValue.attributionCorrection;
        return correction.dateFrom === scope.dateFrom && correction.dateTo === scope.dateTo
          && correction.fromGoal.id === scope.fromGoalId && (correction.toGoal?.id ?? null) === scope.toGoalId;
      }));
      cursor = page.nextCursor;
    } while (cursor && !match);
    await checkEditorPlanningSpace(space);
    setCurrentVersion(current.task.version);
    setObserved((match ? '历史中存在同任务、相同日期范围和目标的更正（' + match.channel + '）。' : '已读历史中未找到同范围更正。')
      + '原请求仍待核实。');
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
    try {
      const input = { ...scope, previewBasis: preview.data.previewBasis };
      await correctTaskAttribution(task.taskId, input);
      onApplied();
    } catch (failure) {
      setError(failure);
      if (isUncertainWrite(failure)) {
        original.current = { space, scope };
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
    {Boolean(error) && <Feedback error={error} retry={recovery.required ? () => void recovery.read() : undefined} />}
    <Feedback error={recovery.error} />
    {observed && <p role="status">{observed} 请核对最新影响后再决定是否提交独立更正。</p>}
    <footer>
      {dirty && <small className="muted">有未保存的修改</small>}
      <button type="button" className="button-secondary" disabled={saving} onClick={close}>取消</button>
      {observed && original.current && <button type="button" className="button-secondary"
        onClick={() => { original.current = undefined; recovery.clear(); setError(undefined); }}>重新预览</button>}
      <button type="submit" className="button-primary" disabled={disconnected || !!original.current || !scope || !preview.data || preview.isFetching || preview.isError || saving}>
        {saving ? '确认中…' : '确认更正'}
      </button>
    </footer>
  </form>;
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

function goalName(goal: AttributionCorrectionPreview['toGoal']) {
  return goal ? goal.name ?? '已删除的目标' : noGoal;
}
