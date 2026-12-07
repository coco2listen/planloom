import { useServiceUnavailable } from '../../../app/service-health';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Dialog } from '../../../components/common/Dialog';
import { Feedback } from '../../../components/common/Feedback';
import { displayMonthDay } from '../../../lib/business-time';
import { ProblemError } from '../../../lib/http';
import { completePlanItemWithTask, updatePlanItemExecutionStatus } from '../../execution/api/execution';
import { completeTask, previewTaskCompletion, previewTaskCompletionUndo, readTaskDetail, undoTaskCompletion } from '../api/tasks';
import { taskStatuses, type TaskCompletionPreview, type TaskCompletionUndoPreview } from '../types/task';
import { describeTaskPredecessors } from './TaskDependencyLock';

export type TaskCompletionAction = {
  taskId: string; reviewImpactInSteps?: boolean; taskName: string; undo?: boolean;
  plan?: { itemId: string; version: number; businessDate: string; stopRunningSegmentId?: string; stopBusinessDate?: string };
};

const CompletionImpact = ({ preview, combined }: { preview: TaskCompletionPreview; combined: boolean }) => {
  const children = preview.incompleteDescendants;
  return <>
    {children.length > 0 && <section className="grid gap-1.5 min-w-0 [overflow-wrap:anywhere]">
      {combined ? <>
        <div className="flex flex-wrap justify-between items-center gap-1.5"><strong className="font-medium">仍有未完成的子任务</strong><span className="rounded-full px-2 text-xs leading-5 bg-[var(--color-neutral-soft)] text-[var(--color-neutral-foreground)]">待办子任务 {children.length}</span></div>
        <p className="muted text-xs leading-[18px]">确认后不会自动完成、取消或修改这些子任务。</p>
        <div className="grid grid-cols-[minmax(90px,132px)_minmax(0,1fr)] gap-3 py-1">
          <div className="flex items-start gap-1.5 font-medium">待办子任务 <span className="font-normal text-[var(--color-muted-foreground)]">{children.length}</span></div>
          <ul className="grid m-0" aria-label="待办子任务">{children.map(t => <li key={t.id}>{t.name}</li>)}</ul>
        </div>
      </> : <>
        <strong className="font-semibold">未完成的子任务（{children.length}）</strong>
        <p className="muted text-xs leading-[18px]">这些子任务保持原状。</p>
        <ul className="grid m-0" aria-label="未完成的子任务">{children.map(t => <li key={t.id}>{t.name}</li>)}</ul>
      </>}
    </section>}
    <section className="grid gap-0.5 px-3.5 py-2.5 rounded-[var(--radius-md)] bg-[var(--color-muted)] [overflow-wrap:anywhere]">
      <strong className="font-normal text-[var(--color-muted-foreground)] text-xs leading-[18px]">确认后</strong>
      <p className="font-medium text-sm leading-[22px]">完成日期 <time dateTime={preview.completionBusinessDate}>{preview.completionBusinessDate}</time></p>
      <p className="font-medium text-sm leading-[22px]">{preview.firstReviewDueDate
        ? `完成标准、执行详情与「需要复习」锁定；${combined ? '将自动' : ''}开启复习序列，第 1 轮于 ${displayMonthDay(preview.firstReviewDueDate)} 到期`
        : '完成标准与执行详情锁定；任务没有「需要复习」标记，不开启复习序列'}</p>
    </section>
  </>;
};

const UndoImpact = ({ preview: { reviewSequenceToVoid, passedRoundCount, successorsBecomingUnmet } }: { preview: TaskCompletionUndoPreview }) => (
  <section className="grid gap-1.5 min-w-0 [overflow-wrap:anywhere]">
    <strong className="font-semibold">以下内容会受到影响</strong>
    <p className="muted text-xs leading-[18px]">历次复习达标与执行记录保留，并归属原复习序列；已冻结的计划不追溯修改。</p>
    {reviewSequenceToVoid && <section><strong className="font-semibold">复习序列</strong><p>当前序列将作废，不能恢复；再次确认完成时从第 1 轮开始新的复习序列。</p>{passedRoundCount > 0 && <p>保留 {passedRoundCount} 轮达标记录。</p>}</section>}
    {successorsBecomingUnmet.length > 0 && <section><strong className="font-semibold">后续任务</strong><ul className="grid m-0 pl-4 list-disc">{successorsBecomingUnmet.map(t => <li key={t.id}>{t.name}：依赖重新变为不满足</li>)}</ul></section>}
    <p className="muted text-xs leading-[18px]">撤销后可以再次确认完成</p>
  </section>
);

export function TaskCompletionDialog({ action, open = true, close, onClosed, refresh, restoreFocus, dependencies }: {
  action: TaskCompletionAction; open?: boolean; close: () => void; onClosed?: () => void;
  restoreFocus?: () => boolean; refresh: (throwOnError?: boolean) => Promise<unknown>;
  dependencies?: { predecessors: Parameters<typeof describeTaskPredecessors>[0]; successorCount: number };
}) {
  const { taskId, taskName, undo, plan, reviewImpactInSteps = false } = action;
  const [showImpact, setShowImpact] = useState(false), [busy, setBusy] = useState(false), [alsoTask, setAlsoTask] = useState(false), [error, setError] = useState<unknown>();
  const isFirstStep = reviewImpactInSteps && !showImpact, disconnected = useServiceUnavailable(), dialogId = useId();
  const impactHeading = useRef<HTMLHeadingElement>(null), nextBtn = useRef<HTMLButtonElement>(null), focusNext = useRef(false);
  const cancel = useRef<HTMLButtonElement>(null), intro = useRef<HTMLParagraphElement>(null), pending = useRef(false);

  const preview = useQuery({
    queryKey: ['task-completion-preview', dialogId, taskId, undo],
    queryFn: async ({ signal }) => undo ? { undo: await previewTaskCompletionUndo(taskId, signal) }
      : { completion: await previewTaskCompletion(taskId, signal), status: plan ? (await readTaskDetail(taskId, signal)).task.status : undefined },
    retry: false, refetchOnWindowFocus: false,
  });

  useLayoutEffect(() => {
    if (showImpact) impactHeading.current?.focus({ preventScroll: true });
    else if (focusNext.current) { focusNext.current = false; nextBtn.current?.focus({ preventScroll: true }); }
  }, [showImpact]);

  const title = undo ? `撤销「${taskName}」的完成确认？` : plan ? `把「${taskName}」标为已完成` : `确认完成「${taskName}」？`;
  const ready = (plan && !alsoTask) || (preview.data && !preview.isFetching && !preview.error);
  const conflict = error instanceof ProblemError && error.problem.status === 409;

  async function run(actionFn: () => Promise<unknown>) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError(undefined);
    try { await actionFn(); await refresh(); close(); } catch (cause) { setError(cause); } finally { pending.current = false; setBusy(false); }
  }

  const radioCls = 'appearance-none grid place-items-center flex-none w-4 h-4 mt-1 border-[1.5px] border-[var(--color-border-strong)] rounded-full bg-[var(--color-card)] checked:border-[var(--color-primary)] checked:before:content-[""] checked:before:w-2 checked:before:h-2 checked:before:rounded-full checked:before:bg-[var(--color-primary)]';
  const radioRowCls = 'flex items-start gap-3.5 px-3.5 py-2.5 border border-[var(--color-border)] rounded-[var(--radius-md)] min-h-[60px] data-[selected=true]:border-[var(--color-primary)] data-[selected=true]:bg-[var(--color-accent)]';

  return <Dialog open={open} title={title} close={close} onClosed={onClosed} busy={busy}
    className={`w-[min(520px,calc(100vw-32px))] text-[var(--text-sm)] leading-[var(--leading-sm)] antialiased [&>.stack]:gap-4 [&_[data-slot=dialog-title]]:mr-[30px] [&_[data-slot=dialog-title]]:text-base [&_[data-slot=dialog-title]]:leading-6 [&_[data-slot=dialog-title]]:[overflow-wrap:anywhere] ${reviewImpactInSteps ? 'w-[min(34rem,calc(100vw-2rem))] overflow-auto p-5' : 'p-[23px]'}`}
    dismissOutside={reviewImpactInSteps} restoreFocus={restoreFocus} initialFocus={() => undo ? cancel.current : intro.current}>
    <button type="button" className="absolute top-[23px] right-[23px] grid place-items-center w-7 h-7 text-[var(--color-foreground-soft)]" aria-label="关闭确认" onClick={close} disabled={busy}><X aria-hidden size={16} /></button>
    {reviewImpactInSteps && <ol className="flex flex-wrap gap-[22px] m-0 p-0 list-none text-xs text-[var(--color-muted-foreground)]" aria-label="确认进度">
      <li aria-current={isFirstStep ? 'step' : undefined} className="aria-[current=step]:text-[var(--color-foreground)] aria-[current=step]:font-semibold">{undo ? '核对任务状态' : '核对完成标准'}</li>
      <li aria-current={showImpact ? 'step' : undefined} className="relative before:content-[''] before:absolute before:-left-3.5 before:top-1/2 before:w-1.5 before:border-t before:border-current aria-[current=step]:text-[var(--color-foreground)] aria-[current=step]:font-semibold">查看影响</li>
    </ol>}
    {(!showImpact || undo) && (undo || plan ? <p className={`muted leading-5 text-[var(--color-foreground-soft)] focus:outline-none ${reviewImpactInSteps ? '' : '-mt-3.5'}`} ref={intro} tabIndex={-1}>
      {undo ? '任务回到待办，完成标准与执行详情可以修改。' : '计划项完成不等于任务完成。是否同时确认任务完成？'}
    </p> : <p ref={intro} className="sr-only" tabIndex={-1}>核对完成标准</p>)}
    {plan?.stopRunningSegmentId && <p className="text-[var(--color-warning)] bg-[var(--color-warning-soft)] px-3 py-2 rounded-[var(--radius-sm)]">确认后将同时停止本计划项正在运行的计时。</p>}
    {!showImpact && preview.data?.completion && <section className="grid gap-0.5 px-3.5 py-2.5 rounded-[var(--radius-md)] bg-[var(--color-muted)] [overflow-wrap:anywhere]">
      <strong className="font-normal text-[var(--color-muted-foreground)] text-xs leading-[18px]">{plan ? '任务完成标准' : '完成标准'}</strong>
      <p className="font-medium text-sm leading-[22px]">{preview.data.completion.completionCriteria ?? '未填写'}</p>
    </section>}
    {plan && <fieldset className="grid gap-2 min-w-0" disabled={busy} aria-label="完成范围">
      <label data-selected={!alsoTask} className={radioRowCls}>
        <input type="radio" className={radioCls} name={dialogId} checked={!alsoTask} onChange={() => setAlsoTask(false)} />
        <span className="grid min-w-0"><strong className="font-normal text-sm leading-[22px]">只完成本次计划项</strong>
          <small className="text-[var(--color-muted-foreground)] text-xs leading-[18px]">{preview.data?.status ? `任务保持${taskStatuses[preview.data.status]}，之后可以继续安排` : '任务状态保持不变'}</small></span>
      </label>
      <label data-selected={alsoTask} className={radioRowCls}>
        <input type="radio" className={radioCls} name={dialogId} checked={alsoTask} disabled={!preview.data?.completion || preview.isFetching} onChange={() => setAlsoTask(true)} />
        <span className="grid min-w-0"><strong className="font-normal text-sm leading-[22px]">同时确认任务完成</strong>
          <small className="text-[var(--color-muted-foreground)] text-xs leading-[18px]">任务「{taskName}」标为已完成</small></span>
      </label>
    </fieldset>}
    {preview.isFetching && <p role="status">正在读取任务影响…</p>}
    {preview.error && <Feedback error={preview.error} retry={() => void run(async () => {})} />}
    {reviewImpactInSteps && showImpact && <h3 ref={impactHeading} className="text-sm font-semibold" tabIndex={-1}>本次操作的影响</h3>}
    {!isFirstStep && preview.data?.completion && <>
      {plan && <strong className="font-medium text-[var(--color-muted-foreground)] text-xs leading-[18px]">同时确认任务完成时</strong>}
      {dependencies && (dependencies.predecessors.length > 0 || dependencies.successorCount > 0) && (
        <section className="grid gap-1.5 min-w-0 [overflow-wrap:anywhere]">
          <strong className="font-semibold">任务依赖</strong>
          {dependencies.predecessors.length > 0 && <p className="text-xs leading-[18px]">前置任务的状态会保留：{describeTaskPredecessors(dependencies.predecessors)}。你可以手动确认本任务完成。</p>}
          {dependencies.successorCount > 0 && <p className="text-xs leading-[18px]">{dependencies.successorCount} 项后续任务对本任务的依赖将满足，排程和执行仍按各自条件判断。</p>}
        </section>
      )}
      <CompletionImpact preview={preview.data.completion} combined={!!plan} />
    </>}
    {!isFirstStep && preview.data?.undo && <UndoImpact preview={preview.data.undo} />}
    <Feedback error={error} retry={conflict ? () => void run(async () => {}) : undefined} />
    <footer className={`flex gap-2 justify-end items-center ${reviewImpactInSteps ? 'flex-wrap' : ''}`}>
      {!isFirstStep && preview.data?.completion && <p className={`muted text-[var(--color-muted-foreground)] text-xs leading-[18px] mr-auto ${reviewImpactInSteps ? 'basis-full' : ''}`}>{plan ? '任务完成确认可在任务详情中撤销' : '确认后可以撤销'}</p>}
      <button type="button" ref={cancel} className={`button-secondary font-normal px-3.5 py-1 text-sm leading-[22px] ${reviewImpactInSteps ? 'min-h-9' : 'min-h-8'}`} onClick={close} disabled={busy}>{undo && !reviewImpactInSteps ? '返回' : '取消'}</button>
      {reviewImpactInSteps && isFirstStep && <button type="button" className="button-secondary font-normal min-h-9 px-3.5 py-1 text-sm leading-[22px]" ref={nextBtn} onClick={() => setShowImpact(true)} disabled={!ready || disconnected}>查看影响</button>}
      {reviewImpactInSteps && showImpact && <button type="button" className="button-secondary font-normal min-h-9 px-3.5 py-1 text-sm leading-[22px]" onClick={() => { focusNext.current = true; setShowImpact(false); }} disabled={busy}>上一步</button>}
      <button type="button"
        className={`${undo ? 'button-danger' : 'button-primary'} px-3.5 py-1 text-sm leading-[22px] ${reviewImpactInSteps ? 'min-h-9 border-[var(--color-brand)] bg-[var(--color-brand)] text-[var(--color-accent-foreground)]' : 'min-h-8'}`}
        onClick={() => {
          if (disconnected || !ready || conflict) return;
          if (plan && !alsoTask) void run(() => updatePlanItemExecutionStatus(plan.itemId, { baseVersion: plan.version, status: 'COMPLETED', stopRunningSegmentId: plan.stopRunningSegmentId }));
          else if (plan && preview.data?.completion) void run(() => completePlanItemWithTask(plan.itemId, { baseVersion: plan.version, taskBaseVersion: 0, stopRunningSegmentId: plan.stopRunningSegmentId }));
          else if (preview.data?.undo) void run(() => undoTaskCompletion(taskId));
          else if (preview.data?.completion) void run(() => completeTask(taskId));
        }}
        disabled={disconnected || busy || !ready || conflict}>{busy ? '提交中…' : undo ? '撤销完成' : plan ? '确认' : '确认完成'}</button>
    </footer>
  </Dialog>;
}
