import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { phaseStatuses, type Phase } from '../types/goal';
import { ResourceDeletionDialog } from '../../../components/common/ResourceDeletionDialog';
import { GoalEditForm, type GoalEditFormHandle } from './GoalEditDialog';
import { dateLabel } from '../pages/goal-display';

export function GoalPhasePanel({ phase, phases, sidebar, onDeleted }: {
  phase: Phase;
  phases: Phase[];
  sidebar: RefObject<HTMLElement | null>;
  onDeleted: (name: string) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const editTrigger = useRef<HTMLButtonElement>(null);
  const editForm = useRef<GoalEditFormHandle>(null);
  const returnToEdit = useRef(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editNotice, setEditNotice] = useState<string>();
  const [panelTop, setPanelTop] = useState<number>();
  const { done, total } = phase.tasks;
  const predecessor = phase.predecessorPhaseIds.flatMap(id => phases.find(item => item.phaseId === id) ?? []);
  const successor = phase.successorPhaseIds.flatMap(id => phases.find(item => item.phaseId === id) ?? []);
  const progress = total ? `任务完成 ${done} / ${total}` : '暂无任务';
  const relations = [
    predecessor.length ? '前置阶段 ' + predecessor.map(item => item.name).join('、') : '',
    successor.length ? '后续阶段 ' + successor.map(item => item.name).join('、') : '',
  ].filter(Boolean).join('。');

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
    if (next && sidebar.current) {
      setPanelTop(Math.max(16, Math.min(sidebar.current.getBoundingClientRect().top, window.innerHeight / 2)));
    }
    if (next) setEditNotice(undefined);
    setOpen(next);
  }

  return <Dialog open={open} onOpenChange={toggle}>
    <DialogTrigger asChild>
      <button ref={trigger} type="button" className="goal-phase-trigger transition-colors"
        style={{ '--goal-phase-fill': total > 0 ? done / total * 100 + '%' : '0%' } as CSSProperties}
        aria-label={phase.name + '，' + phaseStatuses[phase.status] + '，' + progress}
        aria-description={relations || undefined}
        title={phaseStatuses[phase.status] + ' · ' + progress}>
        <span>{phase.name}</span>
        <small>{phaseStatuses[phase.status]}{total > 0 ? ` · ${done} / ${total}` : ''}</small>
      </button>
    </DialogTrigger>
    <DialogContent className="goal-phase-dialog" overlayClassName="goal-phase-overlay"
      style={{ '--goal-phase-panel-top': panelTop === undefined ? undefined : panelTop + 'px' } as CSSProperties}
      aria-describedby={undefined} showCloseButton={false} onCloseAutoFocus={event => {
        event.preventDefault();
        trigger.current?.focus({ preventScroll: true });
      }}>
      {editing ? <GoalEditForm target={{ kind: 'phase', id: phase.phaseId }} data={phase}
        title="编辑阶段" leaveRef={editForm} onDismiss={exitEdit} onSaved={({ message }) => setEditNotice(message)} />
        : <>
            <header className="goal-phase-heading">
              <DialogTitle>{phase.name}</DialogTitle>
              <DialogClose asChild><Button className="goal-detail-text-action" variant="ghost" size="sm" type="button">关闭</Button></DialogClose>
            </header>
            <p className="muted">{phaseStatuses[phase.status]} · {progress}</p>
            {phase.expectedDate && <p>预计完成 <time dateTime={phase.expectedDate}>{dateLabel(phase.expectedDate)}</time></p>}
            {phase.description && <p>{phase.description}</p>}
            {editNotice && <p role="status" className="text-sm">{editNotice}</p>}
            <dl className="goal-phase-relations">
              <PhaseRelation label="前置阶段" phases={predecessor} />
              <PhaseRelation label="后续阶段" phases={successor} />
            </dl>
            <footer className="goal-phase-actions">
              {phase.allowedActions.includes('UPDATE_INFO') && <Button ref={editTrigger} type="button" variant="outline"
                onClick={() => { setEditNotice(undefined); setEditing(true); }}>编辑阶段</Button>}
              {phase.allowedActions.includes('DELETE') && <ResourceDeletionDialog
                target={{ kind: 'phase', id: phase.phaseId, name: phase.name }} onDeleted={() => {
                  setOpen(false);
                  onDeleted(phase.name);
                }} />}
              {phase.blockedActions.some(action => action.reason === 'HAS_TASKS') && <p className="muted text-sm">移走或删除所属任务后可删除此阶段。</p>}
            </footer>
          </>}
    </DialogContent>
  </Dialog>;
}

function PhaseRelation({ label, phases }: { label: string; phases: Phase[] }) {
  return <div>
    <dt>{label}</dt>
    <dd>{phases.length > 0
      ? phases.map(phase => <span key={phase.phaseId}>{phase.name} · {phaseStatuses[phase.status]}</span>)
      : '无'}</dd>
  </div>;
}
