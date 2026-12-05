import { useServiceUnavailable } from '../../../app/service-health';
import { BusinessDayPanel } from '../components/BusinessDayPanel';
import './SettingsPage.css';

export function SettingsPage() {
  const unavailable = useServiceUnavailable();
  return <main className="page-frame settings-frame settings-surface stack">
    <h1 className="sr-only">设置</h1>
    <div className="settings-grid">
      <nav className="sticky-sidebar settings-nav" aria-label="设置分类">
        <a href="#settings-business-day" aria-current="location">业务日期</a>
      </nav>
      <div className="settings-sections">
        <section id="settings-business-day" aria-label="业务日期" className="stack">
          <BusinessDayPanel canChange={!unavailable} />
        </section>
      </div>
    </div>
  </main>;
}
