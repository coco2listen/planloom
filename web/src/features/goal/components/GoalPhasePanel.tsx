import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { phaseStatuses, type Milestone, type Phase } from '../types/goal';
import { GoalDeletionDialog } from './GoalDeletionDialog';
import { GoalEditForm, type GoalEditFormHandle } from './GoalEditDialog';
import { EvidenceConditions, evidenceTriggerId, OutcomeEvidenceFlow } from './OutcomeEvidence';

export function GoalPhasePanel({ goalId, phase, phases, milestones, sidebar, onViewMilestone, onDeleted, onApplied }: {
  goalId: string;
  phase: Phase;
  phases: Phase[];
  milestones: Milestone[];
  sidebar: RefObject<HTMLElement | null>;
  onViewMilestone: (id: string) => void;
  onDeleted: (target: { kind: 'phase'; name: string }) => void;
  onApplied: (message: string) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const editTrigger = useRef<HTMLButtonElement>(null);
  const editForm = useRef<GoalEditFormHandle>(null);
  const returnToEdit = useRef(false);
  const milestoneToOpen = useRef<string>(undefined);
  const [evidenceConditionId, setEvidenceConditionId] = useState<string>();
  const evidenceLeave = useRef<(() => void) | null>(null);
  const evidenceFocus = useRef<string>(undefined);
  const activeCondition = phase.exitConditions.find(item => item.conditionId === evidenceConditionId);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editNotice, setEditNotice] = useState<string>();
  const [panelTop, setPanelTop] = useState<number>();
  const { valid, total } = phase.evidenceSummary;
  const predecessor = phase.predecessorPhaseIds.flatMap(id => phases.find(item => item.phaseId === id) ?? []);
  const successor = phase.successorPhaseIds.flatMap(id => phases.find(item => item.phaseId === id) ?? []);
  const linked = milestones.filter(milestone => phase.milestoneIds.includes(milestone.milestoneId));
  const conditionProgress = total > 0 ? '退出条件 ' + valid + ' / ' + total : '未设置退出条件';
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

  function returnFromEvidence() {
    evidenceFocus.current = evidenceConditionId;
    setEvidenceConditionId(undefined);
  }

  useLayoutEffect(() => {
    if (evidenceConditionId) return;
    const id = evidenceFocus.current;
    evidenceFocus.current = undefined;
    if (id) document.getElementById(evidenceTriggerId(id))?.focus({ preventScroll: true });
  }, [evidenceConditionId]);

  function toggle(next: boolean) {
    if (!next && editing) {
      editForm.current?.requestLeave();
      return;
    }
    if (!next && activeCondition) {
      evidenceLeave.current?.();
      return;
    }
    if (next && sidebar.current) {
      setPanelTop(Math.max(16, Math.min(sidebar.current.getBoundingClientRect().top, window.innerHeight / 2)));
    }
    if (next) setEditNotice(undefined);
    setOpen(next);
  }

  function viewMilestone(id: string) {
    milestoneToOpen.current = id;
    setOpen(false);
  }

  return <Dialog open={open} onOpenChange={toggle}>
    <DialogTrigger asChild>
      <button ref={trigger} type="button" className="goal-phase-trigger transition-colors"
        style={{ '--goal-phase-fill': total > 0 ? valid / total * 100 + '%' : '0%' } as CSSProperties}
        aria-label={phase.name + '，' + phaseStatuses[phase.status] + '，' + conditionProgress}
        aria-description={relations || undefined}
        title={phaseStatuses[phase.status] + ' · ' + conditionProgress}>
        <span>{phase.name}</span>
        {phase.status === 'CANCELLED' && <small>已取消</small>}
      </button>
    </DialogTrigger>
    <DialogContent className="goal-phase-dialog" overlayClassName="goal-phase-overlay"
      style={{ '--goal-phase-panel-top': panelTop === undefined ? undefined : panelTop + 'px' } as CSSProperties}
      aria-describedby={undefined} showCloseButton={false} onCloseAutoFocus={event => {
        event.preventDefault();
        const id = milestoneToOpen.current;
        milestoneToOpen.current = undefined;
        if (id) onViewMilestone(id);
        else trigger.current?.focus({ preventScroll: true });
      }}>
      {editing ? <GoalEditForm goalId={goalId} target={{ kind: 'phase', id: phase.phaseId }} data={phase}
        title="编辑阶段" leaveRef={editForm} onDismiss={exitEdit} onSaved={({ message }) => setEditNotice(message)} />
        : activeCondition ? <OutcomeEvidenceFlow key={activeCondition.conditionId} condition={activeCondition}
          phase={phase} leaveRef={evidenceLeave} onReturn={returnFromEvidence} onApplied={onApplied} />
          : <>
            <header className="goal-phase-heading">
              <DialogTitle>{phase.name}</DialogTitle>
              <DialogClose asChild><Button className="goal-detail-text-action" variant="ghost" size="sm" type="button">关闭</Button></DialogClose>
            </header>
            <p className="muted">{phaseStatuses[phase.status]}</p>
            {phase.description && <p>{phase.description}</p>}
            {editNotice && <p role="status" className="text-sm">{editNotice}</p>}
            <dl className="goal-phase-relations">
              <PhaseRelation label="前置阶段" phases={predecessor} />
              <PhaseRelation label="后续阶段" phases={successor} />
            </dl>
            <section>
              <h3>{total > 0 ? '退出条件 ' + valid + '/' + total : '退出条件'}</h3>
              {phase.exitConditions.length > 0
                ? <EvidenceConditions conditions={phase.exitConditions} milestones={milestones} onViewMilestone={viewMilestone}
                  onViewEvidence={setEvidenceConditionId} />
                : <p className="muted">还没有退出条件</p>}
            </section>
            <section>
              <h3>里程碑</h3>
              {linked.length > 0 ? <ul>{linked.map(item => <li key={item.milestoneId}>
                <Button className="goal-detail-text-action" variant="ghost" size="sm" type="button"
                  onClick={() => viewMilestone(item.milestoneId)}>{item.name}</Button>
              </li>)}</ul> : <p className="muted">无</p>}
            </section>
            <footer className="goal-phase-actions">
              {phase.allowedActions.includes('UPDATE_INFO') && <Button ref={editTrigger} type="button" variant="outline"
                onClick={() => { setEditNotice(undefined); setEditing(true); }}>编辑名称与说明</Button>}
              {(phase.allowedActions.includes('DELETE')
                || phase.blockedActions.some(action => action.action === 'DELETE' && action.reason !== 'GOAL_CANCELLED')) && <GoalDeletionDialog
                goalId={goalId} target={{ kind: 'phase', id: phase.phaseId, name: phase.name }} onDeleted={deleted => {
                  setOpen(false);
                  onDeleted(deleted);
                }} />}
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
