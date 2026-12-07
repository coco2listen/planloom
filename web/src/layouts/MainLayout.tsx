import { Link, Outlet, useLocation, useRouter } from '@tanstack/react-router';
import { CalendarClock, ChartSpline, CloudAlert, CloudOff, Goal, ListTodo, MoonStar, Settings2, Workflow } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { useGetDayPlan } from '../features/dayplan/api/dayplan';
import { useGetHealth } from '../app/service-health';
import { CurrentBusinessDateContext, useAppShell } from '../features/settings/api/app-shell';
import { queryClient } from '../app/providers';
import { serviceUnavailable } from '../lib/http';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { Brand } from '../components/common/Brand';
import { DeletionNoticeContext, DesignToast, useDesignToast } from '../components/common/DesignFeedback';
import { LiquidGlassNav, type NavItemConfig } from './LiquidGlassNav';
import './main-layout.css';

const connectionLabels = { connected: '已连接', degraded: '服务异常', unavailable: '服务不可用' } as const;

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
  const shell = useAppShell(true, ['/goals', '/tasks', '/rules'].some(matchesSection));
  const businessDate = shell.data?.currentBusinessDate;
  const legacyTimer = useGetDayPlan(businessDate ?? '', { enabled: Boolean(businessDate && shell.legacyTimer), refetchInterval: 5000 });
  const running = legacyTimer.data?.runningTimer;
  const legacyRevision = legacyTimer.isSuccess ? (running ? running.segmentId + ':' + running.version : '') : undefined;
  const timerVersion = shell.runningTimerRevision ?? legacyRevision;
  const lastBusinessDate = useRef<string>(undefined);
  const lastTimer = useRef<string>(undefined);
  const isMobile = useMediaQuery('(max-width: 767px)');
  const isCompactTablet = useMediaQuery('(max-width: 1023px)');

  useEffect(() => {
    if (!businessDate) return;
    const prev = lastBusinessDate.current;
    lastBusinessDate.current = businessDate;
    if (prev && prev !== businessDate) {
      for (const key of ['goals', 'tasks', 'rules']) void queryClient.invalidateQueries({ queryKey: [key] });
    }
  }, [businessDate]);

  useEffect(() => {
    if (timerVersion === undefined) return;
    const prev = lastTimer.current;
    lastTimer.current = timerVersion;
    if (prev !== undefined && prev !== timerVersion) {
      for (const key of ['goals', 'tasks']) void queryClient.invalidateQueries({ queryKey: [key] });
    }
  }, [timerVersion]);

  const rulesShort = hash === 'decisions' || hash.startsWith('decision-') ? '决策' : '规则';
  const navItems: NavItemConfig[] = useMemo(() => [
    { key: 'day', to: '/day', label: '日计划', Icon: CalendarClock },
    { key: 'goals', to: '/goals', label: '目标', search: {}, Icon: Goal },
    { key: 'tasks', to: '/tasks', label: '任务', search: {}, Icon: ListTodo },
    { key: 'schedule', to: '/schedule', label: '作息', search: {}, Icon: MoonStar },
    { key: 'rules', to: '/rules', label: '规则与决策', shortLabel: rulesShort, Icon: Workflow },
    { key: 'stats', to: '/stats', label: '统计', search: {}, Icon: ChartSpline },
  ], [rulesShort]);

  const activeKey = pathname === '/' ? 'day' : navItems.find(item => matchesSection(item.to))?.key ?? '';
  const connectionState = unavailable ? 'unavailable' : abnormal ? 'degraded' : 'connected';
  const connLabel = connectionLabels[connectionState];

  return <>
    <div className="topbar-shell sticky top-0 z-[35] border-b border-[#e5e8e7]/72 bg-[#faf7f2]/92 backdrop-blur-[10px]" data-schedule={inSchedule || undefined}>
      <header className="topbar relative mx-auto grid min-h-[56px] max-w-[1184px] grid-cols-[minmax(max-content,1fr)_auto_minmax(max-content,1fr)] items-center gap-x-4 gap-y-2 px-8 max-xl:px-6 max-lg:gap-x-2.5 max-md:min-h-[52px] max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-2 max-md:px-4 text-[#1f2124]" data-schedule={inSchedule || undefined}>
        <Link className="justify-self-start -ms-1 inline-flex items-center rounded-[10px] px-1 py-0.5 text-inherit no-underline" to="/day" activeOptions={{ exact: true }} aria-label="Planloom 首页">
          <Brand />
        </Link>
        {!isMobile && <div className="flex max-w-full items-center justify-self-center"><LiquidGlassNav items={navItems} activeKey={activeKey} compact={isCompactTablet} /></div>}
        <div className="flex items-center justify-self-end gap-2 text-[var(--color-foreground)]">
          <button type="button"
            className={`connection inline-flex min-h-8 items-center justify-center gap-1.5 rounded-[10px] border border-transparent bg-transparent text-[13px] font-medium whitespace-nowrap transition-colors ${connectionState === 'connected' ? 'w-8 p-0 max-md:min-h-9 max-md:w-9 hover:border-[#dce2df] hover:bg-[#f8f7f4]' : ''}`}
            data-status={connectionState} onClick={() => { void queryClient.refetchQueries({ type: 'active' }); void router.invalidate(); }}
            title={connectionState === 'connected' ? '已连接 · 点击刷新' : `${connLabel} · 点击重试`} aria-label={`${connLabel}，刷新状态`}>
            {connectionState === 'connected' ? <span className="size-2 rounded-full bg-[#4e9a57] shadow-[0_0_0_3px_#e4f3e6]" aria-hidden="true" />
              : connectionState === 'degraded' ? <><CloudAlert size={15} aria-hidden="true" /><span>{connLabel}</span></>
              : <><CloudOff size={15} aria-hidden="true" /><span>{connLabel}</span></>}
          </button>
          <Link className="topbar-settings-link inline-flex min-h-8 max-md:min-h-9 items-center justify-center gap-[5px] rounded-[10px] border border-[#dce2df] bg-[#f8f7f4] px-[11px] max-md:px-2.5 text-[13px] font-medium text-[#1f2124] whitespace-nowrap no-underline transition-colors hover:border-[#d8cbec] hover:bg-[#ece5fa] hover:text-[#4e3b65]"
            to="/settings" activeOptions={{ includeSearch: false }} search={{}} aria-label="设置">
            <Settings2 size={15} aria-hidden="true" /><span>设置</span>
          </Link>
        </div>
      </header>
    </div>
    <CurrentBusinessDateContext.Provider value={businessDate}>
      <DeletionNoticeContext.Provider value={announceDeletion}><Outlet /></DeletionNoticeContext.Provider>
    </CurrentBusinessDateContext.Provider>
    {isMobile && <nav className="mobile-bottom-nav fixed inset-x-0 bottom-0 z-[38] grid grid-cols-6 items-center border-t border-[#e5e8e7] bg-[#faf7f2]/96 px-1 pt-[5px] pb-[calc(6px+env(safe-area-inset-bottom,0px))] shadow-[0_-4px_16px_rgba(31,33,36,0.05)] backdrop-blur-[12px]" aria-label="主导航">
      {navItems.map(item => {
        const IconComp = item.Icon, isCurrent = item.key === activeKey;
        return <Link key={item.key} to={item.to} search={item.search ?? {}} aria-label={item.label} aria-current={isCurrent ? 'page' : undefined}
          activeOptions={{ exact: false, includeSearch: false }}
          className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-[10px] text-[11px] leading-[1.2] no-underline ${isCurrent ? 'font-semibold text-[#4e3b65]' : 'font-medium text-[#5e6e6a]'}`}>
          <span className={`inline-flex h-[26px] w-[38px] items-center justify-center rounded-full transition-colors ${isCurrent ? 'bg-[#ece5fa] text-[#4e3b65]' : ''}`}>
            <IconComp size={18} aria-hidden="true" />
          </span>
          <span>{item.shortLabel ?? item.label}</span>
        </Link>;
      })}
    </nav>}
    <DesignToast toast={deletion.toast} dismiss={deletion.dismissToast} />
  </>;
}
