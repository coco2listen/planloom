import { useWriteReadBack } from '../../../lib/useWriteReadBack';
import { useOnServiceRecovery, useServiceUnavailable } from '../../../app/service-health';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Dialog } from '../../../components/common/Dialog';
import { Feedback } from '../../../components/common/Feedback';
import { ProblemError, TransportError } from '../../../lib/http';
import { checkEditorPlanningSpace, useEditorPlanningSpace } from '../../../lib/editorDraft';
import { readEntityHistory } from '../../audit/api/history';
import { completePlanItemWithTask, observePlanCompletion, updatePlanItemExecutionStatus } from '../../execution/api/execution';
import {
  completeTask, previewTaskCompletion, previewTaskCompletionUndo, readTaskDetail, undoTaskCompletion,
} from '../api/tasks';
import { taskStatuses, type TaskCompletionPreview, type TaskCompletionUndoPreview } from '../types/task';
import { describeTaskPredecessors } from './TaskDependencyLock';
import './task-completion.css';
import './task-completion-overrides.css';

export type TaskCompletionAction = {
  taskId: string;
  reviewImpactInSteps?: boolean;
  taskName: string;
  taskVersion?: number;
  undo?: boolean;
  plan?: { itemId: string; version: number; businessDate: string; stopRunningSegmentId?: string; stopBusinessDate?: string };
};

function dateLabel(date: string) {
  const [, month, day] = date.split('-');
  return `${Number(month)}月${Number(day)}日`;
}

function CompletionImpact({ preview, combined }: { preview: TaskCompletionPreview; combined: boolean }) {
  const children = preview.incompleteDescendants;
  return <>
    {children.length > 0 && <section className="task-completion-impact">
      {combined ? <>
        <div className="task-completion-impact-heading"><strong>仍有未完成的子任务</strong>
          <span>待办子任务 {children.length}</span></div>
        <p className="muted">确认后不会自动完成、取消或修改这些子任务。</p>
        <div className="task-completion-child-group">
          <div className="task-completion-child-label">待办子任务 <span>{children.length}</span></div>
          <ul aria-label="待办子任务">{children.map(task => <li key={task.id}>{task.name}</li>)}</ul>
        </div>
      </> : <>
        <strong>未完成的子任务（{children.length}）</strong>
        <p className="muted">这些子任务保持原状。</p>
        <ul aria-label="未完成的子任务">{children.map(task => <li key={task.id}>{task.name}</li>)}</ul>
      </>}
    </section>}
    <section className="task-completion-summary">
      <strong>确认后</strong>
      <p>{preview.firstReviewDueDate
        ? `完成标准、执行详情与「需要复习」锁定；${combined ? '将自动' : ''}开启复习序列，第 1 轮于 ${dateLabel(preview.firstReviewDueDate)} 到期`
        : '完成标准与执行详情锁定；任务没有「需要复习」标记，不开启复习序列'}</p>
    </section>
  </>;
}

function UndoImpact({ preview }: { preview: TaskCompletionUndoPreview }) {
  const { reviewSequenceToVoid, passedRoundCount, successorsBecomingUnmet, evidenceBecomingInvalid } = preview;
  return <section className="task-completion-impact">
    <strong>以下内容会受到影响</strong>
    <p className="muted">历次复习达标与执行记录保留，并归属原复习序列；已冻结的计划不追溯修改。</p>
    {reviewSequenceToVoid && <section>
      <strong>复习序列</strong>
      <p>当前序列将作废，不能恢复；再次确认完成时从第 1 轮开始新的复习序列。</p>
      {passedRoundCount > 0 && <p>保留 {passedRoundCount} 轮达标记录。</p>}
    </section>}
    {successorsBecomingUnmet.length > 0 && <section>
      <strong>后续任务</strong>
      <ul>{successorsBecomingUnmet.map(task => <li key={task.id}>{task.name}：依赖重新变为不满足</li>)}</ul>
    </section>}
    {evidenceBecomingInvalid.length > 0 && <section>
      <strong>成果证明</strong>
      <ul>{evidenceBecomingInvalid.map(condition => <li key={condition.id}>{condition.name}：证明将失效</li>)}</ul>
    </section>}
    <p className="muted">撤销后可以再次确认完成</p>
  </section>;
}

export function TaskCompletionDialog({ action, open = true, close, onClosed, refresh, restoreFocus, verify, dependencies }: {
  action: TaskCompletionAction;
  open?: boolean;
  close: () => void;
  onClosed?: () => void;
  restoreFocus?: () => boolean;
  refresh: (throwOnError?: boolean) => Promise<unknown>;
  verify?: () => Promise<unknown>;
  dependencies?: { predecessors: Parameters<typeof describeTaskPredecessors>[0]; successorCount: number };
}) {
  const { taskId, taskName, taskVersion, undo, plan, reviewImpactInSteps = false } = action;
  const [showImpact, setShowImpact] = useState(false);
  const isFirstStep = reviewImpactInSteps && !showImpact;
  const impactHeading = useRef<HTMLHeadingElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const focusNext = useRef(false);
  const disconnected = useServiceUnavailable();
  const dialogId = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  const intro = useRef<HTMLParagraphElement>(null);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [alsoTask, setAlsoTask] = useState(false);
  const [error, setError] = useState<unknown>();
  const [readBackPending, setReadBackPending] = useState(false);
  const space = useEditorPlanningSpace();
  const originalSpace = useRef<string>(undefined);
  const planPreview = useRef<TaskCompletionPreview>(undefined);
  const [observed, setObserved] = useState<string>();
  const [planObserved, setPlanObserved] = useState<Awaited<ReturnType<typeof observePlanCompletion>>>();
  const recovery = useWriteReadBack(async () => {
    const submittedSpace = originalSpace.current;
    if (!submittedSpace) throw new Error('无法核实原规划空间。');
    await checkEditorPlanningSpace(submittedSpace);
    await refresh(true);
    await checkEditorPlanningSpace(submittedSpace);
    if (plan) {
      const result = await observePlanCompletion(plan, alsoTask ? taskId : undefined, planPreview.current);
      await checkEditorPlanningSpace(submittedSpace);
      setPlanObserved(result);
    } else {
      const [detail] = await Promise.all([readTaskDetail(taskId), readEntityHistory('TASK', taskId)]);
      await checkEditorPlanningSpace(submittedSpace);
      setObserved('任务当前为' + taskStatuses[detail.task.status] + '，版本 ' + detail.task.version
        + '。现有复习序列 ' + (detail.review?.sequences.length ?? 0) + ' 条。原请求结果仍待核实。');
    }
  }, { autoRead: !plan });
  const preview = useQuery({
    queryKey: ['task-completion-preview', dialogId, taskId, taskVersion, undo],
    queryFn: async ({ signal }) => {
      const { version, status } = taskVersion == null
        ? (await readTaskDetail(taskId, signal)).task : { version: taskVersion, status: undefined };
      return undo
        ? { version, undo: await previewTaskCompletionUndo(taskId, version, signal) }
        : { version, status, completion: await previewTaskCompletion(taskId, version, signal) };
    },
    retry: false,
    refetchOnWindowFocus: false,
  });
  useLayoutEffect(() => {
    if (showImpact) impactHeading.current?.focus({ preventScroll: true });
    else if (focusNext.current) {
      focusNext.current = false;
      nextButton.current?.focus({ preventScroll: true });
    }
  }, [showImpact]);

  const title = undo ? `撤销「${taskName}」的完成确认？`
    : plan ? `把「${taskName}」标为已完成` : `确认完成「${taskName}」？`;
  const ready = (plan && !alsoTask) || (preview.data && !preview.isFetching && !preview.error);
  const conflict = error instanceof ProblemError && error.problem.status === 409;
  const uncertain = error instanceof TransportError && error.uncertain;

  function prepareWrite() {
    if (plan && !alsoTask) {
      const body = { baseVersion: plan.version, status: 'COMPLETED' as const,
        stopRunningSegmentId: plan.stopRunningSegmentId };
      return () => updatePlanItemExecutionStatus(plan.itemId, body);
    }
    if (!preview.data) return;
    const { version, completion, undo: reversal } = preview.data;
    if (plan && completion) {
      planPreview.current = completion;
      const body = { baseVersion: plan.version, taskBaseVersion: version, taskPreviewBasis: completion.previewBasis,
        stopRunningSegmentId: plan.stopRunningSegmentId };
      return () => completePlanItemWithTask(plan.itemId, body);
    }
    if (reversal) {
      const body = { baseVersion: version, previewBasis: reversal.previewBasis };
      return () => undoTaskCompletion(taskId, body);
    }
    if (completion) {
      const body = { baseVersion: version, previewBasis: completion.previewBasis };
      return () => completeTask(taskId, body);
    }
  }

  async function submit() {
    if (disconnected || !space || uncertain || readBackPending || recovery.required || pending.current || !ready || conflict) return;
    const send = prepareWrite();
    if (!send) return;
    pending.current = true;
    setBusy(true);
    setError(undefined);
    try {
      originalSpace.current = space;
      await send();
    } catch (cause) {
      recovery.requireFor(cause);
      setError(cause);
      if (plan && cause instanceof TransportError && cause.uncertain) await recovery.read();
      pending.current = false;
      setBusy(false);
      return;
    }
    if (verify) setReadBackPending(true);
    await finishReadBack();
  }

  async function finishReadBack() {
    try {
      await Promise.all([refresh(), verify?.()]);
      close();
    } catch (cause) {
      setReadBackPending(true);
      setError(new Error('已收到提交回执，暂时无法读回。请重新读取最新状态。', { cause }));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function retryReadBack() {
    if (pending.current) return;
    pending.current = true;
    setError(undefined);
    setBusy(true);
    void finishReadBack();
  }
  useOnServiceRecovery(() => { if (open && readBackPending) retryReadBack(); });

  async function readLatest() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await refresh();
      close();
    } catch (cause) {
      setError(cause);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <Dialog open={open} title={title} close={close} onClosed={onClosed} busy={busy} className={reviewImpactInSteps ? "task-completion-dialog task-completion-steps" : "task-completion-dialog"}
    dismissOutside={reviewImpactInSteps} restoreFocus={restoreFocus} initialFocus={() => undo ? cancel.current : intro.current}>
    <button type="button" className="task-completion-close" aria-label="关闭确认" onClick={close} disabled={busy}>
      <X aria-hidden size={16} />
    </button>
    {reviewImpactInSteps && <ol className="task-completion-progress" aria-label="确认进度">
      <li aria-current={isFirstStep ? 'step' : undefined}>{undo ? '核对任务状态' : '核对完成标准'}</li>
      <li aria-current={showImpact ? 'step' : undefined}>查看影响</li>
    </ol>}
    {(!showImpact || undo) && (undo || plan ? <p className="task-completion-caption muted" ref={intro} tabIndex={-1}>
      {undo ? '任务回到待办，完成标准与执行详情可以修改。' : '计划项完成不等于任务完成。是否同时确认任务完成？'}
    </p> : <p ref={intro} className="sr-only" tabIndex={-1}>核对完成标准</p>)}
    {plan?.stopRunningSegmentId && <p className="task-completion-timer">确认后将同时停止本计划项正在运行的计时。</p>}
    {!showImpact && preview.data?.completion && <section className="task-completion-summary">
      <strong>{plan ? '任务完成标准' : '完成标准'}</strong>
      <p>{preview.data.completion.completionCriteria ?? '未填写'}</p>
    </section>}
    {plan && <fieldset className="task-completion-choices" disabled={busy || uncertain} aria-label="完成范围">
      <label data-selected={!alsoTask}><input type="radio" name={dialogId} checked={!alsoTask}
        onChange={() => setAlsoTask(false)} />
        <span><strong>只完成本次计划项</strong><small>{preview.data?.status
          ? `任务保持${taskStatuses[preview.data.status]}，之后可以继续安排`
          : '任务状态保持不变'}</small></span>
      </label>
      <label data-selected={alsoTask}><input type="radio" name={dialogId} checked={alsoTask}
        disabled={!preview.data?.completion || preview.isFetching} onChange={() => setAlsoTask(true)} />
        <span><strong>同时确认任务完成</strong><small>任务「{taskName}」标为已完成</small></span>
      </label>
    </fieldset>}
    {preview.isFetching && <p role="status">正在读取任务影响…</p>}
    {preview.error && !uncertain && <Feedback error={preview.error} retry={() => void readLatest()} />}
    {reviewImpactInSteps && showImpact && <h3 ref={impactHeading} tabIndex={-1}>本次操作的影响</h3>}
    {!isFirstStep && preview.data?.completion && <>
      {plan && <strong className="task-completion-preview-label">同时确认任务完成时</strong>}
      {dependencies && (dependencies.predecessors.length > 0 || dependencies.successorCount > 0) &&
        <section className="task-completion-impact">
          <strong>任务依赖</strong>
          {dependencies.predecessors.length > 0 && <p>前置任务的状态会保留：{describeTaskPredecessors(dependencies.predecessors)}。你可以手动确认本任务完成。</p>}
          {dependencies.successorCount > 0 && <p>{dependencies.successorCount} 项后续任务对本任务的依赖将满足，排程和执行仍按各自条件判断。</p>}
        </section>}
      <CompletionImpact preview={preview.data.completion} combined={!!plan} />
    </>}
    {!isFirstStep && preview.data?.undo && <UndoImpact preview={preview.data.undo} />}
    {readBackPending && busy && <p role="status">正在读取最新状态…</p>}
    {error != null && <Feedback error={error}
      retry={readBackPending ? retryReadBack : recovery.required ? () => void recovery.read() : conflict ? () => void readLatest() : undefined} />}
    <Feedback error={recovery.error} />
    {observed && <p role="status">{observed}</p>}
    {planObserved && <p role="status">{planObserved.observation}
      {!planObserved.reached && ' 如仍要修改，请核对当前记录后重新打开确认。'}</p>}
    <footer>
      {!isFirstStep && preview.data?.completion && <p className="muted task-completion-footer-note">
        {plan ? '任务完成确认可在任务详情中撤销' : '确认后可以撤销'}
      </p>}
      <button type="button" ref={cancel} className="button-secondary" onClick={close} disabled={busy}>{undo && !reviewImpactInSteps ? '返回' : '取消'}</button>
      {reviewImpactInSteps && isFirstStep && <button type="button" className="button-secondary" ref={nextButton}
        onClick={() => setShowImpact(true)} disabled={!ready || disconnected}>查看影响</button>}
      {reviewImpactInSteps && showImpact && <button type="button" className="button-secondary"
        onClick={() => { focusNext.current = true; setShowImpact(false); }} disabled={busy || readBackPending || uncertain || recovery.required}>上一步</button>}
      {!(plan && uncertain) && <button type="button" className={undo ? 'button-danger' : 'button-primary'} onClick={() => void submit()}
        disabled={disconnected || !space || readBackPending || recovery.required || busy || uncertain || !ready || conflict}>{busy ? '提交中…' : undo ? '撤销完成' : plan ? '确认' : '确认完成'}</button>}
    </footer>
  </Dialog>;
}
