import { Calendar, ChevronRight, X } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { phaseStatuses, type Phase } from '../types/goal';
import { ResourceDeletionDialog } from '../../../components/common/ResourceDeletionDialog';
import { GoalEditForm, type GoalEditFormHandle } from './GoalEditDialog';
import { dateLabel } from '../pages/goal-display';

export function GoalPhasePanel({
  phase,
  phases,
  onDeleted,
  triggerLabel = '查看阶段',
}: {
  phase: Phase;
  phases: Phase[];
  onDeleted: (name: string) => void;
  triggerLabel?: string;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const editTrigger = useRef<HTMLButtonElement>(null);
  const editForm = useRef<GoalEditFormHandle>(null);
  const returnToEdit = useRef(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editNotice, setEditNotice] = useState<string>();
  const { done, total } = phase.tasks;
  const predecessor = phase.predecessorPhaseIds.flatMap(id => phases.find(item => item.phaseId === id) ?? []);
  const successor = phase.successorPhaseIds.flatMap(id => phases.find(item => item.phaseId === id) ?? []);
  const progress = total ? `任务完成 ${done} / ${total}` : '暂无任务';

  useLayoutEffect(() => {
    if (!editing && returnToEdit.current) {
      returnToEdit.current = false;
      editTrigger.current?.focus({ preventScroll: true });
    }
  }, [editing]);

  function exitEdit() {
    returnToEdit.current = true;
    setEditing(false);
  }

  function toggle(next: boolean) {
    if (!next && editing) {
      editForm.current?.requestLeave();
      return;
    }
    if (next) setEditNotice(undefined);
    setOpen(next);
  }

  return (
    <Dialog open={open} onOpenChange={toggle}>
      <DialogTrigger asChild>
        <button
          ref={trigger}
          type="button"
          className="gdp-phase-detail-btn"
          aria-label={`查看阶段：${phase.name}（${phaseStatuses[phase.status]}，${progress}）`}
        >
          <span>{triggerLabel}</span>
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      </DialogTrigger>

      <DialogContent
        className="ui-theme ui-dialog goal-phase-dialog"
        overlayClassName="ui-dialog-scrim"
        aria-describedby={undefined}
        showCloseButton={false}
        onCloseAutoFocus={event => {
          event.preventDefault();
          trigger.current?.focus({ preventScroll: true });
        }}
      >
        {editing ? (
          <GoalEditForm
            target={{ kind: 'phase', id: phase.phaseId }}
            data={phase}
            title="编辑阶段"
            leaveRef={editForm}
            onDismiss={exitEdit}
            onSaved={({ message }) => setEditNotice(message)}
          />
        ) : (
          <div className="goal-phase-modal-body">
            <header className="ui-dialog-header">
              <div className="goal-phase-title-group">
                <DialogTitle>{phase.name}</DialogTitle>
                <span className="gdp-phase-status-badge" data-phase-status={phase.status}>
                  {phaseStatuses[phase.status]}
                </span>
              </div>
              <DialogClose asChild>
                <Button type="button" variant="ghost" size="icon-sm" aria-label="关闭">
                  <X size={16} aria-hidden="true" />
                </Button>
              </DialogClose>
            </header>

            <div className="goal-phase-meta-row">
              <span>{progress}</span>
              {phase.expectedDate && (
                <span className="goal-phase-date">
                  <Calendar size={13} aria-hidden="true" />预计
                  <time dateTime={phase.expectedDate}>{dateLabel(phase.expectedDate)}</time>
                </span>
              )}
            </div>

            {phase.description && <p className="goal-phase-desc">{phase.description}</p>}
            {editNotice && (
              <p role="status" className="goal-phase-notice">
                {editNotice}
              </p>
            )}

            {(predecessor.length > 0 || successor.length > 0) && (
              <dl className="goal-phase-links">
                {predecessor.length > 0 && (
                  <div>
                    <dt>前置阶段</dt>
                    <dd>
                      {predecessor.map(item => (
                        <span key={item.phaseId}>
                          {item.name} · {phaseStatuses[item.status]}
                        </span>
                      ))}
                    </dd>
                  </div>
                )}
                {successor.length > 0 && (
                  <div>
                    <dt>后续阶段</dt>
                    <dd>
                      {successor.map(item => (
                        <span key={item.phaseId}>
                          {item.name} · {phaseStatuses[item.status]}
                        </span>
                      ))}
                    </dd>
                  </div>
                )}
              </dl>
            )}

            {phase.blockedActions.some(action => action.reason === 'HAS_TASKS') && (
              <p className="muted text-sm">移走或删除所属任务后可删除此阶段。</p>
            )}

            <footer className="goal-phase-modal-actions">
              {phase.allowedActions.includes('DELETE') && (
                <ResourceDeletionDialog
                  target={{ kind: 'phase', id: phase.phaseId, name: phase.name }}
                  onDeleted={() => {
                    setOpen(false);
                    onDeleted(phase.name);
                  }}
                />
              )}
              <div className="goal-phase-modal-actions-right">
                <DialogClose asChild>
                  <Button type="button" variant="outline">
                    关闭
                  </Button>
                </DialogClose>
                {phase.allowedActions.includes('UPDATE_INFO') && (
                  <Button
                    ref={editTrigger}
                    type="button"
                    onClick={() => {
                      setEditNotice(undefined);
                      setEditing(true);
                    }}
                  >
                    编辑阶段
                  </Button>
                )}
              </div>
            </footer>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
