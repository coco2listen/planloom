import { ChevronRight, TriangleAlert } from 'lucide-react';
import { useContext, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { DesignConnectionBanner } from '../../../components/common/DesignFeedback';
import { UiStatusPill } from '../../../components/common/DesignPills';
import { useRestartLocalService } from '../hooks/useRestartLocalService';
import { useGetPlanningSpace } from '../../setup/api/setup';
import { useGetHealth, useServiceUnavailable } from '../../../app/service-health';
import { WorkspaceAdmissionContext } from '../../../app/workspace-admission';
import { BusinessDayPanel } from '../components/BusinessDayPanel';
import { PlanningSpacePanel } from '../components/PlanningSpacePanel';
import { RuntimePanel } from '../components/RuntimePanel';
import { IntegrationPanel } from '../../integration/components/IntegrationPanel';
import type { SettingsCategory } from '../../../routes/settings';
import './SettingsPage.css';

const sections: ReadonlyArray<{ category: SettingsCategory; title: string }> = [
  { category: 'business-day', title: '业务日期' },
  { category: 'ai', title: 'AI 集成' },
  { category: 'local-service', title: '本地服务' },
  { category: 'data', title: '数据存储' },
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

export function SettingsPage({ category, onCategoryChange }: {
  category?: SettingsCategory;
  onCategoryChange: (category: SettingsCategory, options?: { replace?: boolean; resetScroll?: boolean }) => void;
}) {
  const health = useGetHealth();
  const restart = useRestartLocalService(health.data?.data.data.pid);
  const planningSpace = useGetPlanningSpace();
  const degraded = health.data?.data.data.status === 'DEGRADED';
  const connected = health.isSuccess;
  const workspace = useContext(WorkspaceAdmissionContext);
  const cached = useServiceUnavailable() && planningSpace.data !== undefined && restart.state !== 'offline';
  const pid = health.data?.data.data.pid;
  const currentPlanning = useGetPlanningSpace({ pid, enabled: connected && pid !== undefined });
  const workspaceReady = workspace.workspace !== undefined && !workspace.readOnly;
  const unavailableWorkspace = currentPlanning.data?.data.data.status === 'UNAVAILABLE';
  const planningVerified = connected && currentPlanning.isSuccess && (workspaceReady || degraded || unavailableWorkspace);
  const [active, setActive] = useState<SettingsCategory>(degraded ? 'data' : category ?? 'business-day');
  const content = useRef<HTMLDivElement>(null);
  const wasDegraded = useRef(false);
  const requestedCategory = useRef<SettingsCategory | undefined>(undefined);
  const anchor = useRef<({ category: SettingsCategory } & ReturnType<typeof anchorPosition>) | undefined>(undefined);
  const scrollSelection = useRef<SettingsCategory | undefined>(undefined);
  const enteringAnchor = useRef<SettingsCategory | undefined>(undefined);

  function jumpTo(next: SettingsCategory, focus = false) {
    const section = document.getElementById(sectionId(next));
    if (!section) return;
    if (focus) section.focus({ preventScroll: true });
    section.scrollIntoView({ block: 'start', behavior: 'instant' });
    anchor.current = { category: next, ...anchorPosition(section) };
    setActive(next);
  }

  useLayoutEffect(() => {
    const enteredDegraded = degraded && !wasDegraded.current;
    wasDegraded.current = degraded;
    const previous = requestedCategory.current;
    requestedCategory.current = category;
    if (!enteredDegraded && category && scrollSelection.current === category) {
      scrollSelection.current = undefined;
      return;
    }
    const target = enteredDegraded ? 'data' : category;
    if (enteredDegraded) onCategoryChange('data', { replace: true });
    if (enteredDegraded || category !== previous) {
      if (target) {
        enteringAnchor.current = target;
        jumpTo(target, true);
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
  }, [category, degraded, onCategoryChange]);

  const syncScrolledCategory = useEffectEvent((next: SettingsCategory) => {
    if (next === category || scrollSelection.current === next) return;
    scrollSelection.current = next;
    onCategoryChange(next, { replace: true, resetScroll: false });
  });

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
        categoryOffset: sectionNodes.length ? Number.parseFloat(getComputedStyle(sectionNodes[0].node).scrollMarginTop) : 0,
        positions: sectionNodes.map(({ category, node }) => ({ category, top: node.getBoundingClientRect().top + scrollY })),
      };
    }
    let layout = readLayout();
    function updateActive(scrollY: number, syncUrl = false) {
      const atBottom = scrollY > 0 && Math.ceil(scrollY + layout.viewportHeight) >= layout.documentHeight - 1;
      const current = layout.positions.findLast(({ top }) => top <= scrollY + layout.categoryOffset + 16);
      const next = atBottom ? 'data' : current?.category ?? 'business-day';
      setActive(next);
      if (syncUrl) syncScrolledCategory(next);
    }
    function updateLayout() {
      layout = readLayout();
      const pinned = anchor.current;
      if (pinned) {
        const position = layout.positions.find(({ category }) => category === pinned.category);
        if (position) {
          // 区块读回与窗口尺寸变化都可能触发浏览器滚动锚定。
          if (Math.round(position.top) !== pinned.sectionTop || layout.documentHeight !== pinned.documentHeight ||
            layout.viewportHeight !== pinned.viewportHeight || Math.abs(layout.scrollY - pinned.scrollY) > 1 ||
            enteringAnchor.current === pinned.category) {
            jumpTo(pinned.category);
            return;
          }
          // 缩放取整和前一次键盘滚动的尾帧可能留下 1 px 偏差。
          return;
        }
        anchor.current = undefined;
      }
      updateActive(layout.scrollY);
    }
    function onScroll() {
      // 用户接管后，滚动只需用布局观察器已记录的区块位置。
      if (anchor.current) updateLayout();
      else updateActive(window.scrollY, true);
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
    <main className="page-frame settings-frame settings-surface stack">
      <h1 className="sr-only">设置</h1>
      <div className={cached ? 'settings-cache-notice' : 'sr-only'} role="status">
        {cached && <UiStatusPill kind="warning">缓存数据</UiStatusPill>}
      </div>
      {degraded && <div className="settings-problem" role="status">
        <TriangleAlert size={16} aria-hidden="true" />数据库不可用
      </div>}
      <div className="settings-grid">
        <nav className="sticky-sidebar settings-nav" aria-label="设置分类">
          {sections.map(({ category: key, title }) => <a key={key} href={'?category=' + key}
            aria-current={key === active ? 'location' : undefined} onClick={event => {
              if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
              event.preventDefault();
              scrollSelection.current = undefined;
              if (category === key) jumpTo(key, true);
              else onCategoryChange(key, { resetScroll: false });
            }}>
            <span>{title}</span>
            {key === active && <ChevronRight className="settings-active-chevron" size={14} aria-hidden="true" />}
          </a>)}
        </nav>
        <div className="settings-sections" ref={content}>
          {sections.map(({ category: key, title }) => <section key={key} id={sectionId(key)} tabIndex={-1}
            aria-label={title} data-selected={key === active && category === key || undefined} className="stack">
            {key === 'business-day' && <BusinessDayPanel key={workspace.generation} workspaceReady={workspaceReady}
              canChange={workspaceReady && !restart.busy} degraded={degraded} />}
            {key === 'ai' && <IntegrationPanel connected={connected && !restart.busy} />}
            {key === 'local-service' && <RuntimePanel connected={connected && !restart.busy} />}
            {key === 'data' && <PlanningSpacePanel read={planningSpace} current={currentPlanning}
              pid={pid} verified={planningVerified} degraded={degraded} restart={restart} />}
          </section>)}
        </div>
      </div>
    </main>
  </>;
}
