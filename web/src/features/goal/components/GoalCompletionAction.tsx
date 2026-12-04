import { useRef } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { Skeleton } from '../../../components/ui/skeleton';
import { useGoalLifecycle } from '../api/lifecycle';
import type { GoalHeader } from '../types/goal';
import type { GoalCompletionPreview, LifecycleTarget } from '../types/lifecycle';
import { type GoalMenuDialog, type GoalMenuEntry } from './GoalActionsMenu';
import { useGoalTransition } from './useGoalTransition';
import { GoalImpactReferences, GoalImpactRow } from './GoalImpactRow';

type CompletionActionProps = { goal: GoalHeader; onApplied: (message: string) => void };

export function goalCompletionMenuEntry({ goal, onApplied }: CompletionActionProps): GoalMenuEntry {
  return { id: 'COMPLETE', label: '确认目标完成', render: menu =>
    <CompletionDialog goal={goal} menu={menu} onApplied={onApplied} /> };
}

export function GoalCompletionAction({ goal, onApplied, disabled }: CompletionActionProps & { disabled?: boolean }) {
  if (!goal.allowedActions.includes('UNDO_COMPLETION')) return null;
  return <CompletionDialog goal={goal} onApplied={onApplied} disabled={disabled} />;
}

function CompletionDialog({ goal, menu, onApplied, disabled }: CompletionActionProps & { menu?: GoalMenuDialog; disabled?: boolean }) {
  const undo = !menu;
  const api = useGoalLifecycle(goal.goalId);
  const cancel = useRef<HTMLButtonElement>(null);
  const action = undo ? 'UNDO_COMPLETION' : 'COMPLETE';
  const { open, toggle, displayTarget: target, preview, loading, saving, stale, error, recovery, uncertain, observed,
    busy, disconnected, prepare, confirm } = useGoalTransition({
      target: goal, menu, completion: true, readLatest: () => api.reviewCurrent(reference(goal)),
      previewAction: undo ? undefined : async latest => {
        const target = latest ? (await api.currentDetail()).goal : goal;
        return { target, data: await api.previewCompletion(reference(target), target.version) };
      },
      apply: ({ target, version, basis }) => api.apply(reference(target), action, version, basis),
      applied: ({ target }) => onApplied(undo ? `已撤销「${target.name}」的完成确认` : `已确认「${target.name}」完成`),
    });

  const needsPreview = !undo && !preview && (stale || error !== undefined);
  const hasImpact = preview && (preview.todoTasks.length > 0 || preview.openMilestones.length > 0 || preview.activePhases.length > 0);

  return <Dialog open={open} onOpenChange={toggle}>
    {undo && <DialogTrigger asChild><Button type="button" variant="outline" size="sm" disabled={disabled}>撤销完成</Button></DialogTrigger>}
    <DialogContent className="ui-theme ui-dialog goal-impact-dialog" overlayClassName="ui-dialog-scrim" showCloseButton={false}
      data-compact={!hasImpact || undefined}
      onOpenAutoFocus={event => { event.preventDefault(); cancel.current?.focus(); }}
      onCloseAutoFocus={event => {
        if (!menu) return;
        event.preventDefault();
        menu.trigger.current?.focus({ preventScroll: true });
      }}>
      <DialogTitle className="[overflow-wrap:anywhere]">
        {undo ? `撤销「${target.name}」的完成确认？` : `确认完成「${target.name}」？`}
      </DialogTitle>
      <div className="-m-1 flex min-h-0 min-w-0 flex-col gap-3 overflow-auto p-1">
        <DialogDescription className="flex flex-col gap-0.5 text-foreground [overflow-wrap:anywhere]">
          <strong className="font-semibold">{undo ? '目标恢复进行中' : '完成标准'}</strong>
          <span>{undo ? '原完成记录保留在变更历史' : target.completionCriteria || '未填写完成标准'}</span>
        </DialogDescription>
        {loading && <div role="status" className="flex flex-col gap-2">
          <span className="sr-only">正在预览…</span>
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>}
        {stale && <p role="alert" className="text-sm text-[var(--color-ui-warning-strong)]">预览已过期，请重新预览。</p>}
        {error !== undefined && <Feedback error={error} retry={recovery.required ? () => void recovery.read() : undefined} />}
        <Feedback error={recovery.error} />
        {observed && <p role="status">{observed}</p>}
        {preview && hasImpact && <CompletionImpact preview={preview} />}
      </div>
      <footer className="flex shrink-0 flex-wrap justify-end gap-2">
        <DialogClose asChild><Button ref={cancel} type="button" variant="outline" size="sm" disabled={saving}>取消</Button></DialogClose>
        {needsPreview
          ? <Button type="button" size="sm" disabled={busy || disconnected} onClick={() => void prepare(true)}>重新预览</Button>
          : <Button type="button" size="sm" disabled={disconnected || recovery.required || uncertain || busy || (!undo && !preview)} onClick={() => void confirm()}>
            {saving ? '正在提交…' : undo ? '撤销完成' : '确认完成'}
          </Button>}
      </footer>
    </DialogContent>
  </Dialog>;
}

function reference(header: GoalHeader): LifecycleTarget {
  return { kind: 'goal', id: header.goalId, name: header.name, version: header.version };
}

function CompletionImpact({ preview }: { preview: GoalCompletionPreview }) {
  const groups = [
    { label: '保留待办状态的任务', items: preview.todoTasks },
    { label: '保留尚未达成的里程碑状态', items: preview.openMilestones },
    { label: '保留进行中状态的阶段', items: preview.activePhases },
  ].filter(group => group.items.length > 0);
  return <div className="flex flex-col gap-2">
    {groups.map(({ label, items }) => <GoalImpactRow key={label} label={label} count={items.length}>
      <GoalImpactReferences items={items} />
    </GoalImpactRow>)}
  </div>;
}
