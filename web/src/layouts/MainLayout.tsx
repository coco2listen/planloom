import { Link, Outlet, useLocation, useRouter } from '@tanstack/react-router';
import { CalendarClock, ChartSpline, CloudAlert, CloudCheck, CloudOff, Goal, ListTodo, MoonStar, Settings2, Workflow } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useGetDayPlan } from '../features/dayplan/api/dayplan';
import { useGetHealth } from '../features/settings/api/health';
import { useAppShell } from '../features/settings/api/app-shell';
import '../features/pendingchange/components/pending-change.css';
import { queryClient } from '../app/providers';
import { healthQueryKey, serviceUnavailable } from '../lib/http';
import { Brand } from '../components/common/Brand';
import { useWelcomeProgress } from '../features/setup/api/setup';
import { Feedback } from '../components/common/Feedback';
import { WelcomeDestinationLayout } from '../features/setup/components/WelcomeDestinationLayout';
import { welcomeDestinations } from '../features/setup/types/setup';
import { validateSettingsSearch } from '../routes/settings';

const connectionStates = {
  connected: { label: '已连接', Icon: CloudCheck },
  degraded: { label: '服务异常', Icon: CloudAlert },
  unavailable: { label: '服务不可用', Icon: CloudOff },
};

export function MainLayout() {
  const { pathname, search } = useLocation();
  const router = useRouter();
  // 导航时先更新 location，再更新路由匹配；从同一份 location 判断路径与分类。
  const inSettings = pathname === '/settings';
  const settingsCategory = inSettings ? validateSettingsSearch(search).category : undefined;
  const health = useGetHealth(3000);
  const unavailable = serviceUnavailable(health.error);
  const abnormal = health.isError || health.data?.data.data.status === 'DEGRADED';
  const interrupted = useRef(false);
  const service = health.data?.data.data;
  const ready = service?.status === 'UP' && !health.isError;
  const welcome = useWelcomeProgress(ready, service?.pid);
  const inWelcome = pathname === '/welcome';
  const inSchedule = pathname === '/schedule';
  // PID 变化后会重新读取引导状态，期间保留已打开的设置页和重启读回过程。
  const [settingsOpened, setSettingsOpened] = useState(false);
  const admitted = Boolean(welcome.data?.completedAt);
  const welcomeDestination = Object.values(welcomeDestinations).find(({ destination }) =>
    destination.to === pathname && (destination.to !== '/settings' || destination.search.category === settingsCategory),
  );
  useEffect(() => {
    if (!inSettings) setSettingsOpened(false);
    else if (service && (!ready || (welcome.data && (admitted || welcomeDestination)))) setSettingsOpened(true);
  }, [inSettings, service, ready, welcome.data, admitted, welcomeDestination]);
  const settingsWelcomeTitle = inSettings && ready && !admitted ? welcomeDestination?.title : undefined;
  const shell = useAppShell(ready && admitted && !inWelcome);
  const goalCount = shell.data?.pendingGoalChangeCount ?? 0;
  const taskCount = shell.data?.pendingTaskChangeCount ?? 0;
  const ruleCount = shell.data?.pendingRuleChangeCount ?? 0;
  const businessDate = shell.data?.currentBusinessDate;
  const watchingAggregates = ['/goals', '/tasks', '/rules'].some(path => pathname === path || pathname.startsWith(path + '/'));
  const timer = useGetDayPlan(businessDate ?? '', { enabled: Boolean(businessDate && watchingAggregates && ready && admitted), refetchInterval: 5000 });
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
    if (unavailable || abnormal) {
      interrupted.current = true;
    } else if (ready && interrupted.current) {
      interrupted.current = false;
      void queryClient.refetchQueries({ type: 'active', predicate: query => query.queryKey[0] !== healthQueryKey[0] },
        { cancelRefetch: false });
    }
  }, [unavailable, abnormal, ready]);

  // 重定向只随目标和当前路径触发一次；跳转期间的重新渲染不能再次发起导航，否则会互相取消形成死循环。
  const redirectTo = !service || (ready && !welcome.data) ? undefined
    : ready && !admitted && !inWelcome && !welcomeDestination ? '/welcome'
    : inWelcome ? (ready ? undefined : '/settings')
    : service.status === 'DEGRADED' && !inSettings && !inSchedule ? '/settings'
    : undefined;
  useEffect(() => {
    if (redirectTo === '/welcome') void router.navigate({ to: '/welcome', search: {}, replace: true });
    if (redirectTo === '/settings') void router.navigate({ to: '/settings', search: { category: 'data' }, replace: true });
  }, [redirectTo, pathname, settingsCategory, router]);

  if (!service && (!inSchedule || health.isPending)) return <main className="page-frame">{health.isPending ? '正在连接 Planloom…' : <Feedback error={health.error} retry={() => void health.refetch()}>
    {unavailable ? '服务不可用。暂无可用数据。' : '服务异常。暂无可用数据。'}
  </Feedback>}</main>;
  if (ready && !welcome.data && !inSchedule && !(inSettings && settingsOpened)) return <main className="page-frame">
    {welcome.isError ? <Feedback error={welcome.error} retry={() => void welcome.refetch()} /> : '正在读取规划空间…'}
  </main>;
  if (redirectTo) return <main className="page-frame">正在读取规划空间…</main>;
  if (inWelcome) return <Outlet />;
  if (ready && !admitted && welcomeDestination && !inSchedule && !inSettings) {
    return <WelcomeDestinationLayout title={welcomeDestination.title}><Outlet /></WelcomeDestinationLayout>;
  }

  const connectionState = unavailable || (inSchedule && abnormal) ? 'unavailable' : abnormal ? 'degraded' : 'connected';
  const { label, Icon } = connectionStates[connectionState];
  function refresh() {
    void queryClient.refetchQueries({ type: 'active' });
    void router.invalidate();
  }

  return (
    <>
      {!settingsWelcomeTitle && <header className="topbar" data-schedule={inSchedule || undefined}>
        <Link className="brand-link" to="/day" aria-label="Planloom 首页"><Brand /></Link>
        <nav aria-label="主导航">
          <Link to="/day" aria-current={pathname.startsWith('/day') ? 'page' : undefined}><CalendarClock size={16} aria-hidden="true" />日计划</Link>
          <Link to="/goals" search={{}} activeOptions={{ exact: false }}><Goal size={16} aria-hidden="true" />目标{goalCount > 0 && <span className="pending-change-nav-badge">{goalCount}</span>}</Link>
          <Link to="/tasks" search={{}} activeOptions={{ exact: false }}><ListTodo size={16} aria-hidden="true" />任务{taskCount > 0 && <span className="pending-change-nav-badge">{taskCount}</span>}</Link>
          <Link to="/schedule" search={{}}><MoonStar size={16} aria-hidden="true" />作息</Link>
          <Link to="/rules"><Workflow size={16} aria-hidden="true" />规则与决策{ruleCount > 0 && <span className="pending-change-nav-badge">{ruleCount}</span>}</Link>
          <Link to="/stats" search={{}}><ChartSpline size={16} aria-hidden="true" />统计</Link>
        </nav>
        <div className="topbar-actions">
          <button className="connection" data-status={connectionState} onClick={refresh} aria-label={label + '，刷新状态'}>
            <Icon size={16} aria-hidden="true" />{label}
          </button>
          <Link to="/settings" search={{}}><Settings2 size={16} aria-hidden="true" />设置</Link>
        </div>
      </header>}
      {inSettings ? <WelcomeDestinationLayout title={settingsWelcomeTitle}><Outlet /></WelcomeDestinationLayout> : <Outlet />}
    </>
  );
}
