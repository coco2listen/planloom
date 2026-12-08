import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { Link, useLocation, useNavigate, useRouter } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { DeletionNoticeContext, DesignToast, useDesignToast } from '../../../components/common/DesignFeedback';
import { Calendar, ChevronLeft, Clock, FileText, Layers, Sparkles } from 'lucide-react';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Skeleton } from '../../../components/ui/skeleton';
import { ProblemError } from '../../../lib/http';
import { goalPrecedenceMessage, TaskDependencyLockIcon } from '../../task/components/TaskDependencyLock';
import { statsQueryKey } from '../../stats/api/stats';
import { useGoalDetail } from '../api/goals';
import { GoalEditDialog } from '../components/GoalEditDialog';
import { GoalActionsMenu } from '../components/GoalActionsMenu';
import { goalLifecycleMenuEntries } from '../components/GoalLifecycleActions';
import { ResourceDeletionDialog } from '../../../components/common/ResourceDeletionDialog';
import { GoalSummary } from '../components/GoalSummary';
import { GoalTasks } from '../components/GoalTasks';
import { goalNatures, goalStatuses, type GoalDetail, type GoalList } from '../types/goal';
import { dateLabel, investment } from './goal-display';
import { readGoalListView } from './goal-list-state';
import './goal-detail.css';

const priorityShort: Record<GoalDetail['goal']['priority'], string> = { HIGH: '高优', MEDIUM: '中优', LOW: '低优' };
const priorityClass: Record<GoalDetail['goal']['priority'], string> = { HIGH: 'bg-[#fdecec] text-[#a62b22]', MEDIUM: 'bg-[#f6efe0] text-[#825814]', LOW: 'bg-[#eff1f0] text-[#55625f]' };
const chip = 'inline-flex h-6 items-center gap-1 rounded-full bg-[#f1efea] px-2.5 text-xs font-medium text-[#3d4046]';
const pageShell = 'page-frame goal-page ui-theme mx-auto grid max-w-[1184px] gap-5 px-8 max-xl:px-6 pt-5 pb-14 max-md:px-4 max-md:pt-4 max-md:pb-[calc(84px+env(safe-area-inset-bottom,0px))] [--color-primary:#6f5a8c] [--color-ring:#6f5a8c]';
const ringC = 2 * Math.PI * 11;

export function GoalDetailPage({ goalId }: { goalId: string }) {
  const detail = useGoalDetail(goalId), cache = useQueryClient(), navigate = useNavigate(), router = useRouter();
  const locationKey = useLocation({ select: l => l.state.__TSR_key }), announceDeletion = useContext(DeletionNoticeContext);
  const { toast, showToast, dismissToast } = useDesignToast();
  const [activeTab, setActiveTab] = useState<'tasks' | 'brief'>('tasks');
  const [selectedPhaseId, setSelectedPhaseId] = useState('ALL');
  const [showSkeleton, setShowSkeleton] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => { window.scrollTo(0, 0); setSelectedPhaseId('ALL'); setActiveTab('tasks'); }, [goalId]);
  useEffect(() => {
    if (detail.data || detail.error) { setShowSkeleton(false); return; }
    const t = window.setTimeout(() => setShowSkeleton(true), 300);
    return () => window.clearTimeout(t);
  }, [detail.data, detail.error]);

  const previous = readGoalListView(), returnSearch = previous?.selected === goalId ? previous.search : {};
  const notFound = detail.error instanceof ProblemError && detail.error.status === 404;

  async function onGoalDeleted(name: string) {
    cache.setQueriesData<GoalList>({ queryKey: ['goals', 'list'] }, list =>
      list?.items.some(i => i.goalId === goalId) ? { items: list.items.filter(i => i.goalId !== goalId), total: list.total - 1 } : list);
    if (router.history.location.state.__TSR_key === locationKey) {
      await navigate({ to: '/goals', search: returnSearch, replace: true, resetScroll: false, state: { deletedGoal: { id: goalId, name } } });
    } else announceDeletion(`已删除目标「${name}」`);
    void cache.invalidateQueries({ queryKey: statsQueryKey });
    for (const key of ['goals', 'tasks', 'rules', 'decisions', 'app-shell']) void cache.invalidateQueries({ queryKey: [key] });
  }

  function onRouteDeleted(name: string) {
    announceDeletion(`已删除阶段「${name}」`);
    setSelectedPhaseId('ALL');
    void cache.invalidateQueries({ queryKey: ['decisions'] });
    void cache.invalidateQueries({ queryKey: ['goals'] }).then(() => {
      if (router.history.location.state.__TSR_key === locationKey && document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
    });
  }

  const breadcrumb = (
    <nav aria-label="当前位置">
      <Link to="/goals" search={returnSearch} resetScroll={false} aria-label="返回目标列表" className="inline-flex items-center gap-1 text-[13px] font-medium text-[#5e6e6a] no-underline hover:text-[#4e3b65]">
        <ChevronLeft size={14} aria-hidden="true" />目标列表
      </Link>
    </nav>
  );

  if (!detail.data || notFound) {
    return (
      <main className={pageShell} aria-busy={detail.isFetching}>
        <title>{notFound ? '未找到目标 · Planloom' : '目标 · Planloom'}</title>
        {breadcrumb}
        <ConnectionReadStatus time={detail.dataUpdatedAt} />
        {notFound ? (
          <section className="grid justify-items-start gap-3 rounded-[14px] border border-[#e5e8e7] bg-white p-6">
            <h1 className="page-title">未找到目标</h1>
            <Button variant="outline" type="button" disabled={detail.isFetching} onClick={() => void detail.refetch()}>{detail.isFetching ? '正在读取…' : '重新读取'}</Button>
          </section>
        ) : detail.error ? <Feedback error={detail.error} retry={() => void detail.refetch()} /> : (
          <div className="grid gap-4">
            <p role="status" className="sr-only">正在读取目标…</p>
            {showSkeleton && <><Skeleton className="h-8 w-64" /><Skeleton className="h-6 w-96 max-w-full" /><Skeleton className="h-24 w-full" />
              <div className="grid grid-cols-2 max-md:grid-cols-1 gap-3"><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /></div></>}
          </div>
        )}
      </main>
    );
  }

  const { goal, phases, progress } = detail.data;
  const menuEntries = goalLifecycleMenuEntries(goalId, goal.name, goal.allowedActions, message => showToast({ kind: 'success', message }));
  if (goal.allowedActions.includes('DELETE')) {
    menuEntries.push({
      id: 'DELETE', label: '删除目标', destructive: true,
      render: menu => <ResourceDeletionDialog target={{ kind: 'goal', id: goalId, name: goal.name }} control={{ open: menu.active, close: menu.close, trigger: menu.trigger }} onDeleted={() => void onGoalDeleted(goal.name)} />,
    });
  }
  const canUpdate = goal.allowedActions.includes('UPDATE'), { total: totalTasks, done: doneTasks } = progress.tasks;
  const pct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
  const hasBrief = Boolean([goal.description, goal.expectedOutcome, goal.completionCriteria, goal.progressNote, goal.currentLevel, goal.resourceLimits].some(v => v?.trim()));
  const extraAttrs = ([['当前水平', goal.currentLevel], ['资源限制', goal.resourceLimits]] as const).filter(([, v]) => v?.trim());

  return (
    <main className={pageShell} data-goal-status={goal.status}>
      <title>{`${goal.name} · 目标 · Planloom`}</title>
      {breadcrumb}
      <ConnectionReadStatus time={detail.dataUpdatedAt} />
      {detail.error && <Feedback error={detail.error} retry={() => void detail.refetch()} />}

      <header className="grid gap-3 rounded-[16px] border border-[#e5e8e7] bg-white px-6 py-5 max-md:p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
            <h1 className="m-0 break-anywhere text-[22px] font-semibold leading-[1.3] text-[#1f2124]" ref={heading} tabIndex={-1}>{goal.name}</h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d8cbec] bg-[#f7f3fc] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#4e3b65]"
              aria-label={`总进度 ${pct}%，已完成 ${doneTasks} / ${totalTasks} 项任务`} title={`已完成 ${doneTasks}/${totalTasks} 项任务`}>
              <svg width="20" height="20" viewBox="0 0 28 28" aria-hidden="true">
                <circle className="stroke-[#e6dff2]" cx="14" cy="14" r="11" fill="none" strokeWidth="3" />
                <circle className="stroke-[#6f5a8c] transition-[stroke-dashoffset] duration-300" cx="14" cy="14" r="11" fill="none" strokeWidth="3"
                  strokeDasharray={ringC} strokeDashoffset={ringC * (1 - pct / 100)} transform="rotate(-90 14 14)" />
              </svg><span>{pct}%</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            {canUpdate && <GoalEditDialog title="编辑目标属性" triggerText="编辑属性" triggerAriaLabel="编辑目标属性" triggerClassName="goal-edit-prominent-btn" target={{ kind: 'goal', id: goal.goalId }} data={goal} />}
            <GoalActionsMenu key={goalId} label="目标更多操作" entries={menuEntries} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#5e6e6a]" aria-label="目标核心属性">
          <span className={chip}>{goalStatuses[goal.status]}</span>
          <span className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold ${priorityClass[goal.priority]}`} aria-label={`优先级：${priorityShort[goal.priority]}`}>{priorityShort[goal.priority]}</span>
          {goal.nature && <span className={chip}>{goalNatures[goal.nature]}</span>}
          {goal.recentFocus && <span className="inline-flex h-6 items-center gap-1 rounded-full bg-[#ece5fa] px-2.5 text-xs font-semibold text-[#4e3b65]"><Sparkles size={11} aria-hidden="true" />近期重点</span>}
          {goal.archivedAt && <span className={chip}>已归档</span>}
          <span className="mx-1 h-3.5 w-px bg-[#dce2df]" aria-hidden="true" />
          <span className="inline-flex items-center gap-1 tabular-nums"><Calendar size={13} aria-hidden="true" /><span>{goal.deadlineDate ? dateLabel(goal.deadlineDate) : '无截止日期'}</span></span>
          <span className="inline-flex items-center gap-1 tabular-nums"><Clock size={13} aria-hidden="true" />
            <span>累计投入 {investment(progress.totalInvestmentSeconds)}{progress.monthInvestmentSeconds != null ? ` · 本月 ${investment(progress.monthInvestmentSeconds)}` : ''}</span>
          </span>
        </div>
        {goal.predecessorGoals?.length > 0 && <div className="flex flex-wrap gap-x-2 text-sm">
          <span>前置目标</span>
          {goal.predecessorGoals.map(item => <Link key={item.id} to="/goals/$goalId" params={{ goalId: item.id }}
            className="font-medium text-primary">{item.name}</Link>)}
        </div>}
        {goal.successorGoals?.length > 0 && <div className="flex flex-wrap gap-x-2 text-sm">
          <span>后续目标</span>
          {goal.successorGoals.map(item => <Link key={item.id} to="/goals/$goalId" params={{ goalId: item.id }}
            className="font-medium text-primary">{item.name}</Link>)}
        </div>}
        {goal.dependencyLocked && <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <TaskDependencyLockIcon />
          {goalPrecedenceMessage(goal.unmetPredecessorGoals) ?? '所有待办任务均处于依赖锁定'}
        </p>}
        {goal.blockedActions.some(a => a.reason === 'HAS_TASKS') && <p className="muted text-sm">移走或删除所属任务后可删除此目标。</p>}
      </header>

      <div className="flex items-center">
        <div className="inline-flex items-center gap-1 rounded-full border border-[#e5e8e7] bg-[#f1efea] p-[3px]" role="tablist" aria-label="目标视图切换">
          {([['tasks', Layers, '阶段与任务', `${doneTasks}/${totalTasks}`], ['brief', FileText, '目标说明与完成标准', undefined]] as const).map(([tab, Icon, label, count]) => (
            <button key={tab} type="button" role="tab" id={`gd-tab-${tab}`} aria-selected={activeTab === tab} aria-controls={`gd-panel-${tab}`}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13px] transition-colors ${activeTab === tab ? 'bg-white font-semibold text-[#4e3b65] shadow-xs' : 'font-medium text-[#5e6e6a] hover:text-[#1f2124]'}`}
              onClick={() => setActiveTab(tab)}>
              <Icon size={14} aria-hidden="true" /><span>{label}</span>
              {count && <span className="rounded-full bg-[#ece5fa] px-1.5 text-[11px] font-semibold tabular-nums text-[#4e3b65]">{count}</span>}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'tasks' ? (
        <div id="gd-panel-tasks" role="tabpanel" aria-labelledby="gd-tab-tasks" className="min-w-0">
          <GoalTasks goalId={goalId} phases={phases} progress={progress} canCreatePhase={canUpdate} selectedPhaseId={selectedPhaseId} onSelectPhase={setSelectedPhaseId} onPhaseDeleted={onRouteDeleted} />
        </div>
      ) : (
        <div id="gd-panel-brief" role="tabpanel" aria-labelledby="gd-tab-brief" className="min-w-0">
          <section className="grid gap-4" aria-label="目标说明与约束">
            <GoalSummary goal={goal} />
            {extraAttrs.length > 0 && (
              <section className="rounded-[14px] border border-[#e5e8e7] bg-white p-5" aria-label="当前水平与资源限制">
                <dl className="m-0 grid gap-4">{extraAttrs.map(([label, val]) => (
                  <div key={label} className="grid gap-1">
                    <dt className="text-xs font-semibold text-[#5e6e6a]">{label}</dt>
                    <dd className="m-0 grid gap-1.5 text-sm leading-relaxed text-[#1f2124]">{val!.trim().split(/\r?\n[^\S\r\n]*\r?\n/).map((p, i) => <p key={i}>{p}</p>)}</dd>
                  </div>
                ))}</dl>
              </section>
            )}
            {!hasBrief && <div className="rounded-[14px] border border-dashed border-[#d0d7d4] bg-white p-6 text-sm"><p className="muted">暂未填写目标说明或完成标准，可点击右上角「编辑属性」补充。</p></div>}
          </section>
        </div>
      )}
      <DesignToast toast={toast} dismiss={dismissToast} />
    </main>
  );
}
