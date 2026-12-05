import { useRef } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { useGoalLifecycle } from '../api/lifecycle';
import type { GoalHeader } from '../types/goal';
import type { LifecycleTarget } from '../types/lifecycle';
import { type GoalMenuDialog, type GoalMenuEntry } from './GoalActionsMenu';
import { useGoalTransition } from './useGoalTransition';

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
  const { open, toggle, saving, error, disconnected, confirm } = useGoalTransition({
    menu,
    apply: () => api.apply(reference(goal), action),
    applied: () => onApplied(undo ? `已撤销「${goal.name}」的完成确认` : `已确认「${goal.name}」完成`),
  });

  return <Dialog open={open} onOpenChange={toggle}>
    {undo && <DialogTrigger asChild><Button type="button" variant="outline" size="sm" disabled={disabled}>撤销完成</Button></DialogTrigger>}
    <DialogContent className="ui-theme ui-dialog goal-impact-dialog" overlayClassName="ui-dialog-scrim" showCloseButton={false}
      data-compact
      onOpenAutoFocus={event => { event.preventDefault(); cancel.current?.focus(); }}
      onCloseAutoFocus={event => {
        if (!menu) return;
        event.preventDefault();
        menu.trigger.current?.focus({ preventScroll: true });
      }}>
      <DialogTitle className="[overflow-wrap:anywhere]">
        {undo ? `撤销「${goal.name}」的完成确认？` : `确认完成「${goal.name}」？`}
      </DialogTitle>
      <div className="-m-1 flex min-h-0 min-w-0 flex-col gap-3 overflow-auto p-1">
        <DialogDescription className="flex flex-col gap-0.5 text-foreground [overflow-wrap:anywhere]">
          <strong className="font-semibold">{undo ? '目标恢复进行中' : '完成标准'}</strong>
          <span>{undo ? '恢复后可继续规划目标。' : goal.completionCriteria || '未填写完成标准'}</span>
        </DialogDescription>
        {error !== undefined && <Feedback error={error} />}
      </div>
      <footer className="flex shrink-0 flex-wrap justify-end gap-2">
        <DialogClose asChild><Button ref={cancel} type="button" variant="outline" size="sm" disabled={saving}>取消</Button></DialogClose>
        <Button type="button" size="sm" disabled={disconnected || saving} onClick={() => void confirm()}>
          {saving ? '正在提交…' : undo ? '撤销完成' : '确认完成'}
        </Button>
      </footer>
    </DialogContent>
  </Dialog>;
}

function reference(header: GoalHeader): LifecycleTarget {
  return { kind: 'goal', id: header.goalId, name: header.name, version: header.version };
}
