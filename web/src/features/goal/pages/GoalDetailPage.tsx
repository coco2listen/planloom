import { Link } from '@tanstack/react-router';
import { CalendarDays, ChevronRight, X } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { StickySidebar } from '../../../components/common/StickySidebar';
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { useGoalDetail } from '../api/goals';
import {
  goalStatuses, milestoneStatuses, phaseStatuses, priorities, type GoalDetail, type Milestone, type OutcomeCondition, type Phase,
} from '../types/goal';
import { deadlineHint, investment } from './goal-display';
import { readGoalListView } from './goal-list-state';
import { GoalProgressBar, GoalStatusBadge } from './GoalListPage';
import './goal.css';

export function GoalDetailPage({ goalId }: { goalId: string }) {
  const detail = useGoalDetail(goalId);
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [goalId]);
  const previous = readGoalListView();
  const returnSearch = previous?.selected === goalId ? previous.search : {};
  if (!detail.data) {
    return <main className="page-frame goal-page">
      <Link to="/goals" search={returnSearch} resetScroll={false}>目标</Link>
      {detail.error ? <Feedback error={detail.error} retry={() => void detail.refetch()} /> : <p role="status">正在读取目标…</p>}
    </main>;
  }
  const { goal, phases, milestones } = detail.data;

  return <main className="page-frame goal-page goal-detail-page">
    <nav aria-label="当前位置" className="goal-breadcrumb">
      <Link to="/goals" search={returnSearch} resetScroll={false}>目标</Link><span aria-hidden="true">/</span><span>{goal.name}</span>
    </nav>
    {detail.error && <Feedback error={detail.error} retry={() => void detail.refetch()} />}
    <header className="goal-detail-heading">
      <div className="goal-title-row">
        <h1 className="page-title">{goal.name}</h1>
        <GoalStatusBadge status={goal.status}>{goalStatuses[goal.status]}</GoalStatusBadge>
        {goal.archivedAt && <GoalStatusBadge status="CANCELLED">已归档</GoalStatusBadge>}
      </div>
      <div className="goal-detail-meta">
        <span className="goal-priority-pill">优先级 {priorities[goal.priority]}</span>
        <span className="goal-deadline-meta"><CalendarDays size={15} aria-hidden="true" />截止 {goal.deadlineDate ?? '未设置'}</span>
        {goal.deadlineHint && <span className={goal.deadlineHint.kind === 'OVERDUE' ? 'goal-overdue' : 'muted'}>
          {deadlineHint(goal.deadlineHint)}
        </span>}
      </div>
    </header>
    <div className="goal-detail-grid">
      <div className="goal-detail-main" aria-label="目标路线">
        {milestones.length > 0 && <Milestones phases={phases} milestones={milestones} />}
        <section className="goal-section panel">
          <h2>阶段路线</h2>
          {phases.length === 0
            ? <p className="muted goal-empty-section">还没有阶段路线</p>
            : <div className="goal-phase-list">{phases.map(phase =>
              <PhaseDetails key={phase.phaseId} phase={phase} phases={phases} milestones={milestones} />)}</div>}
        </section>
        {milestones.length === 0 && <Milestones phases={phases} milestones={milestones} />}
      </div>
      <StickySidebar className="goal-detail-sidebar" label="目标进度、属性与变更历史">
        <GoalProgress progress={detail.data.progress} />
        <GoalAttributes data={goal} />
        <section className="goal-section panel">
          <h2>变更历史</h2>
          {detail.data.recentHistory.length === 0 && <p className="muted">暂无变更历史</p>}
          {detail.data.recentHistory.map(entry => <div className="goal-history-entry" key={entry.operationId}>
            <p className="muted">
              {new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(entry.occurredAt))}
              {' · '}{entry.channel === 'MCP' ? 'AI 经 MCP' : entry.channel}
            </p>
            <p>{entry.operationType === 'CREATE_GOAL' ? `创建目标「${entry.subject.name}」` : `更新目标「${entry.subject.name}」`}</p>
          </div>)}
        </section>
      </StickySidebar>
    </div>
  </main>;
}

function GoalProgress({ progress }: { progress: GoalDetail['progress'] }) {
  const { phaseCounts: phases, milestoneCounts: milestones, tasks } = progress;
  const milestoneTotal = milestones.achieved + milestones.paused + milestones.notAchieved;
  const phaseTotal = phases.notStarted + phases.inProgress + phases.completed + phases.cancelled;
  const phaseText = [
    [phases.completed, '已完成'], [phases.inProgress, '进行中'], [phases.notStarted, '未开始'], [phases.cancelled, '已取消'],
  ].filter(([value]) => value !== 0).map(([value, label]) => label + ' ' + value).join(' · ');
  return <section className="goal-section panel">
    <h2>进度</h2>
    <dl className="goal-progress">
      {phaseTotal + milestoneTotal + tasks.total === 0
        ? <div><dd className="muted">阶段 0 · 里程碑 0 · 关联任务 0</dd></div>
        : <>
          <div><dt>阶段</dt><dd>{phaseText || '0'}</dd></div>
          <div><dt>里程碑</dt><dd>{milestones.achieved} / 共 {milestoneTotal} · 已达成
            <GoalProgressBar done={milestones.achieved} total={milestoneTotal} />
          </dd></div>
          <div><dt>关联任务</dt><dd>{tasks.done} / {tasks.total} 项已完成</dd></div>
        </>}
      <div className="goal-investment-pair">
        <div><dt>累计投入</dt><dd>{investment(progress.totalInvestmentSeconds)}</dd></div>
        <div><dt>本月</dt><dd>{investment(progress.monthInvestmentSeconds)}</dd></div>
      </div>
    </dl>
  </section>;
}

function GoalAttributes({ data }: { data: GoalDetail['goal'] }) {
  const [expanded, setExpanded] = useState(false);
  return <section className="goal-section panel">
    <h2>目标属性</h2>
    <dl className="goal-attributes">
      <Attribute label="说明" value={data.description} />
      <Attribute label="期望成果" value={data.expectedOutcome} />
      <Attribute label="完成标准" value={data.completionCriteria} />
      {expanded && <>
        <Attribute label="现有基础" value={data.currentLevel} />
        <Attribute label="资源限制" value={data.resourceLimits} />
        <Attribute label="优先级" value={priorities[data.priority]} />
        <Attribute label="截止日期" value={data.deadlineDate} />
      </>}
    </dl>
    {(data.currentLevel || data.resourceLimits) &&
      <button className="goal-plain-button goal-attribute-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? '收起属性' : '查看全部属性'}
      </button>}
  </section>;
}

function Attribute({ label, value }: { label: string; value: string | null }) {
  return <div><dt>{label}</dt><dd className={value ? undefined : 'muted'}>{value || '未填写'}</dd></div>;
}

function Milestones({ phases, milestones }: { phases: Phase[]; milestones: Milestone[] }) {
  return <section className="goal-section panel">
    <h2>里程碑</h2>
    {milestones.length === 0 && <p className="muted goal-empty-section">还没有里程碑</p>}
    {milestones.map((milestone, index) => <details key={milestone.milestoneId} className="goal-milestone" open={index === 0 || undefined}>
      <summary>
        <div className="goal-node-heading">
          <strong>{milestone.name}</strong>
          <GoalStatusBadge status={milestone.status}>{milestoneStatuses[milestone.status]}</GoalStatusBadge>
        </div>
        <small className="muted">
          {phases.find(phase => phase.phaseId === milestone.phaseId)?.name ?? '未归入阶段'}
          {milestone.expectedDate && ' · 预计 ' + milestone.expectedDate}
        </small>
        <small className="muted">成果条件 {milestone.evidenceSummary.withEvidence}/{milestone.evidenceSummary.total} 条已有证明</small>
      </summary>
      {milestone.description && <p>{milestone.description}</p>}
      <Conditions conditions={milestone.conditions} />
      {milestone.evidenceProblem && <p className="goal-overdue">有成果证明已失效</p>}
      {milestone.evidenceModifiedAfterAchievement && <p className="muted">证明在达成后有修改</p>}
    </details>)}
  </section>;
}

function Conditions({ conditions }: { conditions: OutcomeCondition[] }) {
  if (conditions.length === 0) return null;
  return <ul className="goal-conditions">
    {conditions.map(condition => <li key={condition.conditionId}>
      <div>{condition.content}</div>
      <small className="muted">{condition.referencedMilestone ? '里程碑：' + condition.referencedMilestone.name
        : condition.evidence?.task ? '已完成任务：' + condition.evidence.task.name
          : condition.evidence?.content || '缺少成果证明'}</small>
    </li>)}
  </ul>;
}

function PhaseDetails({ phase, phases, milestones }: { phase: Phase; phases: Phase[]; milestones: Milestone[] }) {
  function names(ids: string[]) {
    return ids.map(id => phases.find(item => item.phaseId === id)).filter(item => item !== undefined)
      .map(item => item.name + '（' + phaseStatuses[item.status] + '）');
  }

  const trigger = useRef<HTMLButtonElement>(null);
  const previous = names(phase.predecessorPhaseIds);
  const next = names(phase.successorPhaseIds);
  const linked = milestones.filter(milestone => phase.milestoneIds.includes(milestone.milestoneId));
  return <Dialog>
    <DialogTrigger asChild>
      <button ref={trigger} type="button" className="goal-phase-trigger">
        <span className="goal-node-heading"><strong>{phase.name}</strong><GoalStatusBadge status={phase.status}>{phaseStatuses[phase.status]}</GoalStatusBadge></span>
        <small className="muted">退出条件 {phase.evidenceSummary.withEvidence}/{phase.evidenceSummary.total} 条已有证明</small>
        <ChevronRight className="goal-phase-chevron" size={16} aria-hidden="true" />
      </button>
    </DialogTrigger>
    <DialogContent className="goal-phase-dialog" aria-describedby={undefined} showCloseButton={false}
      onCloseAutoFocus={event => {
        event.preventDefault();
        trigger.current?.focus({ preventScroll: true });
      }}>
      <div className="goal-title-row">
        <DialogTitle>{phase.name}</DialogTitle><GoalStatusBadge status={phase.status}>{phaseStatuses[phase.status]}</GoalStatusBadge>
        <DialogClose className="goal-plain-button goal-phase-close" aria-label="关闭"><X size={17} /></DialogClose>
      </div>
      {phase.description && <p>{phase.description}</p>}
      <section><h3>前驱阶段</h3><p>{previous.join('、') || '无'}</p></section>
      <section><h3>后继阶段</h3><p>{next.join('、') || '无'}</p></section>
      <section>
        <h3>退出条件</h3>
        {phase.exitConditions.length > 0 ? <Conditions conditions={phase.exitConditions} /> : <p className="muted">还没有退出条件</p>}
      </section>
      <section>
        <h3>归入本阶段的里程碑</h3>
        {linked.length > 0 ? <ul>{linked.map(item => <li className="goal-node-heading" key={item.milestoneId}>
          {item.name}<GoalStatusBadge status={item.status}>{milestoneStatuses[item.status]}</GoalStatusBadge>
        </li>)}</ul> : <p className="muted">无</p>}
      </section>
    </DialogContent>
  </Dialog>;
}
