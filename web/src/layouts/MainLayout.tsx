import { Link, Outlet, useLocation, useRouter } from '@tanstack/react-router';
import { CalendarClock, ChartSpline, CloudAlert, CloudOff, Goal, ListTodo, MoonStar, Settings2, Workflow } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useGetDayPlan } from '../features/dayplan/api/dayplan';
import { useGetHealth } from '../app/service-health';
import { CurrentBusinessDateContext, useAppShell } from '../features/settings/api/app-shell';
import { queryClient } from '../app/providers';
import { serviceUnavailable } from '../lib/http';
import { Brand } from '../components/common/Brand';
import { DeletionNoticeContext, DesignToast, useDesignToast } from '../components/common/DesignFeedback';
import { LiquidGlassNav, type NavItemConfig } from './LiquidGlassNav';
import './main-layout.css';

const connectionLabels = {
  connected: '已连接',
  degraded: '服务异常',
  unavailable: '服务不可用',
} as const;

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
  const legacyTimer = useGetDayPlan(businessDate ?? '', {
    enabled: Boolean(businessDate && shell.legacyTimer),
    refetchInterval: 5000,
  });
  const running = legacyTimer.data?.runningTimer;
  const legacyRevision = legacyTimer.isSuccess ? (running ? running.segmentId + ':' + running.version : '') : undefined;
  const timerVersion = shell.runningTimerRevision ?? legacyRevision;
  const lastBusinessDate = useRef<string>(undefined);
  const lastTimer = useRef<string>(undefined);

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false,
  );
  const [isCompactTablet, setIsCompactTablet] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 1023px)').matches : false,
  );

  useEffect(() => {
    const mqMobile = window.matchMedia('(max-width: 767px)');
    const mqTablet = window.matchMedia('(max-width: 1023px)');
    const update = () => {
      setIsMobile(mqMobile.matches);
      setIsCompactTablet(mqTablet.matches);
    };
    mqMobile.addEventListener('change', update);
    mqTablet.addEventListener('change', update);
    return () => {
      mqMobile.removeEventListener('change', update);
      mqTablet.removeEventListener('change', update);
    };
  }, []);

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

  const rulesShort = hash === 'decisions' || hash.startsWith('decision-') ? '决策' : '规则';

  const navItems: NavItemConfig[] = useMemo(
    () => [
      { key: 'day', to: '/day', label: '日计划', Icon: CalendarClock },
      { key: 'goals', to: '/goals', label: '目标', search: {}, Icon: Goal },
      { key: 'tasks', to: '/tasks', label: '任务', search: {}, Icon: ListTodo },
      { key: 'schedule', to: '/schedule', label: '作息', search: {}, Icon: MoonStar },
      { key: 'rules', to: '/rules', label: '规则与决策', shortLabel: rulesShort, Icon: Workflow },
      { key: 'stats', to: '/stats', label: '统计', search: {}, Icon: ChartSpline },
    ],
    [rulesShort],
  );

  const activeKey = pathname === '/' ? 'day' : navItems.find(item => matchesSection(item.to))?.key ?? '';

  const connectionState = unavailable ? 'unavailable' : abnormal ? 'degraded' : 'connected';
  const connLabel = connectionLabels[connectionState];

  function refresh() {
    void queryClient.refetchQueries({ type: 'active' });
    void router.invalidate();
  }

  return (
    <>
      <div className="topbar-shell" data-schedule={inSchedule || undefined}>
        <header className="topbar" data-schedule={inSchedule || undefined}>
          <Link className="brand-link" to="/day" activeOptions={{ exact: true }} aria-label="Planloom 首页">
            <Brand />
          </Link>

          {!isMobile && (
            <div className="topbar-nav-slot">
              <LiquidGlassNav items={navItems} activeKey={activeKey} compact={isCompactTablet} />
            </div>
          )}

          <div className="topbar-actions">
            <button
              type="button"
              className="connection"
              data-status={connectionState}
              onClick={refresh}
              title={connectionState === 'connected' ? '已连接 · 点击刷新' : `${connLabel} · 点击重试`}
              aria-label={`${connLabel}，刷新状态`}
            >
              {connectionState === 'connected' ? (
                <span className="connection-dot" aria-hidden="true" />
              ) : connectionState === 'degraded' ? (
                <>
                  <CloudAlert size={15} aria-hidden="true" />
                  <span>{connLabel}</span>
                </>
              ) : (
                <>
                  <CloudOff size={15} aria-hidden="true" />
                  <span>{connLabel}</span>
                </>
              )}
            </button>

            <Link
              className="topbar-settings-link"
              to="/settings"
              activeOptions={{ includeSearch: false }}
              search={{}}
              aria-label="设置"
            >
              <Settings2 size={15} aria-hidden="true" />
              <span>设置</span>
            </Link>
          </div>
        </header>
      </div>

      <CurrentBusinessDateContext.Provider value={businessDate}>
        <DeletionNoticeContext.Provider value={announceDeletion}>
          <Outlet />
        </DeletionNoticeContext.Provider>
      </CurrentBusinessDateContext.Provider>

      {isMobile && (
        <nav className="mobile-bottom-nav" aria-label="主导航">
          {navItems.map((item) => {
            const IconComp = item.Icon;
            const isCurrent = item.key === activeKey;
            return (
              <Link
                key={item.key}
                to={item.to}
                search={item.search ?? {}}
                aria-label={item.label}
                aria-current={isCurrent ? 'page' : undefined}
                activeOptions={{ exact: false, includeSearch: false }}
                className="mobile-bottom-tab"
              >
                <span className="mobile-bottom-tab-pill">
                  <IconComp size={18} aria-hidden="true" />
                </span>
                <span className="mobile-bottom-tab-label">{item.shortLabel ?? item.label}</span>
              </Link>
            );
          })}
        </nav>
      )}

      <DesignToast toast={deletion.toast} dismiss={deletion.dismissToast} />
    </>
  );
}
