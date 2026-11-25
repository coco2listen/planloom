import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { useServiceUnavailable } from '../../settings/api/health';
import { useRef, useState } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { Skeleton } from '../../../components/ui/skeleton';
import { ProblemError } from '../../../lib/http';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { useGoalLifecycle } from '../api/lifecycle';
import type { GoalHeader } from '../types/goal';
import type { GoalCompletionPreview, LifecycleTarget } from '../types/lifecycle';
import { useGoalMenuDialog, type GoalMenuDialog, type GoalMenuEntry } from './GoalActionsMenu';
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
  const idempotency = useIdempotencyKey();
  const disconnected = useServiceUnavailable();
  const cancel = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(goal);
  const [preview, setPreview] = useState<GoalCompletionPreview>();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<unknown>();
  const recovery = useWriteReadBack(api.currentDetail);
  const uncertain = isUncertainWrite(error);
  const busy = loading || saving || recovery.reading;

  function reference(header: GoalHeader): LifecycleTarget {
    return { kind: 'goal', id: header.goalId, name: header.name, version: header.version };
  }

  async function prepare(latest = false) {
    setLoading(true);
    setError(undefined);
    setPreview(undefined);
    try {
      const source = latest ? (await api.currentDetail()).goal : goal;
      const data = await api.previewCompletion(reference(source), source.version);
      setTarget(source);
      setPreview(data);
      setStale(false);
    } catch (failure) {
      if (failure instanceof ProblemError && failure.problem.code === 'VERSION_CONFLICT') {
        setStale(true);
      } else {
        setError(failure);
      }
    } finally {
      setLoading(false);
    }
  }

  async function confirm() {
    if (disconnected || recovery.required || busy || (!undo && !preview)) return;
    setSaving(true);
    setError(undefined);
    const action = undo ? 'UNDO_COMPLETION' : 'COMPLETE';
    const baseVersion = target.version;
    const previewBasis = preview?.previewBasis;
    try {
      await api.apply(reference(target), action, baseVersion,
        idempotency.headers({ action, baseVersion, previewBasis }).headers, previewBasis);
      setOpen(false);
      menu?.close();
      idempotency.clear();
      onApplied(undo ? `已撤销「${target.name}」的完成确认` : `已确认「${target.name}」完成`);
    } catch (failure) {
      recovery.requireFor(failure);
      if (failure instanceof ProblemError && failure.problem.code === 'PREVIEW_OUTDATED') {
        idempotency.clear();
        setStale(true);
        setPreview(undefined);
      } else {
        setError(failure);
      }
    } finally {
      setSaving(false);
    }
  }

  function toggle(next: boolean) {
    if (!next && busy) return;
    recovery.clear();
    setOpen(next);
    if (next) {
      setTarget(goal);
      setStale(false);
      setError(undefined);
      if (!undo) void prepare();
    } else {
      menu?.close();
      setPreview(undefined);
      idempotency.clear();
    }
  }

  useGoalMenuDialog(menu, () => toggle(true));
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
        {preview && hasImpact && <CompletionImpact preview={preview} />}
      </div>
      <footer className="flex shrink-0 flex-wrap justify-end gap-2">
        <DialogClose asChild><Button ref={cancel} type="button" variant="outline" size="sm" disabled={saving}>取消</Button></DialogClose>
        {needsPreview
          ? <Button type="button" size="sm" disabled={busy || disconnected} onClick={() => void prepare(true)}>重新预览</Button>
          : <Button type="button" size="sm" disabled={disconnected || recovery.required || busy || (!undo && !preview)} onClick={() => void confirm()}>
            {saving ? '正在提交…' : uncertain ? '按原请求重试' : undo ? '撤销完成' : '确认完成'}
          </Button>}
      </footer>
    </DialogContent>
  </Dialog>;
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
