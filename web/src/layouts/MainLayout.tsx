import { Link, Navigate, Outlet, useLocation, useRouter } from '@tanstack/react-router';
import { CalendarClock, ChartSpline, Goal, ListTodo, MoonStar, Settings2, Workflow } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useGetDayPlan } from '../features/dayplan/api/dayplan';
import { useGetHealth } from '../features/settings/api/health';
import { useAppShell } from '../features/settings/api/app-shell';
import '../features/pendingchange/components/pending-change.css';
import { queryClient } from '../app/providers';
import { initializationLost } from '../lib/http';
import { Brand } from '../components/common/Brand';
import { Feedback } from '../components/common/Feedback';

export function MainLayout() {
  const { pathname } = useLocation();
  const router = useRouter();
  const health = useGetHealth(3000);
  const [admitted, setAdmitted] = useState(false);
  const [lost, setLost] = useState(false);
  const setupRoute = pathname === '/setup';
  const initialized = health.data?.data.data.initialized;
  const shell = useAppShell(Boolean(initialized && !setupRoute && !lost));
  const goalCount = shell.data?.pendingGoalChangeCount ?? 0;
  const taskCount = shell.data?.pendingTaskChangeCount ?? 0;
  const ruleCount = shell.data?.pendingRuleChangeCount ?? 0;
  const businessDate = shell.data?.currentBusinessDate;
  const watchingAggregates = ['/goals', '/tasks', '/rules'].some(path => pathname === path || pathname.startsWith(path + '/'));
  const timer = useGetDayPlan(businessDate ?? '', { enabled: Boolean(businessDate && watchingAggregates && !lost), refetchInterval: 5000 });
  const running = timer.data?.runningTimer;
  const timerVersion = timer.isSuccess ? (running ? running.segmentId + ':' + running.version : null) : undefined;
  const lastShell = useRef<{ businessDate: string; goalCount: number; taskCount: number; ruleCount: number } | undefined>(undefined);
  const lastTimer = useRef<string | null | undefined>(undefined);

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
    const onLost = () => { if (admitted && !setupRoute) setLost(true); };
    initializationLost.addEventListener('lost', onLost);
    return () => initializationLost.removeEventListener('lost', onLost);
  }, [admitted, setupRoute]);

  useEffect(() => {
    if (setupRoute) {
      setLost(false);
      setAdmitted(false);
    } else if (initialized) {
      setAdmitted(true);
    } else if (initialized === false && admitted) {
      setLost(true);
    }
  }, [initialized, admitted, setupRoute]);

  if (setupRoute) return <Outlet />;
  if (lost || (initialized === false && admitted)) {
    return (
      <div className="setup-shell">
        <main className="setup-frame stack workspace-uninitialized">
          <Brand />
          <header className="setup-heading">
            <h1 className="page-title">规划空间尚未初始化</h1>
            <p className="muted">本地服务正在运行，但还没有可用的规划空间，日计划、目标与任务暂时无法读取。这不是服务异常，完成初始化后会进入今日日计划。</p>
          </header>
          <section className="panel workspace-status" aria-label="规划空间状态">
            <dl>
              <div><dt>服务地址</dt><dd>{window.location.origin}</dd></div>
              <div><dt>状态</dt><dd>运行中 · 尚未初始化</dd></div>
            </dl>
            <p>之前已经初始化过时，可以在初始化页面选择原来的位置，继续使用已有数据。</p>
          </section>
          <Link className="button-primary workspace-setup-action" to="/setup">前往初始化</Link>
        </main>
      </div>
    );
  }
  if (initialized === false) return <Navigate to="/setup" replace />;
  if (!health.data && !admitted) {
    return <main className="setup-frame">{health.isPending ? '正在连接 Planloom…' : <Feedback error={health.error} retry={() => void health.refetch()} />}</main>;
  }

  const connection = health.isError ? '连接中断' : health.data?.data.data.status === 'DEGRADED' ? '服务异常' : '已连接';
  function refresh() {
    void queryClient.refetchQueries({ type: 'active' });
    void router.invalidate();
  }

  return (
    <>
      <header className="topbar">
        <a className="brand-link" href="/day" aria-label="Planloom 首页"><Brand /></a>
        <nav aria-label="主导航">
          <a href="/day" aria-current={pathname.startsWith('/day') ? 'page' : undefined}><CalendarClock size={16} aria-hidden="true" />日计划</a>
          <Link to="/goals" search={{}} activeOptions={{ exact: false }}><Goal size={16} aria-hidden="true" />目标{goalCount > 0 && <span className="pending-change-nav-badge">{goalCount}</span>}</Link>
          <Link to="/tasks" search={{}} activeOptions={{ exact: false }}><ListTodo size={16} aria-hidden="true" />任务{taskCount > 0 && <span className="pending-change-nav-badge">{taskCount}</span>}</Link>
          <Link to="/schedule" search={{}}><MoonStar size={16} aria-hidden="true" />作息</Link>
          <Link to="/rules"><Workflow size={16} aria-hidden="true" />规则与决策{ruleCount > 0 && <span className="pending-change-nav-badge">{ruleCount}</span>}</Link>
          <Link to="/stats" search={{}}><ChartSpline size={16} aria-hidden="true" />统计</Link>
        </nav>
        <div className="topbar-actions">
          <button className="connection" onClick={refresh} aria-label={connection + '，刷新状态'}>
            <span className={connection === '已连接' ? 'online' : ''} aria-hidden="true" />{connection}
          </button>
          <Link to="/settings" search={{}}><Settings2 size={16} aria-hidden="true" />设置</Link>
        </div>
      </header>
      {health.isError && <div className="page-frame"><Feedback error={health.error}>连接中断，保留上次读取的内容。</Feedback></div>}
      <Outlet />
    </>
  );
}
