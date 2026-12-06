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
import './goal.css';
import './goal-detail.css';

const priorityShort: Record<GoalDetail['goal']['priority'], string> = {
  HIGH: '高优',
  MEDIUM: '中优',
  LOW: '低优',
};

type DetailTab = 'tasks' | 'brief';

export function GoalDetailPage({ goalId }: { goalId: string }) {
  const detail = useGoalDetail(goalId);
  const cache = useQueryClient();
  const navigate = useNavigate();
  const router = useRouter();
  const locationKey = useLocation({ select: location => location.state.__TSR_key });
  const announceDeletion = useContext(DeletionNoticeContext);
  const { toast, showToast, dismissToast } = useDesignToast();
  const [activeTab, setActiveTab] = useState<DetailTab>('tasks');
  const [tabDir, setTabDir] = useState<'forward' | 'backward' | 'none'>('none');
  const [selectedPhaseId, setSelectedPhaseId] = useState<string>('ALL');

  const tabRefs = useRef<Record<DetailTab, HTMLButtonElement | null>>({ tasks: null, brief: null });
  const [indicatorStyle, setIndicatorStyle] = useState<{ left: number; width: number }>({ left: 0, width: 0 });

  useLayoutEffect(() => {
    const btn = tabRefs.current[activeTab];
    if (!btn) return;
    setIndicatorStyle({ left: btn.offsetLeft - 3, width: btn.offsetWidth });
  }, [activeTab, detail.data?.progress.tasks.total]);

  useEffect(() => {
    const onResize = () => {
      const btn = tabRefs.current[activeTab];
      if (btn) setIndicatorStyle({ left: btn.offsetLeft - 3, width: btn.offsetWidth });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [activeTab]);

  function switchTab(next: DetailTab) {
    if (next === activeTab) return;
    setTabDir(next === 'brief' ? 'forward' : 'backward');
    setActiveTab(next);
  }

  function onLifecycleApplied(message: string) {
    showToast({ kind: 'success', message });
  }

  async function onGoalDeleted(name: string) {
    cache.setQueriesData<GoalList>({ queryKey: ['goals', 'list'] }, list => {
      if (!list?.items.some(item => item.goalId === goalId)) return list;
      return { items: list.items.filter(item => item.goalId !== goalId), total: list.total - 1 };
    });
    if (router.history.location.state.__TSR_key === locationKey) {
      await navigate({
        to: '/goals',
        search: returnSearch,
        replace: true,
        resetScroll: false,
        state: { deletedGoal: { id: goalId, name } },
      });
    } else {
      announceDeletion('已删除目标「' + name + '」');
    }
    void cache.invalidateQueries({ queryKey: statsQueryKey });
    for (const key of ['goals', 'tasks', 'rules', 'decisions', 'app-shell']) {
      void cache.invalidateQueries({ queryKey: [key] });
    }
  }

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    setSelectedPhaseId('ALL');
    setActiveTab('tasks');
    setTabDir('none');
  }, [goalId]);

  const heading = useRef<HTMLHeadingElement>(null);

  function onRouteDeleted(name: string) {
    announceDeletion('已删除阶段「' + name + '」');
    setSelectedPhaseId('ALL');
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
    return (
      <main className="page-frame goal-page goal-detail-page ui-theme" aria-busy={detail.isFetching}>
        <title>{notFound ? '未找到目标 · Planloom' : '目标 · Planloom'}</title>
        <nav aria-label="当前位置" className="goal-breadcrumb">
          <Link to="/goals" search={returnSearch} resetScroll={false} aria-label="返回目标列表">
            <ChevronLeft size={14} aria-hidden="true" />
            目标列表
          </Link>
        </nav>
        <ConnectionReadStatus time={detail.dataUpdatedAt} />
        {notFound ? (
          <section className="goal-detail-not-found">
            <h1 className="page-title">未找到目标</h1>
            <Button variant="outline" type="button" disabled={detail.isFetching} onClick={() => void detail.refetch()}>
              {detail.isFetching ? '正在读取…' : '重新读取'}
            </Button>
          </section>
        ) : detail.error ? (
          <Feedback error={detail.error} retry={() => void detail.refetch()} />
        ) : (
          <GoalDetailLoading />
        )}
      </main>
    );
  }

  const { goal, phases, progress } = detail.data;
  const goalTarget = { kind: 'goal' as const, id: goalId, name: goal.name };
  const menuEntries = goalLifecycleMenuEntries(goalId, goal.name, goal.allowedActions, onLifecycleApplied);
  if (goal.allowedActions.includes('DELETE')) {
    menuEntries.push({
      id: 'DELETE',
      label: '删除目标',
      destructive: true,
      render: menu => (
        <ResourceDeletionDialog
          target={goalTarget}
          control={{ open: menu.active, close: menu.close, trigger: menu.trigger }}
          onDeleted={() => void onGoalDeleted(goal.name)}
        />
      ),
    });
  }

  const canUpdate = goal.allowedActions.includes('UPDATE');
  const totalTasks = progress.tasks.total;
  const doneTasks = progress.tasks.done;
  const pct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
  const ringCircumference = 2 * Math.PI * 11;
  const ringOffset = ringCircumference * (1 - pct / 100);

  const hasBriefContent = Boolean(
    goal.description?.trim() ||
    goal.expectedOutcome?.trim() ||
    goal.completionCriteria?.trim() ||
    goal.progressNote?.trim() ||
    goal.currentLevel?.trim() ||
    goal.resourceLimits?.trim(),
  );

  return (
    <main className="page-frame goal-page goal-detail-page ui-theme" data-goal-status={goal.status}>
      <title>{`${goal.name} · 目标 · Planloom`}</title>

      <nav aria-label="当前位置" className="goal-breadcrumb">
        <Link to="/goals" search={returnSearch} resetScroll={false} aria-label="返回目标列表">
          <ChevronLeft size={14} aria-hidden="true" />
          目标列表
        </Link>
      </nav>

      <ConnectionReadStatus time={detail.dataUpdatedAt} />
      {detail.error && <Feedback error={detail.error} retry={() => void detail.refetch()} />}

      <header className="gd-header">
        <div className="gd-header-top">
          <div className="gd-title-group">
            <h1 className="gd-page-title" ref={heading} tabIndex={-1}>
              {goal.name}
            </h1>
            <span
              className="gd-progress-ring-pill"
              aria-label={`总进度 ${pct}%，已完成 ${doneTasks} / ${totalTasks} 项任务`}
              title={`已完成 ${doneTasks}/${totalTasks} 项任务`}
            >
              <svg className="gd-progress-ring" width="20" height="20" viewBox="0 0 28 28" aria-hidden="true">
                <circle className="gd-ring-track" cx="14" cy="14" r="11" fill="none" strokeWidth="3" />
                <circle
                  className="gd-ring-fill"
                  cx="14"
                  cy="14"
                  r="11"
                  fill="none"
                  strokeWidth="3"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  transform="rotate(-90 14 14)"
                />
              </svg>
              <span>{pct}%</span>
            </span>
          </div>

          <div className="gd-header-actions">
            {canUpdate && (
              <GoalEditDialog
                title="编辑目标属性"
                triggerText="编辑属性"
                triggerAriaLabel="编辑目标属性"
                triggerClassName="goal-edit-prominent-btn"
                target={{ kind: 'goal', id: goal.goalId }}
                data={goal}
              />
            )}
            <GoalActionsMenu key={goalId} label="目标更多操作" entries={menuEntries} />
          </div>
        </div>

        <div className="gd-meta-strip" aria-label="目标核心属性">
          <span className="goal-detail-label" data-kind="status">
            {goalStatuses[goal.status]}
          </span>
          <span
            className="goal-detail-label goal-priority-chip"
            data-kind="priority"
            data-priority={goal.priority}
            aria-label={`优先级：${priorityShort[goal.priority]}`}
          >
            {priorityShort[goal.priority]}
          </span>
          {goal.nature && <span className="goal-detail-label">{goalNatures[goal.nature]}</span>}
          {goal.recentFocus && (
            <span className="goal-detail-label" data-kind="focus">
              <Sparkles size={11} aria-hidden="true" />
              近期重点
            </span>
          )}
          {goal.archivedAt && <span className="goal-detail-label">已归档</span>}

          <span className="gd-meta-divider" aria-hidden="true" />

          <span className="gd-meta-fact">
            <Calendar size={13} aria-hidden="true" />
            <span>{goal.deadlineDate ? dateLabel(goal.deadlineDate) : '无截止日期'}</span>
          </span>
          <span className="gd-meta-fact">
            <Clock size={13} aria-hidden="true" />
            <span>
              累计投入 {investment(progress.totalInvestmentSeconds)}
              {progress.monthInvestmentSeconds != null
                ? ` · 本月 ${investment(progress.monthInvestmentSeconds)}`
                : ''}
            </span>
          </span>
        </div>
        {goal.blockedActions.some(action => action.reason === 'HAS_TASKS') && (
          <p className="muted text-sm">移走或删除所属任务后可删除此目标。</p>
        )}
      </header>

      <div className="gd-tabs-bar">
        <div className="pts2-seg-track" role="tablist" aria-label="目标视图切换">
          {indicatorStyle.width > 0 && (
            <span
              className="pts2-seg-indicator"
              style={{
                width: `${indicatorStyle.width}px`,
                transform: `translateX(${indicatorStyle.left}px)`,
              }}
              aria-hidden="true"
            />
          )}
          <button
            ref={el => { tabRefs.current.tasks = el; }}
            type="button"
            role="tab"
            id="gd-tab-tasks"
            aria-selected={activeTab === 'tasks'}
            aria-controls="gd-panel-tasks"
            className="pts2-seg-btn"
            onClick={() => switchTab('tasks')}
          >
            <Layers size={14} aria-hidden="true" />
            <span>阶段与任务</span>
            <span className="gd-tab-count">{doneTasks}/{totalTasks}</span>
          </button>
          <button
            ref={el => { tabRefs.current.brief = el; }}
            type="button"
            role="tab"
            id="gd-tab-brief"
            aria-selected={activeTab === 'brief'}
            aria-controls="gd-panel-brief"
            className="pts2-seg-btn"
            onClick={() => switchTab('brief')}
          >
            <FileText size={14} aria-hidden="true" />
            <span>目标说明与完成标准</span>
          </button>
        </div>
      </div>

      {activeTab === 'tasks' ? (
        <div
          key="panel-tasks"
          id="gd-panel-tasks"
          role="tabpanel"
          aria-labelledby="gd-tab-tasks"
          className="pts2-panel-slide gd-panel-wrap"
          data-dir={tabDir !== 'none' ? tabDir : undefined}
        >
          <GoalTasks
            goalId={goalId}
            phases={phases}
            progress={progress}
            canCreatePhase={canUpdate}
            selectedPhaseId={selectedPhaseId}
            onSelectPhase={setSelectedPhaseId}
            onPhaseDeleted={onRouteDeleted}
          />
        </div>
      ) : (
        <div
          key="panel-brief"
          id="gd-panel-brief"
          role="tabpanel"
          aria-labelledby="gd-tab-brief"
          className="pts2-panel-slide gd-panel-wrap"
          data-dir={tabDir !== 'none' ? tabDir : undefined}
        >
          <section className="gd-brief-stack" aria-label="目标说明与约束">
            <GoalSummary goal={goal} />
            {(goal.currentLevel?.trim() || goal.resourceLimits?.trim()) && (
              <section className="gd-extra-attrs" aria-label="当前水平与资源限制">
                <dl className="goal-attributes">
                  <Attribute label="当前水平" value={goal.currentLevel} />
                  <Attribute label="资源限制" value={goal.resourceLimits} />
                </dl>
              </section>
            )}
            {!hasBriefContent && (
              <div className="goal-task-message">
                <p className="muted">暂未填写目标说明或完成标准，可点击右上角「编辑属性」补充。</p>
              </div>
            )}
          </section>
        </div>
      )}

      <DesignToast toast={toast} dismiss={dismissToast} />
    </main>
  );
}

function GoalDetailLoading() {
  const [showSkeleton, setShowSkeleton] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setShowSkeleton(true), 300);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div className="goal-detail-loading">
      <p role="status" className="sr-only">
        正在读取目标…
      </p>
      {showSkeleton && (
        <>
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-6 w-96 max-w-full" />
          <Skeleton className="h-24 w-full" />
          <div className="dtv-grid">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        </>
      )}
    </div>
  );
}

function Attribute({ label, value }: { label: string; value: string | null }) {
  const content = value?.trim() ?? '';
  if (!content) return null;
  const paragraphs = content.split(/\r?\n[^\S\r\n]*\r?\n/);
  return (
    <div className="goal-attribute-field" data-stacked="true">
      <dt>{label}</dt>
      <dd>
        {paragraphs.map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </dd>
    </div>
  );
}
