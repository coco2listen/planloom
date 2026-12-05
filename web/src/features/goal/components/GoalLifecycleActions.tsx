import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useServiceUnavailable } from '../../../app/service-health';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '../../../components/ui/dialog';
import { request } from '../../../lib/http';
import type { GoalTransition } from '../types/goal';
import type { GoalMenuDialog, GoalMenuEntry } from './GoalActionsMenu';

const labels: Record<GoalTransition, string> = {
  PAUSE: '暂停目标', RESUME: '恢复目标', CANCEL: '取消目标', ARCHIVE: '归档目标', UNARCHIVE: '取消归档',
};

export function goalLifecycleMenuEntries(goalId: string, name: string, allowed: readonly string[], onApplied: (message: string) => void): GoalMenuEntry[] {
  return (Object.keys(labels) as GoalTransition[]).filter(action => allowed.includes(action)).map(action => ({
    id: action, label: labels[action],
    render: menu => <GoalLifecycleAction {...{ goalId, name, action, menu, onApplied }} />,
  }));
}

function GoalLifecycleAction({ goalId, name, action, menu, onApplied }: {
  goalId: string;
  name: string;
  action: GoalTransition;
  menu: GoalMenuDialog;
  onApplied: (message: string) => void;
}) {
  const query = useQueryClient();
  const disconnected = useServiceUnavailable();
  const mutation = useMutation({
    mutationFn: () => request(`/api/goals/${goalId}/${action.toLowerCase()}`, { method: 'POST' }),
    onSuccess: async () => {
      menu.close();
      onApplied('已' + labels[action] + '「' + name + '」');
      await Promise.all(['goals', 'tasks'].map(key => query.invalidateQueries({ queryKey: [key] })));
    },
  });
  function close() {
    if (mutation.isPending) return;
    mutation.reset();
    menu.close();
  }

  return <Dialog open={menu.active} onOpenChange={open => { if (!open) close(); }}>
    <DialogContent className="ui-theme ui-dialog" overlayClassName="ui-dialog-scrim" aria-describedby={undefined} showCloseButton={false}
      onCloseAutoFocus={event => {
        event.preventDefault();
        menu.trigger.current?.focus({ preventScroll: true });
      }}>
      <DialogTitle>{labels[action]}「{name}」？</DialogTitle>
      <Feedback error={mutation.error} />
      <DialogFooter>
        <Button variant="outline" type="button" disabled={mutation.isPending} onClick={close}>返回</Button>
        <Button type="button" disabled={disconnected || mutation.isPending}
          onClick={() => mutation.mutate()}>{mutation.isPending ? '正在保存…' : '确认'}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
