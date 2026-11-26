import { Link } from '@tanstack/react-router';
import { Check, ChevronRight, House, TriangleAlert } from 'lucide-react';
import { useContext, useLayoutEffect, useRef, useState } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { DesignConnectionBanner } from '../../../components/common/DesignFeedback';
import { UiStatusPill } from '../../../components/common/DesignPills';
import { useRestartLocalService } from '../hooks/useRestartLocalService';
import { useGetPlanningSpace, useWelcomeProgress } from '../../setup/api/setup';
import { useCompleteWelcome } from '../../setup/hooks/useCompleteWelcome';
import { useWelcomeSettings } from '../../setup/hooks/useWelcomeSettings';
import { useGetHealth, useServiceUnavailable, WorkspaceAdmissionContext } from '../api/health';
import { BusinessDayPanel } from '../components/BusinessDayPanel';
import { PlanningSpacePanel } from '../components/PlanningSpacePanel';
import { RuntimePanel } from '../components/RuntimePanel';
import { IntegrationPanel } from '../../integration/components/IntegrationPanel';
import { Route, type SettingsCategory } from '../../../routes/settings';
import './SettingsPage.css';

const sections: ReadonlyArray<{ category: SettingsCategory; title: string }> = [
  { category: 'business-day', title: '业务日期' },
  { category: 'ai', title: 'AI 集成' },
  { category: 'local-service', title: '本地服务' },
  { category: 'data', title: '数据' },
];

const sectionId = (category: SettingsCategory) => `settings-${category}`;

function anchorPosition(section: HTMLElement) {
  return {
    scrollY: window.scrollY,
    sectionTop: Math.round(section.getBoundingClientRect().top + window.scrollY),
    documentHeight: document.documentElement.scrollHeight,
    viewportHeight: window.innerHeight,
  };
}

export function SettingsPage() {
  const { category } = Route.useSearch();
  const navigate = Route.useNavigate();
  const health = useGetHealth();
  const restart = useRestartLocalService(health.data?.data.data.pid);
  const planningSpace = useGetPlanningSpace();
  const degraded = health.data?.data.data.status === 'DEGRADED';
  const connected = health.isSuccess;
  const workspace = useContext(WorkspaceAdmissionContext);
  const cached = useServiceUnavailable() && planningSpace.data !== undefined && restart.state !== 'offline';
  const pid = health.data?.data.data.pid;
  const currentPlanning = useGetPlanningSpace({ pid, enabled: connected && pid !== undefined });
  const planningVerified = connected && currentPlanning.isSuccess && (degraded || !workspace.readOnly);
  const progress = useWelcomeProgress(connected && !degraded, pid);
  const onboarding = !(progress.data?.completedAt || (workspace.readOnly && workspace.admitted));
  const settings = useWelcomeSettings(onboarding, health, planningSpace);
  const finish = useCompleteWelcome(pid);
  const [active, setActive] = useState<SettingsCategory>(degraded ? 'data' : category ?? 'business-day');
  const content = useRef<HTMLDivElement>(null);
  const wasDegraded = useRef(false);
  const requestedCategory = useRef<SettingsCategory | undefined>(undefined);
  const anchor = useRef<({ category: SettingsCategory } & ReturnType<typeof anchorPosition>) | undefined>(undefined);
  const enteringAnchor = useRef<SettingsCategory | undefined>(undefined);

  function jumpTo(next: SettingsCategory, focus = false) {
    const section = document.getElementById(sectionId(next));
    if (!section) return;
    if (focus) section.focus({ preventScroll: true });
    section.scrollIntoView({ block: 'start' });
    anchor.current = { category: next, ...anchorPosition(section) };
    setActive(next);
  }

  useLayoutEffect(() => {
    const enteredDegraded = degraded && !wasDegraded.current;
    wasDegraded.current = degraded;
    const previous = requestedCategory.current;
    requestedCategory.current = category;
    const target = enteredDegraded ? 'data' : category;
    if (enteredDegraded) void navigate({ search: { category: 'data' }, replace: true });
    if (enteredDegraded || category !== previous) {
      if (target) {
        enteringAnchor.current = target;
        jumpTo(target);
        // 浏览器后退会在区块挂载后恢复自己的滚动位置。
        const frame = window.requestAnimationFrame(() => {
          if (enteringAnchor.current !== target) return;
          enteringAnchor.current = undefined;
          jumpTo(target);
        });
        return () => window.cancelAnimationFrame(frame);
      }
      anchor.current = undefined;
      window.scrollTo(0, 0);
      setActive('business-day');
    }
  }, [category, degraded, navigate]);

  useLayoutEffect(() => {
    const main = content.current;
    if (!main) return;
    const sectionNodes = sections.flatMap(({ category }) => {
      const node = main.querySelector<HTMLElement>('#' + sectionId(category));
      return node ? [{ category, node }] : [];
    });
    function readLayout() {
      const scrollY = window.scrollY;
      return {
        scrollY,
        documentHeight: document.documentElement.scrollHeight,
        viewportHeight: window.innerHeight,
        positions: sectionNodes.map(({ category, node }) => ({ category, top: node.getBoundingClientRect().top + scrollY })),
      };
    }
    let layout = readLayout();
    function updateActive(scrollY: number) {
      const atBottom = scrollY > 0 && Math.ceil(scrollY + layout.viewportHeight) >= layout.documentHeight;
      const current = layout.positions.findLast(({ top }) => top <= scrollY + 32);
      setActive(atBottom ? 'data' : current?.category ?? 'business-day');
    }
    function updateLayout() {
      layout = readLayout();
      const pinned = anchor.current;
      if (pinned) {
        const position = layout.positions.find(({ category }) => category === pinned.category);
        if (position) {
          // 区块读回与窗口尺寸变化都可能触发浏览器滚动锚定。
          if (Math.round(position.top) !== pinned.sectionTop || layout.documentHeight !== pinned.documentHeight ||
            layout.viewportHeight !== pinned.viewportHeight || enteringAnchor.current === pinned.category) {
            jumpTo(pinned.category);
            return;
          }
          if (layout.scrollY === pinned.scrollY) return;
        }
        anchor.current = undefined;
      }
      updateActive(layout.scrollY);
    }
    function onScroll() {
      // 用户接管后，滚动只需用布局观察器已记录的区块位置。
      if (anchor.current) updateLayout();
      else updateActive(window.scrollY);
    }
    function releaseAnchor() {
      anchor.current = undefined;
      enteringAnchor.current = undefined;
    }
    const interactionEvents = ['pointerdown', 'wheel', 'keydown'];
    const resize = new ResizeObserver(updateLayout);
    resize.observe(document.body);
    for (const { node } of sectionNodes) resize.observe(node);
    for (const event of interactionEvents) window.addEventListener(event, releaseAnchor, { passive: true, capture: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', updateLayout);
    return () => {
      resize.disconnect();
      for (const event of interactionEvents) window.removeEventListener(event, releaseAnchor, true);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', updateLayout);
    };
  }, []);

  return <>
    {restart.state === 'offline' && <div className="settings-restart-connection">
      <DesignConnectionBanner state={{ kind: 'offline', dataUpdatedAt: planningSpace.dataUpdatedAt,
        retry: () => void restart.checkConnection(), retrying: restart.checking }} />
    </div>}
    <main className="page-frame settings-frame stack">
      <header className="settings-title">
        <h1 className="page-title">设置</h1>
        <div role="status" className={cached ? undefined : 'sr-only'}>
          {cached && <><UiStatusPill kind="warning">缓存数据</UiStatusPill><span className="sr-only">可能已过期。</span></>}
        </div>
        {onboarding && (settings.passed === 4
          ? <Button variant="pill-primary" disabled={!progress.data || progress.isError || restart.busy || finish.isPending}
              onClick={() => finish.mutate(true, { onError: () => void settings.refresh() })}>
              设置完成，返回引导
            </Button>
          : <nav className="settings-welcome-breadcrumb" aria-label={`首次引导 › 设置 ${settings.passed}/4`}>
              <House size={13} aria-hidden="true" /><Link to="/welcome" search={{}} state={{ welcomeReturn: true }}>首次引导</Link>
              <ChevronRight size={12} aria-hidden="true" /><span aria-current="page">设置 {settings.passed}/4</span>
            </nav>)}
      </header>
      {onboarding && <Feedback error={finish.error ?? progress.error} retry={!degraded && progress.isError ? () => void progress.refetch() : undefined} />}
      {degraded && <div className="settings-problem" role="status">
        <TriangleAlert size={16} aria-hidden="true" />数据库暂时不可用，依赖数据库的设置无法读取或修改。
      </div>}
      <div className="settings-grid">
        <nav className="sticky-sidebar settings-nav" aria-label="设置分类">
          {sections.map(({ category: key, title }) => <a key={key} href={'#' + sectionId(key)}
            aria-current={key === active ? 'location' : undefined} onClick={event => {
              if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
              event.preventDefault();
              jumpTo(key, true);
            }}>
            <span>{title}</span>
            {onboarding && <span className="settings-check" data-passed={settings.issues[key] === null}>
              {settings.issues[key] ?? <Check size={15} role="img" aria-label="通过" />}
            </span>}
            {key === active && <ChevronRight className="settings-active-chevron" size={14} aria-hidden="true" />}
          </a>)}
        </nav>
        <div className="settings-sections" ref={content}>
          {sections.map(({ category: key, title }) => <section key={key} id={sectionId(key)} tabIndex={-1}
            aria-label={title} className="stack">
            {key === 'business-day' && <BusinessDayPanel key={workspace.generation} canChange={connected && !degraded && !restart.busy && !workspace.readOnly} degraded={degraded} />}
            {key === 'ai' && <IntegrationPanel connected={connected && !restart.busy} />}
            {key === 'local-service' && <RuntimePanel connected={connected && !restart.busy} onboarding={onboarding} />}
            {key === 'data' && <PlanningSpacePanel read={planningSpace} current={currentPlanning.data?.data.data}
              pid={pid} verified={planningVerified} degraded={degraded} onboarding={onboarding} restart={restart} />}
          </section>)}
        </div>
      </div>
    </main>
  </>;
}
