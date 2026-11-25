import { CircleCheck } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Badge } from '../../../components/reui/badge';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { useOutcomeEvidenceWrite } from '../api/outcome-evidence';
import type { Milestone, Phase } from '../types/goal';
import { useGoalMenuDialog, type GoalMenuDialog } from './GoalActionsMenu';
import { OutcomeEvidenceWriteFeedback } from './OutcomeEvidence';

export function MilestoneEvidenceActions({ milestone, phases, menu, onApplied }: {
  milestone: Milestone;
  phases: Phase[];
  menu?: GoalMenuDialog;
  onApplied?: (message: string) => void;
}) {
  const undo = milestone.allowedActions.includes('UNDO_ACHIEVEMENT');
  const allowed = milestone.allowedActions.includes('ACHIEVE') || undo;
  const missing = milestone.blockedActions.find(item => item.action === 'ACHIEVE' && item.reason === 'EVIDENCE_MISSING');
  if (!allowed && !missing) return null;
  if (missing) return <div className="goal-evidence-actions">
    <Button size="sm" type="button" disabled>确认达成</Button>
    <Badge variant="warning-light">{missing.missingCount} 条成果条件缺少证明</Badge>
  </div>;
  const action = undo ? '纠正达成' : '确认达成';
  const title = undo ? '纠正「' + milestone.name + '」的达成？' : '确认达成「' + milestone.name + '」？';
  const confirmation = <MilestoneConfirmation action={action} title={title} milestone={milestone} menu={menu}
    undo={undo}
    onApplied={() => onApplied?.(undo ? '已纠正「' + milestone.name + '」的达成' : '已确认「' + milestone.name + '」达成')}>
    {undo ? <p>状态回到未达成，保留已有成果证明与阶段历史。</p> : <>
      <p className="font-medium">成果条件</p>
      {milestone.conditions.length > 0
        ? <ul className="goal-evidence-acceptance">{milestone.conditions.map(condition =>
          <li key={condition.conditionId}><CircleCheck size={16} aria-hidden="true" />{condition.content}</li>)}</ul>
        : <p>请核对里程碑成果后确认。</p>}
    </>}
    {phases.map(phase => {
      const count = phase.exitConditions.filter(condition => condition.referencedMilestone?.id === milestone.milestoneId).length;
      const { valid, total } = phase.evidenceSummary;
      return count > 0 && <p key={phase.phaseId}>{phase.name} · 满足的退出条件 {valid}/{total} → {valid + (undo ? -count : count)}/{total}</p>;
    })}
  </MilestoneConfirmation>;
  return menu ? confirmation : <div className="goal-evidence-actions">{confirmation}</div>;
}

function MilestoneConfirmation({ action, title, milestone, menu, undo, onApplied, children }: {
  action: string;
  title: string;
  milestone: Milestone;
  menu?: GoalMenuDialog;
  undo: boolean;
  onApplied: () => void;
  children: ReactNode;
}) {
  const [version, setVersion] = useState<number>();
  const state = useOutcomeEvidenceWrite();
  function toggle(next: boolean) {
    if (state.pending) return;
    state.resetError();
    setVersion(next ? milestone.version : undefined);
    if (!next) menu?.close();
  }

  async function submit() {
    if (version === undefined) return;
    if (await state.run({ baseVersion: version }, headers =>
      state.api.achievement(milestone.milestoneId, version, undo ? 'undo-achievement' : 'achieve', headers))) {
      setVersion(undefined);
      menu?.close();
      onApplied();
    }
  }

  useGoalMenuDialog(menu, () => toggle(true));
  return <Dialog open={version !== undefined} onOpenChange={toggle}>
    {!menu && <DialogTrigger asChild><Button size="sm" type="button">{action}</Button></DialogTrigger>}
    <DialogContent className="ui-theme ui-dialog goal-evidence-dialog goal-evidence-confirm"
      overlayClassName="ui-dialog-scrim" showCloseButton={false}
      onCloseAutoFocus={event => {
        const trigger = menu?.trigger.current;
        if (trigger) {
          event.preventDefault();
          trigger.focus({ preventScroll: true });
        }
      }}>
      <header className="goal-evidence-title">
        <DialogTitle>{title}</DialogTitle>
        <Button className="goal-detail-text-action" variant="ghost" size="sm" aria-label="关闭" type="button"
          disabled={state.pending} onClick={() => toggle(false)}>关闭</Button>
      </header>
      <DialogDescription asChild><div className="goal-evidence-confirm-body">{children}</div></DialogDescription>
      <OutcomeEvidenceWriteFeedback write={state} />
      <footer className="goal-evidence-footer">
        <Button variant="outline" size="sm" disabled={state.pending} type="button" onClick={() => toggle(false)}>取消</Button>
        <Button size="sm" type="button" disabled={state.disconnected || state.pending || state.versionConflict || state.readRequired}
          onClick={() => void submit()}>{state.pending ? '正在提交…' : state.retry ? '按原请求重试' : action}</Button>
      </footer>
    </DialogContent>
  </Dialog>;
}
