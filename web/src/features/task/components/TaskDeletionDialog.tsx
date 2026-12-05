import { X } from 'lucide-react';
import { useRef, useState } from 'react';
import { displayDuration, displayMonthDay } from '../../../lib/business-time';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '../../../components/ui/dialog';
import { type DeletionBlocker, type DeletionTarget } from '../../goal/api/route-deletion';
import type { Reference } from '../../goal/types/goal';
import { request } from '../../../lib/http';
import { useDeletionDialog } from '../../../hooks/useDeletionDialog';
import { useServiceUnavailable } from '../../../app/service-health';

import { type GoalMenuDialog, useGoalMenuDialog } from '../../goal/components/GoalActionsMenu';

import { deletionBlockerLabels } from '../../goal/components/deletion-copy';

type Props = {
  menu: GoalMenuDialog;
  target: DeletionTarget & { kind: 'task' };
  onDeleted: (name: string) => void;
};

export function TaskDeletionDialog({ target, onDeleted, menu }: Props) {
  const cancel = useRef<HTMLButtonElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const deleted = useRef(false);
  const [error, setError] = useState<unknown>();
  const disconnected = useServiceUnavailable();
  const path = '/api/tasks/' + encodeURIComponent(target.id);
  const { abortPreview, prepare, preparing, preview, send, sending, sent } = useDeletionDialog(async signal => {
    const { data } = await request<DeletionPreview>(path + '/deletion-preview', { method: 'POST', signal });
    return { result: data.data };
  }, { beforePreview: () => setError(undefined), previewFailed: setError });
  useGoalMenuDialog(menu, () => { void prepare(); });
  const blocked = preview?.result.deletable === false;
  const confirmable = preview?.result.deletable === true;
  const retryPreview = !preview && error != null;
  const name = target.name;

  function toggle(open: boolean) {
    if (open || sent.current) return;
    abortPreview();
    menu.close();
  }

  async function confirm() {
    if (!confirmable || disconnected || sent.current) return;
    await send(async () => {
      setError(undefined);
      try {
        await request<null>(path, { method: 'DELETE', validateData: value => value === null });
        deleted.current = true;
        menu.close();
        onDeleted(name);
      } catch (failure) {
        if (document.activeElement === action.current) cancel.current?.focus({ preventScroll: true });
        await prepare();
        setError(failure);
      }
    });
  }

  return <Dialog open={menu.active} onOpenChange={toggle}>
    <DialogContent className={'goal-deletion-dialog' + (blocked ? ' goal-deletion-blocked' : '')} showCloseButton={false}
      onEscapeKeyDown={event => { if (sending) event.preventDefault(); }}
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
      <DialogClose className="list-plain-button goal-deletion-close" aria-label="关闭" aria-disabled={sending || undefined}>
        <X size={14} aria-hidden />
      </DialogClose>
      <div className="goal-deletion-heading">
        <DialogTitle>{blocked ? '不能永久删除' : '永久删除'}任务「{name}」{blocked ? '' : '？'}</DialogTitle>
        <DialogDescription>
          {blocked ? '该任务有以下需要保留的业务历史或引用。'
            : preview ? '请核对任务及其关联数据的删除范围。' : '查看将删除的关联数据。'}
        </DialogDescription>
      </div>
      {preparing && <p role="status">正在预览…</p>}
      {error !== undefined && <Feedback error={error} />}
      {preview && <DeletionImpact preview={preview.result} name={name} />}
      <footer className="goal-lifecycle-footer goal-deletion-footer">
        {preview?.result.deletable && !error && <small>永久删除后无法撤销。</small>}
        {blocked && <small>如果不再推进，可以先取消任务，再归档。</small>}
        <DialogClose asChild><Button ref={cancel} type="button" variant={blocked ? 'default' : 'outline'} aria-disabled={sending || undefined}>
          {blocked ? '知道了' : '取消'}
        </Button></DialogClose>
        {(preparing || retryPreview || confirmable) && <Button type="button" ref={action}
          variant={confirmable ? 'destructive' : 'default'} aria-disabled={disconnected || sending || preparing || undefined}
          onClick={() => {
            if (disconnected || sending || preparing) return;
            if (retryPreview) void prepare();
            else void confirm();
          }}>
          {preparing ? '正在预览…' : retryPreview ? '重新预览'
            : sending ? '正在删除…' : error ? '重试' : '永久删除'}
        </Button>}
      </footer>
    </DialogContent>
  </Dialog>;
}

type DeletionPreview = {
  deletable: boolean;
  blockers: DeletionBlocker[];
  attributionGoals: Reference[];
  noteCount?: number;
};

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
  </div>;
}
