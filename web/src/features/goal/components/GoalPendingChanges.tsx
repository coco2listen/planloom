import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { PendingChangeCard } from '../../pendingchange/components/PendingChangeCard';
import type { Milestone, Phase } from '../types/goal';
import { EvidenceConditions } from './OutcomeEvidence';
import { LifecycleImpactContent } from './GoalLifecycleActions';
import type { GoalPendingChange, RouteEditPreview } from '../types/pending-changes';

const labels = {
  MILESTONE_POSTPONE: '里程碑延期', ROUTE_CHANGE: '重大路线变更', PHASE_SWITCH: '阶段切换',
  GOAL_PAUSE: '暂停目标', GOAL_RESUME: '恢复目标', GOAL_CANCEL: '取消目标',
  MILESTONE_PAUSE: '暂停里程碑', MILESTONE_RESUME: '恢复里程碑', MILESTONE_CANCEL: '取消里程碑',
};

export function GoalPendingChanges({ changes, phases, milestones }: {
  changes: GoalPendingChange[];
  phases: Phase[];
  milestones: Milestone[];
}) {
  const [results, setResults] = useState<GoalPendingChange[]>([]);
  const terminal = results.filter(item => item.status !== 'PENDING');
  const shown = [...terminal, ...changes.filter(item => !terminal.some(result => result.pendingChangeId === item.pendingChangeId))];

  function onResult(result: GoalPendingChange) {
    setResults(items => result.status === 'PENDING' ? items
      : [...items.filter(item => item.status !== 'APPLIED' && item.pendingChangeId !== result.pendingChangeId), result]);
  }

  return shown.map(change => <PendingChangeCard key={change.pendingChangeId} change={change}
    label={labels[change.changeType]} appliedMessage={appliedMessage(change)} onResult={onResult}
    onDismiss={() => setResults(items => items.filter(item => item.pendingChangeId !== change.pendingChangeId))}>
    <GoalPendingChangeImpact change={change} phases={phases} milestones={milestones} />
  </PendingChangeCard>);
}

function appliedMessage(change: GoalPendingChange) {
  if (change.changeType !== 'MILESTONE_POSTPONE') return '已执行：' + labels[change.changeType];
  const { milestone, toDate } = change.milestonePostpone;
  return <span>已执行：里程碑「{milestone.name}」{toDate ? <>预计时间改为 {dateLabel(toDate)}</> : '已清空预计时间'}</span>;
}

function GoalPendingChangeImpact({ change, phases, milestones }: {
  change: GoalPendingChange;
  phases: Phase[];
  milestones: Milestone[];
}) {
  switch (change.changeType) {
    case 'GOAL_PAUSE': return <LifecycleImpactContent data={change.goalPause} action="PAUSE" />;
    case 'GOAL_RESUME': return <LifecycleImpactContent data={change.goalResume} action="RESUME" />;
    case 'GOAL_CANCEL': return <LifecycleImpactContent data={change.goalCancel} action="CANCEL" />;
    case 'MILESTONE_PAUSE': return <LifecycleImpactContent data={change.milestonePause} action="PAUSE" />;
    case 'MILESTONE_RESUME': return <LifecycleImpactContent data={change.milestoneResume} action="RESUME" />;
    case 'MILESTONE_CANCEL': return <LifecycleImpactContent data={change.milestoneCancel} action="CANCEL" />;
    case 'MILESTONE_POSTPONE': {
      const { milestone, fromDate, toDate, linkedTaskCount } = change.milestonePostpone;
      return <>
        <div className="goal-pending-value">
          <strong>里程碑「{milestone.name ?? '已删除的里程碑'}」预计时间</strong>
          <div><span className="goal-pending-before">变更前 <b>{dateLabel(fromDate)}</b></span>
            <ArrowRight size={15} aria-hidden="true" />
            <span className="goal-pending-after">变更后 <b>{toDate ? dateLabel(toDate) : '清空预计日期'}</b></span>
          </div>
        </div>
        <p className="muted">关联影响：关联任务 {linkedTaskCount} 个，不改变任务状态和已有计划</p>
      </>;
    }
    case 'PHASE_SWITCH': {
      const { complete, start } = change.phaseSwitch;
      return <div className="goal-pending-impact">
        {complete.length > 0 && <div><strong>完成阶段</strong><ul>
          {complete.map(item => {
            const phase = phases.find(phase => phase.phaseId === item.phase.id);
            return <li key={item.phase.id}>{phase?.name ?? item.phase.name ?? '已删除的阶段'}
              {phase && <EvidenceConditions conditions={phase.exitConditions} milestones={milestones} readOnly />}
            </li>;
          })}
        </ul></div>}
        {start.length > 0 && <p><strong>启动阶段</strong> · {start.map(phase => phase.name).join('、')}</p>}
      </div>;
    }
    case 'ROUTE_CHANGE': {
      const { edits, successorImpacts, affectedTaskCount, resultingRoute } = change.routeChange;
      return <div className="goal-pending-impact">
        <ul>{edits.map((edit, index) => <li key={index}>{routeEditText(edit)}</li>)}</ul>
        {successorImpacts.map(impact => <p key={impact.phase.id}>{impact.phase.name}
          {' · 跳过 '}{impact.unblockedBy.map(item => item.name).join('、')}
          {impact.stillWaitingFor.length > 0 && ' · 仍等待 ' + impact.stillWaitingFor.map(item => item.name).join('、')}
        </p>)}
        <p className="muted">关联影响 · {affectedTaskCount} 个任务</p>
        <details><summary>变更后的阶段路线</summary><ul>{resultingRoute.map(phase =>
          <li key={phase.phase.id}>{phase.phase.name}{phase.predecessors.length > 0 &&
            ' · 前驱 ' + phase.predecessors.map(previous => previous.name).join('、')}</li>)}</ul></details>
      </div>;
    }
  }
}

function dateLabel(date: string) {
  const [year, month, day] = date.split('-');
  return <time dateTime={date} title={date} aria-label={year + '年' + Number(month) + '月' + Number(day) + '日'}>
    {Number(month)}月{Number(day)}日
  </time>;
}

function routeEditText(edit: RouteEditPreview) {
  switch (edit.kind) {
    case 'ADD_PHASE': return '新增阶段 · ' + edit.newPhaseName;
    case 'CANCEL_PHASE': return '取消并跳过阶段 · ' + edit.phase?.name;
    case 'ADD_PRECEDENCE': return '新增先后关系 · ' + edit.predecessor?.name + ' → ' + edit.successor?.name;
    case 'REMOVE_PRECEDENCE': return '移除先后关系 · ' + edit.predecessor?.name + ' → ' + edit.successor?.name;
    case 'MOVE_MILESTONE': return '移动里程碑 · ' + edit.milestone?.name + ' · '
      + (edit.fromPhase?.name ?? '未归入阶段') + ' → ' + (edit.toPhase?.name ?? '未归入阶段');
    case 'REPLACE_PHASE_EXIT_CONDITIONS':
    case 'REPLACE_MILESTONE_CONDITIONS': {
      const name = edit.phase?.name ?? edit.milestone?.name;
      const before = edit.conditionsBefore.map(item => item.content).join('、') || '无';
      const after = edit.conditionsAfter.map(item => item.content).join('、') || '无';
      return '替换条件 · ' + name + ' · ' + before + ' → ' + after;
    }
  }
}
