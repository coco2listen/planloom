import { Link } from '@tanstack/react-router';
import { useRef } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger,
} from '../../../components/ui/alert-dialog';
import { Button } from '../../../components/ui/button';
import { displayDuration, displayMonthDay } from '../../../lib/business-time';
import { ProblemError } from '../../../lib/http';
import { removeGoalResource, type DeletionBlocker, type DeletionTarget } from '../api/route-deletion';
import type { GoalMenuDialog } from './GoalActionsMenu';
import { useGoalTransition } from './useGoalTransition';
import { GoalImpactReferences, GoalImpactRow } from './GoalImpactRow';
import { deletionBlockerLabels } from './deletion-copy';

const labels = { goal: '目标', phase: '阶段', milestone: '里程碑' };
type GoalDeletionKind = keyof typeof labels;
type Props<Kind extends GoalDeletionKind> = {
  target: DeletionTarget & { kind: Kind };
  onDeleted: (target: { kind: Kind; name: string }) => void;
  blockedSuggestion?: string;
  menu?: GoalMenuDialog;
};

export function GoalDeletionDialog<Kind extends GoalDeletionKind>({
  target, onDeleted, blockedSuggestion, menu,
}: Props<Kind>) {
  const deleted = useRef(false);
  const { open, toggle, saving, error, disconnected, confirm } = useGoalTransition({
    menu,
    apply: () => removeGoalResource(target),
    applied: () => {
      deleted.current = true;
      onDeleted({ kind: target.kind, name: target.name });
    },
  });
  const action = target.kind === 'goal' ? '删除' : '永久删除';
  const object = labels[target.kind] + '「' + target.name + '」';
  const problem = error instanceof ProblemError ? error.problem as { deletionBlockers?: DeletionBlocker[] } : undefined;
  const blockers = problem?.deletionBlockers ?? [];
  const missing = error instanceof ProblemError && (error.status === 404 || error.status === 410);
  const blocked = blockers.length > 0;

  return <AlertDialog open={open} onOpenChange={toggle}>
    {!menu && <AlertDialogTrigger asChild>
      <Button type="button" variant="ghost" size="sm" className="goal-delete-trigger" aria-label={action + object}>
        {action}
      </Button>
    </AlertDialogTrigger>}
    <AlertDialogContent className="ui-theme ui-alert goal-impact-dialog goal-route-deletion-dialog"
      overlayClassName="ui-alert-scrim" data-stale={error !== undefined || undefined}
      onEscapeKeyDown={event => { if (saving) event.preventDefault(); }}
      onCloseAutoFocus={event => {
        if (deleted.current) {
          event.preventDefault();
          deleted.current = false;
        } else if (menu) {
          event.preventDefault();
          menu.trigger.current?.focus({ preventScroll: true });
        }
      }}>
      <AlertDialogTitle className="ui-alert-title [overflow-wrap:anywhere]">{action}{object}？</AlertDialogTitle>
      <AlertDialogDescription>
        {target.kind === 'goal' ? '此操作会同时移除目标专属任务和关联规则中的目标归属。' : '删除后无法撤销。'}
      </AlertDialogDescription>
      <div className="flex min-h-0 min-w-0 flex-col gap-3 overflow-auto text-sm [overflow-wrap:anywhere]">
        <Feedback error={error} />
        {blocked && <DeletionBlockers blockers={blockers} kind={target.kind} />}
        {blocked && blockedSuggestion && <p className="text-muted-foreground">{blockedSuggestion}</p>}
      </div>
      <footer className="flex flex-wrap items-center justify-end gap-2">
        <AlertDialogCancel type="button" size="sm" disabled={saving}>{blocked || missing ? '关闭' : '返回'}</AlertDialogCancel>
        {!missing && <Button type="button" size="sm" variant="destructive"
          disabled={disconnected || saving} onClick={() => void confirm()}>
          {saving ? '正在删除…' : target.kind === 'goal' ? '确认删除' : action}
        </Button>}
      </footer>
    </AlertDialogContent>
  </AlertDialog>;
}

function DeletionBlockers({ blockers, kind }: { blockers: DeletionBlocker[]; kind: GoalDeletionKind }) {
  return <section className="flex flex-col gap-2" aria-label="阻断删除">
    {blockers.map(blocker => {
      const label = blocker.kind === 'DEPENDENCY_REFERENCES' && kind === 'phase'
        ? '归入本阶段的里程碑' : deletionBlockerLabels[blocker.kind];
      if (blocker.taskDependencies) {
        return <GoalImpactRow key={blocker.kind} label={label} count={blocker.count}>
          <div className="flex flex-col gap-2">
            <ul role="list" className="flex flex-col gap-1">
              {blocker.taskDependencies.map(({ task, dependentTask }) => <li key={task.id + '-' + dependentTask.id}>
                <Link to="/tasks/$taskId" params={{ taskId: dependentTask.id }} target="_blank" rel="noopener noreferrer"
                  className="text-primary font-semibold hover:text-primary-hover">{dependentTask.name}</Link> 强制依赖「{task.name}」。
              </li>)}
            </ul>
            <p>在 Goal Planning 处理这些依赖后可重试。</p>
          </div>
        </GoalImpactRow>;
      }
      return <GoalImpactRow key={blocker.kind} label={label} count={blocker.count}>
        {(blocker.seconds != null || blocker.refs.length > 0 || blocker.dates.length > 0) && <>
          {blocker.seconds != null && <p>累计 {displayDuration(blocker.seconds)}</p>}
          {blocker.refs.length > 0 && <GoalImpactReferences items={blocker.refs} />}
          {blocker.dates.length > 0 && <ul role="list" className="flex flex-col gap-1">
            {blocker.dates.map(date => <li key={date}>{displayMonthDay(date)}</li>)}
          </ul>}
        </>}
      </GoalImpactRow>;
    })}
  </section>;
}
