import { ChevronRight, TriangleAlert } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { DesignConnectionBanner } from '../../../components/common/DesignFeedback';
import { useRestartLocalService } from '../hooks/useRestartLocalService';
import { useGetPlanningSpace } from '../../setup/api/setup';
import { useGetHealth } from '../api/health';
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
  const connected = Boolean(health.data) && !health.isError;
  const [active, setActive] = useState<SettingsCategory>(degraded ? 'data' : category ?? 'business-day');
  const content = useRef<HTMLDivElement>(null);
  const wasDegraded = useRef(false);
  const requestedCategory = useRef<SettingsCategory | undefined>(undefined);
  const anchor = useRef<({ category: SettingsCategory } & ReturnType<typeof anchorPosition>) | undefined>(undefined);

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
    if (enteredDegraded) {
      jumpTo('data');
      void navigate({ search: { category: 'data' }, replace: true });
    } else if (category !== previous) {
      if (category) jumpTo(category);
      else {
        anchor.current = undefined;
        window.scrollTo(0, 0);
        setActive('business-day');
      }
    }
  }, [category, degraded, navigate]);

  useLayoutEffect(() => {
    const main = content.current;
    if (!main) return;
    function update() {
      const pinned = anchor.current;
      if (pinned) {
        const section = document.getElementById(sectionId(pinned.category));
        if (section) {
          const position = anchorPosition(section);
          // 区块读回可能改变布局并让浏览器调整滚动位置，此时保留显式请求的锚点。
          if (position.sectionTop !== pinned.sectionTop || position.documentHeight !== pinned.documentHeight ||
            position.viewportHeight !== pinned.viewportHeight) {
            jumpTo(pinned.category);
            return;
          }
          if (position.scrollY === pinned.scrollY) return;
        }
        anchor.current = undefined;
      }
      const atBottom = window.scrollY > 0 &&
        Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight;
      const current = sections.findLast(({ category }) =>
        (document.getElementById(sectionId(category))?.getBoundingClientRect().top ?? Infinity) <= 32);
      setActive(atBottom ? 'data' : current?.category ?? 'business-day');
    }
    function releaseAnchor() {
      anchor.current = undefined;
    }
    const interactionEvents = ['pointerdown', 'wheel', 'keydown'];
    const resize = new ResizeObserver(update);
    for (const section of main.children) resize.observe(section);
    for (const event of interactionEvents) window.addEventListener(event, releaseAnchor, { passive: true, capture: true });
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      resize.disconnect();
      for (const event of interactionEvents) window.removeEventListener(event, releaseAnchor, true);
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return <>
    {restart.state === 'offline' && <div className="settings-restart-connection">
      <DesignConnectionBanner state={{ kind: 'offline', dataUpdatedAt: planningSpace.dataUpdatedAt,
        retry: () => void restart.checkConnection(), retrying: restart.checking }} />
    </div>}
    <main className="page-frame settings-frame stack">
      <h1 className="page-title">设置</h1>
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
            {title}{key === active && <ChevronRight size={14} aria-hidden="true" />}
          </a>)}
        </nav>
        <div className="settings-sections" ref={content}>
          {sections.map(({ category: key, title }) => <section key={key} id={sectionId(key)} tabIndex={-1}
            aria-label={title} className="stack">
            {key === 'business-day' && <BusinessDayPanel canChange={connected && !degraded && !restart.busy} degraded={degraded} />}
            {key === 'ai' && <IntegrationPanel connected={connected && !restart.busy} />}
            {key === 'local-service' && <RuntimePanel connected={connected && !restart.busy} />}
            {key === 'data' && <PlanningSpacePanel read={planningSpace} connected={connected} degraded={degraded} restart={restart} />}
          </section>)}
        </div>
      </div>
    </main>
  </>;
}
