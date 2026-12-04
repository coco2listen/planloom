import { Feedback } from '../../../components/common/Feedback';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger,
} from '../../../components/ui/alert-dialog';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { Skeleton } from '../../../components/ui/skeleton';
import { ProblemError } from '../../../lib/http';
import { useGoalLifecycle } from '../api/lifecycle';
import { GoalImpactReferences, GoalImpactRow } from './GoalImpactRow';
import { type GoalMenuDialog, type GoalMenuEntry } from './GoalActionsMenu';
import { useGoalTransition } from './useGoalTransition';
import { goalPendingChangeLabels, lifecycleActions, type LifecycleAction, type LifecycleImpact, type LifecycleTarget } from '../types/lifecycle';

type Props = { goalId: string; target: LifecycleTarget; allowed: readonly string[]; onApplied?: (message: string) => void };
const actions = ['PAUSE', 'RESUME', 'CANCEL'] as const;

export function goalLifecycleMenuEntries({ goalId, target, allowed, onApplied }: Props): GoalMenuEntry[] {
  const object = target.kind === 'goal' ? '目标' : '里程碑';
  return actions.filter(action => allowed.includes(action)).map(action => ({
    id: action, label: lifecycleActions[action] + object,
    render: menu => <LifecycleActionButton goalId={goalId} target={target} action={action} menu={menu} onApplied={onApplied} />,
  }));
}

export function GoalLifecycleActions({ goalId, target, allowed, onApplied }: Props) {
  const available = actions.filter(action => allowed.includes(action));
  if (available.length === 0) return null;
  return <div className="goal-lifecycle-controls">
    {available.map(action => <LifecycleActionButton key={action} goalId={goalId} target={target} action={action} onApplied={onApplied} />)}
  </div>;
}

function LifecycleActionButton({ goalId, target, action, menu, onApplied }: Omit<Props, 'allowed'> & { action: LifecycleAction; menu?: GoalMenuDialog }) {
  const api = useGoalLifecycle(goalId);
  const destructive = action === 'CANCEL';
  const verb = lifecycleActions[action];
  const object = target.kind === 'goal' ? '目标' : '里程碑';
  const nameFor = (data?: LifecycleImpact) => data && ('goal' in data ? data.goal.name : data.milestone.name) || target.name;
  const { open, toggle: onToggle, loading: refreshing, saving: busy, preview, stale: outdated, error, recovery,
    disconnected, uncertain, observed, prepare, confirm } = useGoalTransition({
      target, menu, readLatest: () => api.reviewCurrent(target),
      previewAction: async latest => {
        let version = latest ? await api.currentVersion(target) : target.version;
        let data;
        try {
          data = await api.preview(target, action, version);
        } catch (failure) {
          if (latest || !(failure instanceof ProblemError) || failure.problem.code !== 'VERSION_CONFLICT') throw failure;
          version = await api.currentVersion(target);
          data = await api.preview(target, action, version);
        }
        return { target: { ...target, version }, data };
      },
      apply: ({ version, basis }) => api.apply(target, action, version, basis),
      applied: ({ data }) => {
        const label = action === 'RESUME' && target.kind === 'goal' ? '' : object;
        onApplied?.('已' + verb + label + '「' + nameFor(data) + '」');
      },
    });
  const name = nameFor(preview);
  const Title = destructive ? AlertDialogTitle : DialogTitle;
  const Description = destructive ? AlertDialogDescription : DialogDescription;
  const trigger = !menu && <Button type="button" data-action={action.toLowerCase()}
    variant={destructive ? 'destructive' : action === 'PAUSE' ? 'ghost' : 'outline'}
    aria-label={target.kind === 'milestone' ? `${verb}${object}「${target.name}」` : undefined}>
    {verb + object}
  </Button>;
  function restoreMenuFocus(event: Event) {
    if (menu) {
      event.preventDefault();
      menu.trigger.current?.focus({ preventScroll: true });
    }
  }
  const needsPreview = !preview && (outdated || error !== undefined);
  const content = <>
    <div className="goal-lifecycle-dialog-heading">
      <Title className={destructive ? 'ui-alert-title' : undefined}>{verb}{object}「{name}」？</Title>
    </div>
    <Description className="sr-only">确认本次操作的影响</Description>
    <div className="min-h-0 overflow-auto flex flex-col gap-3">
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
        {observed && <p role="status">{observed}</p>}
      {preview && <LifecycleImpactContent data={preview} action={action} />}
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
          disabled={disconnected || recovery.required || uncertain || busy || refreshing || !preview}
          onClick={() => void confirm()}>{'确认' + verb}</Button>}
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
    <DialogContent className="ui-theme ui-dialog goal-impact-dialog"
      overlayClassName="ui-dialog-scrim" showCloseButton={false}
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
