import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { Link, useLocation, useNavigate, useRouter } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { DeletionNoticeContext, DesignToast, useDesignToast } from '../../../components/common/DesignFeedback';
import { ChevronLeft } from 'lucide-react';
import { useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { StickySidebar } from '../../../components/common/StickySidebar';
import { Button } from '../../../components/ui/button';
import { Skeleton } from '../../../components/ui/skeleton';
import { ProblemError } from '../../../lib/http';
import { statsQueryKey } from '../../stats/api/stats';
import { useGoalDetail } from '../api/goals';
import { GoalEditDialog } from '../components/GoalEditDialog';
import { GoalActionsMenu } from '../components/GoalActionsMenu';
import { PhaseRoute } from '../components/PhaseRoute';
import { GoalPhasePanel } from '../components/GoalPhasePanel';
import { goalLifecycleMenuEntries } from '../components/GoalLifecycleActions';
import { ResourceDeletionDialog } from '../../../components/common/ResourceDeletionDialog';
import { GoalInvestment } from '../components/GoalInvestment';
import { GoalSummary } from '../components/GoalSummary';
import { GoalTasks } from '../components/GoalTasks';
import {
  goalNatures, goalStatuses, priorities, type GoalDetail, type GoalList,
} from '../types/goal';
import { readGoalListView } from './goal-list-state';
import './goal.css';
import './goal-detail.css';


export function GoalDetailPage({ goalId }: { goalId: string }) {
  const detail = useGoalDetail(goalId);
  const cache = useQueryClient();
  const navigate = useNavigate();
  const router = useRouter();
  const locationKey = useLocation({ select: location => location.state.__TSR_key });
  const announceDeletion = useContext(DeletionNoticeContext);
  const { toast, showToast, dismissToast } = useDesignToast();

  function onLifecycleApplied(message: string) {
    showToast({ kind: 'success', message });
  }

  async function onGoalDeleted(name: string) {
    cache.setQueriesData<GoalList>({ queryKey: ['goals', 'list'] }, list => {
      if (!list?.items.some(item => item.goalId === goalId)) return list;
      return { items: list.items.filter(item => item.goalId !== goalId), total: list.total - 1 };
    });
    if (router.history.location.state.__TSR_key === locationKey) {
      await navigate({ to: '/goals', search: returnSearch, replace: true, resetScroll: false,
        state: { deletedGoal: { id: goalId, name } } });
    } else {
      announceDeletion('已删除目标「' + name + '」');
    }
    void cache.invalidateQueries({ queryKey: statsQueryKey });
    for (const key of ['goals', 'tasks', 'rules', 'decisions', 'app-shell']) {
      void cache.invalidateQueries({ queryKey: [key] });
    }
  }
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [goalId]);
  const heading = useRef<HTMLHeadingElement>(null);
  const sidebar = useRef<HTMLDivElement>(null);
  function onRouteDeleted(name: string) {
    announceDeletion('已删除阶段「' + name + '」');
    void cache.invalidateQueries({ queryKey: ['decisions'] });
    void cache.invalidateQueries({ queryKey: ['goals'] }).then(() => {
      if (router.history.location.state.__TSR_key === locationKey && document.activeElement === document.body) {
        heading.current?.focus({ preventScroll: true });
      }
    });
  }
  const previous = readGoalListView();
  const returnSearch = previous?.selected === goalId ? previous.search : {};
  const notFound = detail.error instanceof ProblemError && detail.error.status === 404;
  if (!detail.data || notFound) {
    return <main className="page-frame goal-page goal-detail-page" aria-busy={detail.isFetching}>
      <title>{notFound ? '未找到目标 · Planloom' : '目标 · Planloom'}</title>
      <nav aria-label="当前位置" className="goal-breadcrumb">
        <Link to="/goals" search={returnSearch} resetScroll={false} aria-label="返回目标列表">
          <ChevronLeft size={14} aria-hidden="true" />目标
        </Link>
      </nav>
      <ConnectionReadStatus time={detail.dataUpdatedAt} />
      {notFound ? <section className="goal-detail-not-found">
        <h1 className="page-title">未找到目标</h1>
        <Button variant="outline" type="button" disabled={detail.isFetching}
          onClick={() => void detail.refetch()}>{detail.isFetching ? '正在读取…' : '重新读取'}</Button>
      </section> : detail.error ? <Feedback error={detail.error} retry={() => void detail.refetch()} /> : <GoalDetailLoading />}
    </main>;
  }
  const { goal, phases, progress } = detail.data;
  const goalTarget = { kind: 'goal' as const, id: goalId, name: goal.name };
  const menuEntries = goalLifecycleMenuEntries(goalId, goal.name, goal.allowedActions, onLifecycleApplied);
  if (goal.allowedActions.includes('DELETE')) {
    menuEntries.push({ id: 'DELETE', label: '删除目标', render: menu =>
      <ResourceDeletionDialog target={goalTarget} control={{ open: menu.active, close: menu.close, trigger: menu.trigger }} onDeleted={() => void onGoalDeleted(goal.name)} /> });
  }
  return <main className="page-frame goal-page goal-detail-page" data-goal-status={goal.status}>
    <title>{`${goal.name} · 目标 · Planloom`}</title>
    <nav aria-label="当前位置" className="goal-breadcrumb">
      <Link to="/goals" search={returnSearch} resetScroll={false} aria-label="返回目标列表">
        <ChevronLeft size={14} aria-hidden="true" />目标列表
      </Link>
    </nav>
    <ConnectionReadStatus time={detail.dataUpdatedAt} />
    {detail.error && <Feedback error={detail.error} retry={() => void detail.refetch()} />}
    <header className="goal-detail-heading">
      <div className="goal-lifecycle-heading">
        <div className="goal-title-row">
          <h1 className="page-title" ref={heading} tabIndex={-1}>{goal.name}</h1>
          <div className="goal-detail-meta">
            <span className="goal-detail-label" data-kind="status">{goalStatuses[goal.status]}</span>
            {goal.archivedAt && <span className="goal-detail-label">已归档</span>}
            <span className="goal-detail-label" data-kind="priority" data-priority={goal.priority}>{priorities[goal.priority]}优先级</span>
            {goal.nature && <span className="goal-detail-label">{goalNatures[goal.nature]}</span>}
            {goal.recentFocus && <span className="goal-detail-label">近期重点</span>}
          </div>
        </div>
        <GoalActionsMenu key={goalId} label="目标更多操作" entries={menuEntries} />
      </div>
      {goal.blockedActions.some(action => action.reason === 'HAS_TASKS') && <p className="muted text-sm">移走或删除所属任务后可删除此目标。</p>}
    </header>
    <div className="goal-detail-grid">
      <div className="goal-detail-main">
        <GoalSummary goal={goal} />
        <section className="goal-route-section" aria-label="阶段路线">
          <header className="goal-route-heading ui-theme">
            <h2>阶段路线</h2>
            {goal.allowedActions.includes('UPDATE') && <GoalEditDialog title="新建阶段" triggerText="新建阶段"
              target={{ kind: 'new-phase', id: goalId }} data={undefined} />}
          </header>
          <p className="muted text-sm">阶段完成 {progress.phaseCounts.completed} / {phases.length - progress.phaseCounts.cancelled}
            {' · '}任务完成 {progress.tasks.done} / {progress.tasks.total}</p>
          {phases.length > 0 && <PhaseRoute phases={phases} renderPhase={phase =>
            <GoalPhasePanel phase={phase} phases={phases} sidebar={sidebar} onDeleted={onRouteDeleted} />} />}
        </section>
        <GoalTasks goalId={goalId} />
      </div>
      <StickySidebar className="goal-detail-sidebar" label="目标属性">
        <div className="goal-detail-side-content" ref={sidebar}>
          <GoalAttributes key={'attributes-' + goalId} data={goal} progress={detail.data.progress} />
        </div>
      </StickySidebar>
    </div>
    <DesignToast toast={toast} dismiss={dismissToast} />
  </main>;
}

function GoalDetailLoading() {
  const [showSkeleton, setShowSkeleton] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setShowSkeleton(true), 300);
    return () => window.clearTimeout(timer);
  }, []);
  return <div className="goal-detail-loading">
    <p role="status" className="sr-only">正在读取目标…</p>
    {showSkeleton && <>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-16 w-full" />
      <div className="flex gap-4">
        <Skeleton className="h-14 flex-1" /><Skeleton className="h-14 flex-1" /><Skeleton className="h-14 flex-1" />
      </div>
      <Skeleton className="h-28 w-full" />
    </>}
  </div>;
}

function GoalAttributes({ data, progress }: { data: GoalDetail['goal']; progress: GoalDetail['progress'] }) {
  const headingId = useId();
  const empty = !data.currentLevel?.trim() && !data.resourceLimits?.trim() && !progress.totalInvestmentSeconds;
  return <section className="goal-detail-attributes" data-empty={empty || undefined} aria-labelledby={headingId}>
    <div className="goal-edit-heading">
      <h2 id={headingId}>目标属性</h2>
      {data.allowedActions.includes('UPDATE') && <GoalEditDialog title="编辑目标属性" triggerText="编辑目标属性"
        target={{ kind: 'goal', id: data.goalId }} data={data} />}
    </div>
    <div className="goal-attribute-content">
      <dl className="goal-attributes">
        <Attribute label="当前水平" value={data.currentLevel} />
        <Attribute label="资源限制" value={data.resourceLimits} />
        <GoalInvestment total={progress.totalInvestmentSeconds} month={progress.monthInvestmentSeconds} />
      </dl>
    </div>
  </section>;
}

function Attribute({ label, value }: { label: string; value: string | null }) {
  const content = value?.trim() ?? '';
  if (!content) return null;
  const paragraphs = content.split(/\r?\n[^\S\r\n]*\r?\n/);
  const stacked = content.length > 24 || content.includes('\n');
  return <div className="goal-attribute-field" data-stacked={stacked || undefined}><dt>{label}</dt><dd>
    {paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
  </dd></div>;
}
