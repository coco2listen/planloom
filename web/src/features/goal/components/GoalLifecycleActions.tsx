import { Feedback } from '../../../components/common/Feedback';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger,
} from '../../../components/ui/alert-dialog';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { useGoalLifecycle } from '../api/lifecycle';
import { type GoalMenuDialog, type GoalMenuEntry } from './GoalActionsMenu';
import { useGoalTransition } from './useGoalTransition';
import { lifecycleActions, type LifecycleAction, type LifecycleTarget } from '../types/lifecycle';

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
  const { open, toggle: onToggle, saving, error, disconnected, confirm } = useGoalTransition({
    menu,
    apply: () => api.apply(target, action),
    applied: () => {
      const label = action === 'RESUME' && target.kind === 'goal' ? '' : object;
      onApplied?.('已' + verb + label + '「' + target.name + '」');
    },
  });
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
  const content = <>
    <div className="goal-lifecycle-dialog-heading">
      <Title className={destructive ? 'ui-alert-title' : undefined}>{verb}{object}「{target.name}」？</Title>
    </div>
    <Description>{consequences[target.kind][action]}</Description>
    {error !== undefined && <Feedback error={error} />}
    <footer className="goal-lifecycle-footer">
      {destructive
        ? <AlertDialogCancel type="button" disabled={saving}>返回</AlertDialogCancel>
        : <DialogClose asChild><Button type="button" variant="outline" disabled={saving}>取消</Button></DialogClose>}
      <Button type="button" variant={destructive ? 'destructive' : 'default'}
        disabled={disconnected || saving} onClick={() => void confirm()}>
        {saving ? '正在提交…' : '确认' + verb}
      </Button>
    </footer>
  </>;
  if (destructive) return <AlertDialog open={open} onOpenChange={onToggle}>
    {trigger && <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>}
    <AlertDialogContent className="ui-theme ui-alert goal-impact-dialog" overlayClassName="ui-alert-scrim"
      onCloseAutoFocus={restoreMenuFocus}>
      {content}
    </AlertDialogContent>
  </AlertDialog>;

  return <Dialog open={open} onOpenChange={onToggle}>
    {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
    <DialogContent className="ui-theme ui-dialog goal-impact-dialog"
      overlayClassName="ui-dialog-scrim" showCloseButton={false}
      onCloseAutoFocus={restoreMenuFocus}>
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
