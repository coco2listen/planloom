import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { useServiceUnavailable } from '../../settings/api/health';
import { X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger,
} from '../../../components/ui/alert-dialog';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { Skeleton } from '../../../components/ui/skeleton';
import { ProblemError } from '../../../lib/http';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { useGoalLifecycle } from '../api/lifecycle';
import { GoalImpactReferences, GoalImpactRow } from './GoalImpactRow';
import { useGoalMenuDialog, type GoalMenuDialog, type GoalMenuEntry } from './GoalActionsMenu';
import { goalPendingChangeLabels, lifecycleActions, type ArchiveAction, type LifecycleAction, type LifecycleImpact, type LifecycleTarget } from '../types/lifecycle';

type Props = { goalId: string; target: LifecycleTarget; allowed: readonly string[]; onApplied?: (message: string) => void };
const actions = ['PAUSE', 'RESUME', 'CANCEL', 'ARCHIVE', 'UNARCHIVE'] as const;

function actionVerb(action: LifecycleAction | ArchiveAction) {
  return action === 'ARCHIVE' ? '归档' : action === 'UNARCHIVE' ? '取消归档' : lifecycleActions[action];
}

export function goalLifecycleMenuEntries({ goalId, target, allowed, onApplied }: Props): GoalMenuEntry[] {
  const object = target.kind === 'goal' ? '目标' : '里程碑';
  return actions.filter(action => allowed.includes(action)).map(action => ({
    id: action, label: action === 'UNARCHIVE' ? '取消归档' : actionVerb(action) + object,
    render: menu => <LifecycleActionButton goalId={goalId} target={target} action={action} menu={menu} onApplied={onApplied} />,
  }));
}

type Preview = { data: LifecycleImpact; version: number };

export function GoalLifecycleActions({ goalId, target, allowed, onApplied }: Props) {
  const available = actions.filter(action => allowed.includes(action));
  if (available.length === 0) return null;
  return <div className="goal-lifecycle-controls">
    {available.map(action => <LifecycleActionButton key={action} goalId={goalId} target={target} action={action} onApplied={onApplied} />)}
  </div>;
}

function LifecycleActionButton({ goalId, target, action, menu, onApplied }: Omit<Props, 'allowed'> & { action: LifecycleAction | ArchiveAction; menu?: GoalMenuDialog }) {
  const api = useGoalLifecycle(goalId);
  const idempotency = useIdempotencyKey();
  const disconnected = useServiceUnavailable();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [preview, setPreview] = useState<Preview>();
  const [outdated, setOutdated] = useState(false);
  const [error, setError] = useState<unknown>();
  const recovery = useWriteReadBack(api.currentDetail);
  const original = useRef<{ version: number; basis: string | undefined }>(undefined);
  const uncertain = isUncertainWrite(error);
  const archive = action === 'ARCHIVE' || action === 'UNARCHIVE';
  const destructive = action === 'CANCEL';
  const verb = actionVerb(action);
  const object = target.kind === 'goal' ? '目标' : '里程碑';
  const name = preview && ('goal' in preview.data ? preview.data.goal.name : preview.data.milestone.name) || target.name;

  async function prepare(latest = false) {
    if (archive) return;
    setRefreshing(true);
    setError(undefined);
    setPreview(undefined);
    try {
      let version = latest ? await api.currentVersion(target) : target.version;
      let data;
      try {
        data = await api.preview(target, action, version);
      } catch (failure) {
        if (latest || !(failure instanceof ProblemError) || failure.problem.code !== 'VERSION_CONFLICT') throw failure;
        version = await api.currentVersion(target);
        data = await api.preview(target, action, version);
      }
      setPreview({ data, version });
    } catch (failure) {
      setError(failure);
    } finally {
      setRefreshing(false);
    }
  }

  async function confirm() {
    if (disconnected || recovery.required || (!archive && !preview)) return;
    setError(undefined);
    setBusy(true);
    const { version, basis } = original.current ?? { version: preview?.version ?? target.version, basis: preview?.data.previewBasis };
    try {
      await api.apply(target, action, version, idempotency.headers({ action, version, basis }).headers, basis);
      setOpen(false);
      menu?.close();
      idempotency.clear();
      if (!archive) {
        const label = action === 'RESUME' && target.kind === 'goal' ? '' : object;
        onApplied?.('已' + verb + label + '「' + name + '」');
      }
    } catch (failure) {
      original.current = isUncertainWrite(failure) ? { version, basis } : undefined;
      recovery.requireFor(failure);
      if (failure instanceof ProblemError && failure.problem.code === 'PREVIEW_OUTDATED') {
        idempotency.clear();
        setOutdated(true);
        setPreview(undefined);
      } else {
        setError(failure);
      }
    } finally {
      setBusy(false);
    }
  }

  function onToggle(next: boolean) {
    if (!next && (busy || refreshing)) return;
    setOpen(next);
    if (next) {
      original.current = undefined;
      recovery.clear();
      setOutdated(false);
      setError(undefined);
      void prepare();
    } else {
      menu?.close();
      setPreview(undefined);
      idempotency.clear();
    }
  }

  useGoalMenuDialog(menu, () => onToggle(true));
  const Title = destructive ? AlertDialogTitle : DialogTitle;
  const Description = destructive ? AlertDialogDescription : DialogDescription;
  const trigger = !menu && <Button type="button" data-action={action.toLowerCase()}
    variant={destructive ? 'destructive' : action === 'PAUSE' ? 'ghost' : 'outline'}
    aria-label={target.kind === 'milestone' ? `${verb}${object}「${target.name}」` : undefined}>
    {action === 'UNARCHIVE' ? verb : verb + object}
  </Button>;
  function restoreMenuFocus(event: Event) {
    if (menu) {
      event.preventDefault();
      menu.trigger.current?.focus({ preventScroll: true });
    }
  }
  const needsPreview = !archive && !preview && (outdated || error !== undefined);
  const content = <>
    <div className="goal-lifecycle-dialog-heading">
      <Title className={destructive ? 'ui-alert-title' : undefined}>{verb}{object}「{name}」？</Title>
      {archive && <DialogClose className="list-plain-button" aria-label="关闭" disabled={busy}>
        <X size={16} aria-hidden="true" />
      </DialogClose>}
    </div>
    <Description className="sr-only">{archive ? '确认目标归档状态' : '确认本次操作的影响'}</Description>
    <div className={archive ? undefined : 'min-h-0 overflow-auto flex flex-col gap-3'}>
      {outdated && <div role="alert" className="text-sm text-[var(--color-ui-warning-strong)]">
        {preview ? '请核对更新后的影响并再次确认。' : '影响预览已过期。'}
      </div>}
      {refreshing && <div role="status" className="flex flex-col gap-2">
        <span className="sr-only">正在预览…</span>
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>}
      {error !== undefined && <Feedback error={error} retry={recovery.required ? () => void recovery.read() : undefined} />}
      <Feedback error={recovery.error} />
      {archive && <p>{action === 'ARCHIVE' ? '归档后可通过「包含已归档」在目标列表查看。' : '取消归档后可在目标列表按状态查看。'}</p>}
      {!archive && preview && <LifecycleImpactContent data={preview.data} action={action} />}
    </div>
    <footer className="goal-lifecycle-footer">
      {destructive
        ? <AlertDialogCancel type="button" disabled={busy || refreshing}>返回</AlertDialogCancel>
        : <DialogClose asChild><Button type="button" variant="outline" disabled={busy || refreshing}>取消</Button></DialogClose>}
      {needsPreview
        ? <Button type="button" disabled={refreshing || disconnected} onClick={() => void prepare(true)}>
          {outdated ? '刷新预览' : '重新预览'}
        </Button>
        : <Button type="button" variant={destructive ? 'destructive' : 'default'}
          disabled={disconnected || recovery.required || busy || refreshing || (!archive && !preview)}
          onClick={() => void confirm()}>{uncertain ? '按原请求重试' : '确认' + verb}</Button>}
    </footer>
  </>;
  if (destructive) return <AlertDialog open={open} onOpenChange={onToggle}>
    {trigger && <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>}
    <AlertDialogContent className="ui-theme ui-alert goal-impact-dialog" overlayClassName="ui-alert-scrim"
      data-stale={outdated && !preview || undefined} onCloseAutoFocus={restoreMenuFocus}>
      {content}
    </AlertDialogContent>
  </AlertDialog>;

  return <Dialog open={open} onOpenChange={onToggle}>
    {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
    <DialogContent className={archive ? 'goal-lifecycle-dialog' : 'ui-theme ui-dialog goal-impact-dialog'}
      overlayClassName={archive ? undefined : 'ui-dialog-scrim'} showCloseButton={false}
      data-stale={outdated && !preview || undefined} onCloseAutoFocus={restoreMenuFocus}>
      {content}
    </DialogContent>
  </Dialog>;
}

const consequences = {
  goal: {
    PAUSE: '仍可记录成果证明、确认里程碑达成。恢复目标后可确认阶段切换。',
    RESUME: '目标回到进行中，关联任务按当前归属路径参与排程。',
    CANCEL: '取消后无法恢复。',
  },
  milestone: {
    PAUSE: '仅经此里程碑归属的任务将暂停参与排程。',
    RESUME: '里程碑回到未达成，符合条件的关联任务恢复排程。',
    CANCEL: '取消后无法恢复。仅经此里程碑归属的任务将停止参与排程。',
  },
};

export function LifecycleImpactContent({ data, action }: { data: LifecycleImpact; action: LifecycleAction }) {
  const goal = 'goal' in data;
  const cancellation = action === 'CANCEL';
  const shared = data.sharedTasksStillSchedulable;
  const sharedCount = shared?.length ?? (goal ? data.sharedTasksStillSchedulableCount : 0);
  const invalidate = data.pendingChangeInvalidations;
  const invalidationCount = invalidate?.length ?? data.pendingChangesToInvalidate.length;
  const groups = [
    { label: '不可排程的任务', items: data.tasksLosingSchedulability },
    { label: '恢复可排程的任务', items: data.tasksRegainingSchedulability },
    ...(goal && action === 'PAUSE' ? [
      { label: '保留当前状态的阶段', items: data.activePhases },
      { label: '保留当前状态的里程碑', items: data.openMilestones },
    ] : []),
    ...(!goal ? [{ label: '引用此里程碑的退出条件', items: data.exitConditionsReferencing }] : []),
  ].filter(group => group.items.length > 0);
  const readOnly = goal && cancellation ? data.readOnlyObjects : undefined;
  const legacyReadOnly = goal && cancellation && !readOnly;
  const hasRows = groups.length > 0 || sharedCount > 0 || invalidationCount > 0 || Boolean(readOnly?.length) || legacyReadOnly;

  return <div className="flex min-w-0 flex-col gap-3 text-sm">
    <p className={cancellation ? 'text-destructive' : undefined}>{consequences[goal ? 'goal' : 'milestone'][action]}</p>
    {hasRows ? <div className="flex min-w-0 flex-col gap-2">
      {(Boolean(readOnly?.length) || legacyReadOnly) &&
        <GoalImpactRow label="阶段、里程碑与成果证明转为只读" count={readOnly?.length}>
          {readOnly && <GoalImpactReferences items={readOnly} />}
        </GoalImpactRow>}
      {invalidationCount > 0 && <GoalImpactRow label="将失效的待确认变更" count={invalidationCount}>
        {invalidate ? <ul role="list" className="flex flex-col gap-1">
          {invalidate.map(change => <li key={change.pendingChangeId}>
            {change.target.name ?? '已删除'} · {goalPendingChangeLabels[change.changeType]}
          </li>)}
        </ul> : <GoalImpactReferences items={data.pendingChangesToInvalidate} />}
      </GoalImpactRow>}
      {groups.map(({ label, items }) => <GoalImpactRow key={label} label={label} count={items.length}>
        <GoalImpactReferences items={items} />
      </GoalImpactRow>)}
      {sharedCount > 0 && <GoalImpactRow label="仍可排程的共享任务" count={sharedCount}>
        {shared && <GoalImpactReferences items={shared} />}
      </GoalImpactRow>}
    </div> : <p className="text-muted-foreground">没有关联对象受此次操作影响。</p>}
  </div>;
}
