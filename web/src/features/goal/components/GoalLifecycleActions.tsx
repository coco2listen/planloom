import { X } from 'lucide-react';
import { useServiceUnavailable } from '../../../app/service-health';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '../../../components/ui/dialog';
import { useGoalTransition } from '../api/goals';
import type { GoalTransition } from '../types/goal';
import type { GoalMenuDialog, GoalMenuEntry } from './GoalActionsMenu';

const labels: Record<GoalTransition, string> = {
  PAUSE: '暂停目标',
  RESUME: '恢复目标',
  CANCEL: '取消目标',
  ARCHIVE: '归档目标',
  UNARCHIVE: '取消归档',
};

const consequences: Record<GoalTransition, string> = {
  PAUSE: '暂停后目标仍保留在默认视图中，关联任务和历史记录保持不变，可随时恢复。',
  RESUME: '恢复后目标将重新回到进行中状态，关联任务可继续推进。',
  CANCEL: '取消后目标将移出默认视图，关联任务不会被删除，后续仍可从筛选中查看。',
  ARCHIVE: '归档后目标将隐藏于默认列表，关联任务不受影响，可随时取消归档。',
  UNARCHIVE: '取消归档后目标将重新按当前状态显示在列表中。',
};

export function goalLifecycleMenuEntries(
  goalId: string,
  name: string,
  allowed: readonly string[],
  onApplied: (message: string) => void,
): GoalMenuEntry[] {
  return (Object.keys(labels) as GoalTransition[])
    .filter(action => allowed.includes(action))
    .map(action => ({
      id: action,
      label: labels[action],
      destructive: action === 'CANCEL',
      render: menu => <GoalLifecycleAction {...{ goalId, name, action, menu, onApplied }} />,
    }));
}

function GoalLifecycleAction({
  goalId,
  name,
  action,
  menu,
  onApplied,
}: {
  goalId: string;
  name: string;
  action: GoalTransition;
  menu: GoalMenuDialog;
  onApplied: (message: string) => void;
}) {
  const disconnected = useServiceUnavailable();
  const isDestructive = action === 'CANCEL';
  const mutation = useGoalTransition(goalId, action, () => {
    menu.close();
    onApplied('已' + labels[action] + '「' + name + '」');
  });

  function close() {
    if (mutation.isPending) return;
    mutation.reset();
    menu.close();
  }

  return (
    <Dialog open={menu.active} onOpenChange={open => { if (!open) close(); }}>
      <DialogContent
        className="ui-theme ui-dialog goal-confirm-dialog"
        overlayClassName="ui-dialog-scrim"
        aria-describedby={undefined}
        showCloseButton={false}
        onCloseAutoFocus={event => {
          event.preventDefault();
          menu.trigger.current?.focus({ preventScroll: true });
        }}
      >
        <header className="ui-dialog-header">
          <DialogTitle>
            {labels[action]}「{name}」？
          </DialogTitle>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="关闭" disabled={mutation.isPending} onClick={close}>
            <X size={16} aria-hidden="true" />
          </Button>
        </header>
        <p className="goal-confirm-desc">{consequences[action]}</p>
        <Feedback error={mutation.error} />
        <DialogFooter className="goal-confirm-footer">
          <Button variant="outline" type="button" disabled={mutation.isPending} onClick={close}>
            取消
          </Button>
          <Button
            type="button"
            variant={isDestructive ? 'destructive' : 'default'}
            disabled={disconnected || mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? '正在保存…' : `确认${labels[action].slice(0, 2)}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
