import { Link, Outlet, useLocation, useRouter } from '@tanstack/react-router';
import { CalendarClock, ChartSpline, CloudAlert, CloudCheck, CloudOff, Goal, ListTodo, MoonStar, Settings2, Workflow } from 'lucide-react';
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useGetDayPlan } from '../features/dayplan/api/dayplan';
import { useGetHealth } from '../app/service-health';
import { publishWorkspaceAdmission, WorkspaceAdmissionContext } from '../app/workspace-admission';
import { CurrentBusinessDateContext, useAppShell } from '../features/settings/api/app-shell';
import '../features/pendingchange/components/pending-change.css';
import { queryClient } from '../app/providers';
import { healthQueryKey, localServiceResource, serviceUnavailable } from '../lib/http';
import { Brand } from '../components/common/Brand';
import { planningSpaceQueryKey, useGetPlanningSpace } from '../features/setup/api/setup';
import { Feedback } from '../components/common/Feedback';
import { DeletionNoticeContext, DesignToast, useDesignToast } from '../components/common/DesignFeedback';
import { validateSettingsSearch } from '../routes/settings';
import type { HealthVO } from '../features/settings/types/health';
import type { ApiResponse } from '../types/api';
import './main-layout.css';

const connectionStates = {
  connected: { label: '已连接', Icon: CloudCheck },
  degraded: { label: '服务异常', Icon: CloudAlert },
  unavailable: { label: '服务不可用', Icon: CloudOff },
  verifying: { label: '正在核实规划空间', Icon: CloudAlert },
};

function healthUpdatedAt() {
  return queryClient.getQueryState(healthQueryKey)?.dataUpdatedAt ?? 0;
}

export function MainLayout() {
  const { pathname, search, hash } = useLocation();
  const router = useRouter();
  // 导航时先更新 location，再更新路由匹配；从同一份 location 判断路径与分类。
  const inSettings = pathname === '/settings';
  const settingsCategory = inSettings ? validateSettingsSearch(search).category : undefined;
  const health = useGetHealth(3000);
  const unavailable = serviceUnavailable(health.error);
  const abnormal = health.isError || health.data?.data.data.status === 'DEGRADED';
  const interrupted = useRef<{ pid?: number } | undefined>(undefined);
  const service = health.data?.data.data;
  const pid = service?.pid;
  const deletion = useDesignToast();
  const clearDeletion = useEffectEvent(deletion.dismissToast);
  useEffect(() => { clearDeletion(); }, [service?.pid]);
  function announceDeletion(message: string) {
    const current = queryClient.getQueryData<ApiResponse<HealthVO>>(healthQueryKey)?.data.data;
    if (current?.pid === service?.pid) deletion.showToast({ kind: 'success', message });
  }
  const ready = service?.status === 'UP' && !health.isError;
  const planning = useGetPlanningSpace({ pid, enabled: ready });
  const planningSpace = planning.data?.data.data;
  const refreshPlanningIfNeeded = useEffectEvent(() => {
    if (planningSpace?.status !== 'AVAILABLE') void planning.refetch({ cancelRefetch: false });
  });
  useEffect(() => {
    if (ready) refreshPlanningIfNeeded();
  }, [ready, pid]);
  const candidatePath = ready && !planning.isError && planningSpace?.status === 'AVAILABLE'
    ? planningSpace.database.path : undefined;
  const inSchedule = pathname === '/schedule';
  const matchesSection = (path: string) => pathname === path || pathname.startsWith(path + '/');
  const [workspace, setWorkspace] = useState<{ pid: number; path: string; generation: number }>();
  const [view, setView] = useState(() => ({ pathname, confirmed: false, previousHealthAt: healthUpdatedAt() }));
  if (view.pathname !== pathname) {
    // 提交新路由前重置核实状态，避免入口先渲染一遍再随状态更新重渲染。
    setView({ pathname, confirmed: false, previousHealthAt: healthUpdatedAt() });
  }
  const switchingWorkspace = Boolean(candidatePath && workspace && candidatePath !== workspace.path);
  const workspaceReady = Boolean(candidatePath && workspace?.pid === pid && workspace?.path === candidatePath);
  const preserveOutlet = Boolean(workspace && view.pathname === pathname && view.confirmed);
  const verifying = ready && !workspaceReady && Boolean(workspace);
  const readOnly = !workspaceReady && Boolean(workspace);
  const generation = workspace?.generation ?? 0;
  const admission = useMemo(() => ({
    generation, readOnly, workspace, ready: workspaceReady, identityError: planning.error,
  }), [generation, readOnly, workspace, workspaceReady, planning.error]);

  useLayoutEffect(() => {
    if (candidatePath && pid !== undefined) {
      if (switchingWorkspace) {
        // 此时旧业务页面已卸载，仅丢弃与原规划空间绑定的查询。
        queryClient.removeQueries({ predicate: query => {
          const [resource] = query.queryKey;
          return typeof resource === 'string' && !localServiceResource(resource) && !query.meta?.retainOnWorkspaceChange;
        } });
      }
      if (workspace?.pid !== pid || workspace.path !== candidatePath) {
        setWorkspace({ pid, path: candidatePath, generation: generation + Number(switchingWorkspace) });
      }
    }
  }, [candidatePath, generation, pid, switchingWorkspace, workspace]);

  useLayoutEffect(() => publishWorkspaceAdmission(admission), [admission]);

  const confirmPath = useEffectEvent(() => health.refetch({ cancelRefetch: false }));
  useEffect(() => {
    if (!workspaceReady || view.pathname !== pathname || view.confirmed) return;
    function confirmView() {
      setView(current => current === view ? { ...view, confirmed: true } : current);
    }
    // 首屏与重连已拿到新进程的健康回执，可以直接确认当前入口。
    const cached = queryClient.getQueryState<ApiResponse<HealthVO>>(healthQueryKey);
    const cachedService = cached?.data?.data.data;
    if (cached?.status === 'success' && cached.dataUpdatedAt > view.previousHealthAt
      && cachedService?.status === 'UP' && cachedService.pid === pid) {
      confirmView();
      return;
    }
    // 历史返回可能发生在下一次轮询前，先确认新入口拿到的健康状态仍有效。
    let current = true;
    function confirmAfterNavigation() {
      void confirmPath().then(result => {
        const status = result.data?.data.data;
        if (current && !result.isError && status?.status === 'UP' && status.pid === pid) confirmView();
      });
    }
    if (document.hidden) {
      confirmAfterNavigation();
      return () => { current = false; };
    }
    // 先呈现新入口，再发起本次导航的健康核实。
    let pending: number | undefined;
    const frame = window.requestAnimationFrame(() => {
      pending = window.setTimeout(confirmAfterNavigation, 0);
    });
    return () => {
      current = false;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(pending);
    };
  }, [pathname, pid, view, workspaceReady]);

  const watchingAggregates = ['/goals', '/tasks', '/rules'].some(matchesSection);
  const shell = useAppShell(workspaceReady, watchingAggregates);
  const goalCount = shell.data?.pendingGoalChangeCount ?? 0;
  const taskCount = shell.data?.pendingTaskChangeCount ?? 0;
  const ruleCount = shell.data?.pendingRuleChangeCount ?? 0;
  const businessDate = shell.data?.currentBusinessDate;
  // 投影发生错误或旧服务不支持投影时，沿用原日计划轮询。
  const legacyTimer = useGetDayPlan(businessDate ?? '', {
    enabled: Boolean(businessDate && workspaceReady && shell.legacyTimer),
    refetchInterval: 5000,
  });
  const running = legacyTimer.data?.runningTimer;
  const legacyRevision = legacyTimer.isSuccess ? (running ? running.segmentId + ':' + running.version : '') : undefined;
  const timerVersion = shell.runningTimerRevision ?? legacyRevision;
  const lastShell = useRef<{ businessDate: string; goalCount: number; taskCount: number; ruleCount: number } | undefined>(undefined);
  const lastTimer = useRef<string>(undefined);

  useEffect(() => {
    if (!businessDate) return;
    const previous = lastShell.current;
    lastShell.current = { businessDate, goalCount, taskCount, ruleCount };
    if (!previous) return;
    const dayChanged = previous.businessDate !== businessDate;
    if (dayChanged || previous.goalCount !== goalCount) void queryClient.invalidateQueries({ queryKey: ['goals'] });
    if (dayChanged || previous.taskCount !== taskCount) void queryClient.invalidateQueries({ queryKey: ['tasks'] });
    if (dayChanged || previous.ruleCount !== ruleCount) void queryClient.invalidateQueries({ queryKey: ['rules'] });
  }, [businessDate, goalCount, taskCount, ruleCount]);

  useEffect(() => {
    if (timerVersion === undefined) return;
    const previous = lastTimer.current;
    lastTimer.current = timerVersion;
    if (previous !== undefined && previous !== timerVersion) {
      void queryClient.invalidateQueries({ queryKey: ['goals'] });
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
    }
  }, [timerVersion]);


  useEffect(() => {
    if (readOnly || unavailable || abnormal) {
      interrupted.current ??= { pid: workspace?.pid };
      return;
    }
    if (!workspaceReady || !interrupted.current) return;
    const restarted = interrupted.current.pid !== pid;
    interrupted.current = undefined;
    const recoveredPlanning = restarted ? planning.data : undefined;
    if (recoveredPlanning && queryClient.getQueryState(planningSpaceQueryKey)) {
      // 设置等入口沿用无 PID 键保留缓存显示。用已核实的规划空间回执更新这份缓存。
      void queryClient.cancelQueries({ queryKey: planningSpaceQueryKey, exact: true });
      queryClient.setQueryData(planningSpaceQueryKey, recoveredPlanning);
    }
    void queryClient.refetchQueries({ type: 'active', predicate: query => {
      const [resource, process] = query.queryKey;
      // 新进程的规划空间回执已用于放行，接着刷新其余数据。
      const verified = restarted && resource === planningSpaceQueryKey[0] &&
        (process === pid || (process === undefined && recoveredPlanning));
      return resource !== healthQueryKey[0] && !verified;
    } }, { cancelRefetch: false });
  }, [abnormal, pid, planning.data, readOnly, unavailable, workspace?.pid, workspaceReady]);

  // 重定向只随目标和当前路径触发一次；跳转期间的重新渲染不能再次发起导航，否则会互相取消形成死循环。
  const recoverInSettings = service?.status === 'DEGRADED' && !inSettings && !preserveOutlet;
  useEffect(() => {
    if (recoverInSettings) void router.navigate({ to: '/settings', search: { category: 'data' }, replace: true });
  }, [recoverInSettings, pathname, settingsCategory, router]);

  if (!service && (!inSchedule || health.isPending)) return <main className="page-frame"><title>Planloom</title>{health.isPending ? '正在连接 Planloom…' : <Feedback error={health.error} retry={() => void health.refetch()}>
    {unavailable ? '服务不可用。暂无可用数据。' : '服务异常。暂无可用数据。'}
  </Feedback>}</main>;
  if (ready && !inSettings && !preserveOutlet && !workspaceReady) return <main className="page-frame"><title>Planloom</title>
    {planning.isError ? <Feedback error={planning.error} retry={() => void planning.refetch()} />
      : '正在读取规划空间…'}
  </main>;
  if ((switchingWorkspace && !inSettings) || recoverInSettings) return <main className="page-frame"><title>Planloom</title>正在读取规划空间…</main>;
  const connectionState = unavailable || (inSchedule && abnormal) ? 'unavailable'
    : abnormal ? 'degraded' : verifying ? 'verifying' : 'connected';
  const { label, Icon } = connectionStates[connectionState];
  function navLabel(name: string, count = 0) {
    return { title: name, 'aria-label': name, 'aria-description': count > 0 ? `${count} 项待处理` : undefined,
      activeOptions: { exact: false, includeSearch: false } };
  }
  function refresh() {
    void queryClient.refetchQueries({ type: 'active', predicate: query => !verifying || localServiceResource(query.queryKey[0]) });
    if (!verifying) void router.invalidate();
  }

  return (
    <WorkspaceAdmissionContext.Provider value={admission}>
      {workspace && <header className="topbar" data-schedule={inSchedule || undefined}>
        <Link className="brand-link" to="/day" activeOptions={{ exact: true }} aria-label="Planloom 首页"><Brand /></Link>
        <nav aria-label="主导航">
          <Link to="/day" {...navLabel('日计划')}><CalendarClock size={16} aria-hidden="true" /><span className="topbar-nav-label">日计划</span></Link>
          <Link to="/goals" {...navLabel('目标', goalCount)} search={{}}><Goal size={16} aria-hidden="true" /><span className="topbar-nav-label">目标</span>{goalCount > 0 && <span className="pending-change-nav-badge" aria-hidden="true">{goalCount}</span>}</Link>
          <Link to="/tasks" {...navLabel('任务', taskCount)} search={{}}><ListTodo size={16} aria-hidden="true" /><span className="topbar-nav-label">任务</span>{taskCount > 0 && <span className="pending-change-nav-badge" aria-hidden="true">{taskCount}</span>}</Link>
          <Link to="/schedule" {...navLabel('作息')} search={{}}><MoonStar size={16} aria-hidden="true" /><span className="topbar-nav-label">作息</span></Link>
          <Link to="/rules" {...navLabel('规则与决策', ruleCount)}><Workflow size={16} aria-hidden="true" /><span className="topbar-nav-label"><span className="topbar-nav-full">规则与决策</span>
            <span className="topbar-nav-short">{hash === 'decisions' || hash.startsWith('decision-') ? '决策' : '规则'}</span></span>{ruleCount > 0 && <span className="pending-change-nav-badge" aria-hidden="true">{ruleCount}</span>}</Link>
          <Link to="/stats" {...navLabel('统计')} search={{}}><ChartSpline size={16} aria-hidden="true" /><span className="topbar-nav-label">统计</span></Link>
        </nav>
        <div className="topbar-actions">
          <button className="connection" data-status={connectionState} onClick={refresh} aria-label={label + '，刷新状态'}>
            <Icon size={16} aria-hidden="true" />{label}
          </button>
          <Link to="/settings" activeOptions={{ includeSearch: false }} search={abnormal && !inSettings ? { category: 'data' } : {}}><Settings2 size={16} aria-hidden="true" />设置</Link>
        </div>
      </header>}
      <CurrentBusinessDateContext.Provider value={businessDate}>
        <DeletionNoticeContext.Provider value={announceDeletion}>
          <Outlet key={inSettings ? undefined : generation} />
        </DeletionNoticeContext.Provider>
      </CurrentBusinessDateContext.Provider>
      <DesignToast toast={deletion.toast} dismiss={deletion.dismissToast} />
    </WorkspaceAdmissionContext.Provider>
  );
}
