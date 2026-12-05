import { Link, Outlet, useLocation, useRouter } from '@tanstack/react-router';
import { CalendarClock, ChartSpline, CloudAlert, CloudCheck, CloudOff, Goal, ListTodo, MoonStar, Settings2, Workflow } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useGetDayPlan } from '../features/dayplan/api/dayplan';
import { useGetHealth } from '../app/service-health';
import { CurrentBusinessDateContext, useAppShell } from '../features/settings/api/app-shell';
import { queryClient } from '../app/providers';
import { serviceUnavailable } from '../lib/http';
import { Brand } from '../components/common/Brand';
import { DeletionNoticeContext, DesignToast, useDesignToast } from '../components/common/DesignFeedback';
import './main-layout.css';

const connectionStates = {
  connected: { label: '已连接', Icon: CloudCheck },
  degraded: { label: '服务异常', Icon: CloudAlert },
  unavailable: { label: '服务不可用', Icon: CloudOff },
};

export function MainLayout() {
  const { pathname, hash } = useLocation();
  const router = useRouter();
  const health = useGetHealth(3000);
  const unavailable = serviceUnavailable(health.error);
  const abnormal = health.isError || health.data?.data.data.status === 'DEGRADED';
  const inSchedule = pathname === '/schedule';
  const matchesSection = (path: string) => pathname === path || pathname.startsWith(path + '/');
  const deletion = useDesignToast();
  const announceDeletion = (message: string) => deletion.showToast({ kind: 'success', message });
  const watchingAggregates = ['/goals', '/tasks', '/rules'].some(matchesSection);
  const shell = useAppShell(true, watchingAggregates);
  const businessDate = shell.data?.currentBusinessDate;
  // 投影发生错误或旧服务不支持投影时，沿用原日计划轮询。
  const legacyTimer = useGetDayPlan(businessDate ?? '', {
    enabled: Boolean(businessDate && shell.legacyTimer),
    refetchInterval: 5000,
  });
  const running = legacyTimer.data?.runningTimer;
  const legacyRevision = legacyTimer.isSuccess ? (running ? running.segmentId + ':' + running.version : '') : undefined;
  const timerVersion = shell.runningTimerRevision ?? legacyRevision;
  const lastBusinessDate = useRef<string>(undefined);
  const lastTimer = useRef<string>(undefined);

  useEffect(() => {
    if (!businessDate) return;
    const previous = lastBusinessDate.current;
    lastBusinessDate.current = businessDate;
    if (previous && previous !== businessDate) {
      void queryClient.invalidateQueries({ queryKey: ['goals'] });
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['rules'] });
    }
  }, [businessDate]);

  useEffect(() => {
    if (timerVersion === undefined) return;
    const previous = lastTimer.current;
    lastTimer.current = timerVersion;
    if (previous !== undefined && previous !== timerVersion) {
      void queryClient.invalidateQueries({ queryKey: ['goals'] });
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
    }
  }, [timerVersion]);

  const connectionState = unavailable ? 'unavailable' : abnormal ? 'degraded' : 'connected';
  const { label, Icon } = connectionStates[connectionState];
  function navLabel(name: string) {
    return { title: name, 'aria-label': name, activeOptions: { exact: false, includeSearch: false } };
  }
  function refresh() {
    void queryClient.refetchQueries({ type: 'active' });
    void router.invalidate();
  }

  return (
    <>
      <header className="topbar" data-schedule={inSchedule || undefined}>
        <Link className="brand-link" to="/day" activeOptions={{ exact: true }} aria-label="Planloom 首页"><Brand /></Link>
        <nav aria-label="主导航">
          <Link to="/day" {...navLabel('日计划')}><CalendarClock size={16} aria-hidden="true" /><span className="topbar-nav-label">日计划</span></Link>
          <Link to="/goals" {...navLabel('目标')} search={{}}><Goal size={16} aria-hidden="true" /><span className="topbar-nav-label">目标</span></Link>
          <Link to="/tasks" {...navLabel('任务')} search={{}}><ListTodo size={16} aria-hidden="true" /><span className="topbar-nav-label">任务</span></Link>
          <Link to="/schedule" {...navLabel('作息')} search={{}}><MoonStar size={16} aria-hidden="true" /><span className="topbar-nav-label">作息</span></Link>
          <Link to="/rules" {...navLabel('规则与决策')}><Workflow size={16} aria-hidden="true" /><span className="topbar-nav-label"><span className="topbar-nav-full">规则与决策</span><span className="topbar-nav-short">{hash === 'decisions' || hash.startsWith('decision-') ? '决策' : '规则'}</span></span></Link>
          <Link to="/stats" {...navLabel('统计')} search={{}}><ChartSpline size={16} aria-hidden="true" /><span className="topbar-nav-label">统计</span></Link>
        </nav>
        <div className="topbar-actions">
          <button className="connection" data-status={connectionState} onClick={refresh} aria-label={label + '，刷新状态'}>
            <Icon size={16} aria-hidden="true" />{label}
          </button>
          <Link to="/settings" activeOptions={{ includeSearch: false }} search={{}}><Settings2 size={16} aria-hidden="true" />设置</Link>
        </div>
      </header>
      <CurrentBusinessDateContext.Provider value={businessDate}>
        <DeletionNoticeContext.Provider value={announceDeletion}>
          <Outlet />
        </DeletionNoticeContext.Provider>
      </CurrentBusinessDateContext.Provider>
      <DesignToast toast={deletion.toast} dismiss={deletion.dismissToast} />
    </>
  );
}
