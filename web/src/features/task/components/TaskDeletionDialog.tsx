import { useGetHealth, useServiceUnavailable } from '../../../app/service-health';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useRef } from 'react';
import { displayDuration, displayMonthDay } from '../../../lib/business-time';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '../../../components/ui/dialog';
import { type DeletionPreview, type DeletionTarget } from '../../goal/api/route-deletion';
import { useGetPlanningSpace } from '../../setup/api/setup';

import type { GoalMenuDialog } from '../../goal/components/GoalActionsMenu';
import { useRouteDeletionSession, type PendingDeletion } from '../../goal/components/useRouteDeletionSession';

import { deletionBlockerLabels, residueLabel } from '../../goal/components/deletion-copy';

type Props = {
  menu: GoalMenuDialog;
  target: DeletionTarget & { kind: 'task' };
  onDeleted: (name: string) => void;
};

export function TaskDeletionDialog({ target, onDeleted, menu }: Props) {
  const unavailable = useServiceUnavailable();
  const cache = useQueryClient();
  const pid = useGetHealth(undefined, false).data?.data.data.pid;
  const workspace = useGetPlanningSpace({ pid, enabled: pid !== undefined && !unavailable });
  const space = workspace.data?.data.data.status === 'AVAILABLE' ? workspace.data.data.data.database.path : undefined;
  const pendingKey = (path?: string) => ['route-deletion-write', 'task', path, target.id] as const;
  const { data: pending } = useQuery<PendingDeletion | null>({ queryKey: pendingKey(space), enabled: false, meta: { retainOnWorkspaceChange: true } });
  const cancel = useRef<HTMLButtonElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const { blocked, busy, confirm, confirmable, deleted, disconnected, error, exists, missing, name, open, outdated,
    prepare, preparing, preview, readBack, recovery, retryPreview, toggle, uncertain, writing } =
    useRouteDeletionSession({
      target, menu, onDeleted,
      receipt: {
        pending,
        read: space => cache.getQueryData<PendingDeletion | null>(pendingKey(space)),
        update: (space, value) => cache.setQueryData(pendingKey(space), value),
      },
      safeFocus: () => {
        if (document.activeElement === action.current) cancel.current?.focus({ preventScroll: true });
      },
    });

  return <Dialog open={open} onOpenChange={toggle}>
    <DialogContent className={'goal-deletion-dialog' + (blocked ? ' goal-deletion-blocked' : '')} showCloseButton={false}
      onEscapeKeyDown={event => { if (busy) event.preventDefault(); }}
      onOpenAutoFocus={event => {
        event.preventDefault();
        cancel.current?.focus();
      }}
      onCloseAutoFocus={event => {
        if (deleted.current) {
          event.preventDefault();
        } else {
          event.preventDefault();
          menu.trigger.current?.focus({ preventScroll: true });
        }
      }}>
      <DialogClose className="list-plain-button goal-deletion-close" aria-label="关闭" aria-disabled={busy || undefined}>
        <X size={14} aria-hidden />
      </DialogClose>
      <div className="goal-deletion-heading">
        <DialogTitle>{blocked ? '不能永久删除' : '永久删除'}任务「{name}」{blocked ? '' : '？'}</DialogTitle>
        <DialogDescription>
          {blocked ? '该任务有以下需要保留的业务历史或引用。'
            : preview ? '请核对任务及其关联数据的删除范围。' : '查看将删除的关联数据。'}
        </DialogDescription>
      </div>
      {outdated && <p className="goal-lifecycle-outdated" role="alert">预览已过期。请重新预览，核对更新后的影响再确认。</p>}
      {preparing && <p role="status">正在预览…</p>}
      {error !== undefined && <Feedback error={error} />}
      <Feedback error={recovery.error} />
      {uncertain && exists !== undefined && <p role="status">{exists
        ? '当前仍可读取任务。请按原请求重试。'
        : '当前已找不到任务。请按原请求重试以核实删除结果。'}</p>}
      {preview && !uncertain && !missing && <DeletionImpact preview={preview.result} name={name} />}
      <footer className="goal-lifecycle-footer goal-deletion-footer">
        {preview?.result.deletable && !error && <small>永久删除不能撤销；只保留不含被删内容的操作记录。</small>}
        {blocked && <small>如果不再推进，可以先取消任务，再归档。</small>}
        <DialogClose asChild><Button ref={cancel} type="button" variant={blocked ? 'default' : 'outline'} aria-disabled={busy || undefined}>
          {blocked || missing ? '知道了' : '取消'}
        </Button></DialogClose>
        {(preparing || retryPreview || readBack || confirmable) && <Button type="button" ref={action}
          variant={confirmable ? 'destructive' : 'default'} aria-disabled={disconnected || busy || preparing || undefined}
          onClick={() => {
            if (disconnected || busy || preparing) return;
            if (retryPreview) void prepare();
            else if (readBack) void recovery.read();
            else void confirm();
          }}>
          {preparing ? '正在预览…' : retryPreview ? '重新预览' : recovery.reading ? '正在读取…' : readBack ? '重新读取'
            : writing ? '正在删除…' : uncertain ? '按原请求重试' : error ? '重试' : '永久删除'}
        </Button>}
      </footer>
    </DialogContent>
  </Dialog>;
}

function DeletionImpact({ preview, name }: { preview: DeletionPreview; name: string }) {
  const goals = preview.attributionGoals ?? [];
  return <div className="goal-deletion-impact">
    {preview.deletable ? <div className="goal-deletion-group">
      <h3>将删除 <span>1</span></h3>
      <ul><li>任务「{name}」及其完成标准和执行详情</li>
        {preview.noteCount && <li>{preview.noteCount} 条任务或内部阶段备注</li>}
      </ul>
    </div> : preview.blockers.map(blocker => <div className="goal-deletion-group" key={blocker.kind}>
      <h3>{deletionBlockerLabels[blocker.kind]} <span>{blocker.count}</span></h3>
      <ul>
        {blocker.seconds != null && <li>累计 {displayDuration(blocker.seconds)}</li>}
        {blocker.refs.map(ref => <li key={ref.id}>{ref.name}</li>)}
        {blocker.dates.map(date => <li key={date}>{displayMonthDay(date)}</li>)}
      </ul>
    </div>)}
    {preview.deletable && goals.length > 0 && <div className="goal-deletion-group">
      <h3>将解除的目标归属 <span>{goals.length}</span></h3>
      <ul>{goals.map(goal => <li key={goal.id}>{goal.name}</li>)}</ul>
    </div>}
    {(preview.deletable || preview.residue.matches.length > 0) && <section className="goal-delete-residue">
      <h3>{preview.residue.matches.length > 0 ? '以下文字提到了该名称，删除后不会自动修改' : '未发现匹配的残留文字'}</h3>
      {preview.residue.matches.map(match => <div className="goal-deletion-group" key={JSON.stringify(match)}>
        <h3 title={'记录 ' + match.entityId}>{residueLabel(match)} <span>1</span></h3><p>「{match.snippet}」</p>
      </div>)}
      <p className="muted">按名称匹配，可能遗漏简称、旧名称或间接提及；没有匹配不代表没有残留。只读的历史在删除后仍可能显示这段文字。</p>
    </section>}
  </div>;
}
