import { useServiceUnavailable } from '../../../app/service-health';
import { BusinessDayPanel } from '../components/BusinessDayPanel';

export function SettingsPage() {
  const unavailable = useServiceUnavailable();
  return <main className="page-frame relative max-w-[1184px] pt-8 max-lg:px-4 gap-4 stack [&_.section-title]:text-[var(--text-lg)] [&_.section-title]:leading-[var(--leading-lg)] [&_[data-variant=default][data-slot=button]]:text-[var(--color-settings-action-ink)] [&_[data-variant=default][data-slot=button]]:bg-[var(--color-settings-action-fill)] [&_[data-variant=default][data-slot=button]]:border-[var(--color-settings-action-border)] [&_[data-variant=outline][data-slot=button]]:text-[var(--color-settings-action-ink)] [&_[data-variant=outline][data-slot=button]]:bg-[var(--color-settings-action-fill)] [&_[data-variant=outline][data-slot=button]]:border-[var(--color-settings-action-border)]">
    <h1 className="sr-only">设置</h1>
    <div className="grid grid-cols-1 lg:grid-cols-[208px_minmax(0,1fr)] gap-4 lg:gap-10">
      <nav className="sticky-sidebar grid gap-1 max-lg:sticky max-lg:top-0 max-lg:z-1 max-lg:grid-cols-4 max-lg:py-1 max-lg:bg-[var(--color-background)]" aria-label="设置分类">
        <a href="#settings-business-day" aria-current="location"
          className="flex items-center max-lg:justify-center gap-1 py-2 px-3 max-lg:px-1 max-lg:text-center rounded-[var(--radius-md)] aria-[current=location]:bg-[var(--color-settings-action-fill)] aria-[current=location]:text-[var(--color-settings-action-ink)] aria-[current=location]:font-medium">业务日期</a>
      </nav>
      <div className="grid gap-8 min-w-0">
        <section id="settings-business-day" aria-label="业务日期" className="stack content-start gap-2 min-w-0 scroll-mt-[58px] lg:scroll-mt-4">
          <BusinessDayPanel canChange={!unavailable} />
        </section>
      </div>
    </div>
  </main>;
}
