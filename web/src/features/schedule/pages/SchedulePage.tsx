import { Link } from '@tanstack/react-router';
import { ChevronRight, House, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { queryClient } from '../../../app/providers';
import { EntryPill, UiStatusPill } from '../../../components/common/DesignPills';
import { Dialog } from '../../../components/common/Dialog';
import { Button } from '../../../components/ui/button';
import { useGetHealth } from '../../settings/api/health';
import { useWelcomeProgress } from '../../setup/api/setup';
import { schedulePageQueryKey, useGetSchedulePage } from '../api/schedule';
import { SchedulePreferencesDialog } from '../components/SchedulePreferencesDialog';
import { ScheduleWeekMatrix } from '../components/ScheduleWeekMatrix';
import type { GridLocation } from '../components/scheduleCellDraft';
import {
  ScheduleConnectionBanner, ScheduleLeaveConfirmation, ScheduleReadState, ScheduleToast,
  useScheduleLeaveConfirmation, useScheduleToast,
} from '../components/ScheduleStates';
import { useScheduleConnection } from '../hooks/useScheduleConnection';
import { TagManager } from '../components/TagManager';
import { applySuggestions, gridSuggestions, hour, restoreHours, setGridColumn } from '../components/templateGrid';
import type { SchedulePageVO } from '../types/schedule';
import { useScheduleTemplateDraft } from '../hooks/useScheduleTemplateDraft';
import './SchedulePage.css';

export function SchedulePage() {
  const schedule = useGetSchedulePage({ refetchInterval: 15000 });
  const data = schedule.data?.data.data;
  const health = useGetHealth(undefined, false);
  const status = health.data?.data.data;
  const welcome = useWelcomeProgress(status?.status === 'UP' && !health.isError, status?.pid);
  const onboarding = welcome.data && !welcome.data.completedAt;

  async function readLatest() {
    const latest = await schedule.refetch({ throwOnError: true, cancelRefetch: false });
    if (!latest.data) throw new Error('读取作息失败。');
    return latest.data.data.data;
  }

  const { space, suspended, connectionBanner, identityError, retry } = useScheduleConnection({
    error: schedule.error, dataUpdatedAt: schedule.dataUpdatedAt, reload: readLatest,
  });
  return <main className="ui-theme schedule-page">
    <ScheduleConnectionBanner state={connectionBanner} />
    <ScheduleReadState pending={schedule.isPending || (!!data && !space && !identityError)} fetching={schedule.isFetching}
      error={!data ? schedule.error ?? undefined : identityError ?? undefined} retry={() => void retry().catch(() => {})} />
    {space && <ScheduleWorkspace key={space} space={space} pid={status?.pid} data={data} readLatest={readLatest}
      suspended={suspended} onboarding={!!onboarding} />}
  </main>;
}

function ScheduleWorkspace({ space, pid, data, readLatest, suspended, onboarding }: {
  space: string;
  pid?: number;
  data: SchedulePageVO | undefined;
  readLatest: () => Promise<SchedulePageVO>;
  suspended: boolean;
  onboarding: boolean;
}) {
  const [panel, setPanel] = useState<'tags' | 'preferences' | 'restore'>();
  const [highlighted, setHighlighted] = useState<GridLocation>();
  const { toast, showToast, dismissToast } = useScheduleToast();
  const template = useScheduleTemplateDraft(space, pid, data, readLatest, showToast);
  const phase = template.phase;
  const busy = phase === 'saving' || template.reading;
  const disabled = suspended || busy || phase !== 'draft';
  const showSaveBar = !!template.changes || phase !== 'draft';
  const shouldGuard = showSaveBar || template.cellDirty;
  const blocker = useScheduleLeaveConfirmation(shouldGuard);
  const current = template.current;
  const grid = current?.grid;
  const suggestions = data && !data.configured && current
    ? gridSuggestions(data.activityTags, current.boundary, current.grid.base) : [];
  const canRestore = grid && [grid.base, ...Object.values(grid.overrides)]
    .some(cells => cells?.some(cell => cell.end - cell.start !== hour));
  const close = () => setPanel(undefined);

  function savedPreferences() {
    close();
    showToast({ kind: 'success', message: '时长与偏好已保存' });
    void queryClient.invalidateQueries({ queryKey: schedulePageQueryKey() });
  }

  return <>
    {data && current && <>
      <header className="schedule-heading">
        <div className="schedule-title-group">
          <h1>作息</h1>
          <span role="status" className="inline-flex">
            {suspended ? <UiStatusPill kind="readonly">只读</UiStatusPill>
              : phase === 'saving' ? <UiStatusPill kind="saving">保存中</UiStatusPill>
              : phase === 'uncertain' || phase === 'retry' ? <UiStatusPill kind="uncertain">待核实</UiStatusPill>
              : phase === 'conflict' ? <UiStatusPill kind="conflict">有冲突</UiStatusPill>
              : template.changes ? <UiStatusPill kind="dirty">{template.changes} 处未保存</UiStatusPill>
              : template.cellDirty ? <UiStatusPill kind="dirty">格内有未应用改动</UiStatusPill>
              : !data.configured ? <UiStatusPill kind="missing">未配置</UiStatusPill>
              : <UiStatusPill kind="saved">已保存</UiStatusPill>}
          </span>
          {onboarding && <nav className="schedule-welcome-breadcrumb" aria-label="首次引导 › 作息">
            <House size={13} aria-hidden="true" /><Link to="/welcome" search={{}} state={{ welcomeReturn: true }}>首次引导</Link>
            <ChevronRight size={12} aria-hidden="true" /><span aria-current="page">作息</span>
          </nav>}
        </div>
        <div className="schedule-page-actions">
          {suggestions.length > 0 && <Button variant="pill-primary" disabled={disabled || template.cellDirty}
            onClick={() => {
              template.editCell(undefined);
              template.change(setGridColumn(current.grid, 0, applySuggestions(current.grid.base, suggestions)));
            }}>
            采用建议
          </Button>}
          {canRestore && <Button variant="pill-neutral" disabled={disabled || template.cellDirty} onClick={() => setPanel('restore')}>恢复整点网格</Button>}
          <EntryPill tone="tags" disabled={suspended} onClick={() => setPanel('tags')}>活动标签</EntryPill>
          <EntryPill tone="prefs" disabled={suspended} onClick={() => setPanel('preferences')}>时长与偏好</EntryPill>
        </div>
      </header>
      <ScheduleWeekMatrix grid={current.grid} boundary={current.boundary} tags={data.activityTags}
        suggestions={suggestions} disabled={disabled} highlighted={highlighted} removedOverrides={current.removed}
        cellDraft={template.cell} cellDirty={template.cellDirty} editCell={template.editCell} setCell={template.setCell}
        focusForCell={template.focusForCell} rememberCellFocus={template.rememberCellFocus}
        onChange={template.change} addOverride={template.addOverride}
        removeOverride={template.removeOverride} undoOverride={template.undoOverride} />
      {(showSaveBar || !data.configured) && <section className="schedule-save-bar" aria-label="保存作息">
        <div className="schedule-save-info">
          {busy && <LoaderCircle size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {!busy && <span className="schedule-save-dot" data-phase={phase} aria-hidden="true" />}
          <strong>{phase === 'saving' ? '正在保存'
            : phase === 'uncertain' ? '结果待核实'
            : phase === 'retry' ? '已读回当前数据'
            : phase === 'conflict' ? '作息已在其他位置更新'
            : template.changes ? `${template.changes} 处未保存` : template.cellDirty ? '格内有未应用改动' : '未配置'}</strong>
        </div>
        {phase !== 'saving' && <div className="schedule-save-actions">
          {shouldGuard && <Button size="sm" variant="ghost" disabled={busy} onClick={template.reset}>
            {phase === 'draft' ? '放弃' : phase === 'conflict' ? '放弃改动' : '取消'}
          </Button>}
          {(phase === 'draft' || phase === 'retry' || phase === 'uncertain') && <Button size="sm" disabled={suspended || busy || template.cellDirty || phase === 'uncertain'}
            onClick={() => void template.save(phase === 'retry')}>{phase === 'draft' ? '保存作息' : '按原请求重试'}</Button>}
          {(phase === 'uncertain' || phase === 'conflict') && <Button size="sm" disabled={suspended || busy}
            onClick={() => void template.recover()}>读回作息</Button>}
        </div>}
      </section>}
      {panel === 'preferences' && <SchedulePreferencesDialog settings={data.settings} repetitionSettings={data.repetitionSettings}
        suspended={suspended} readLatest={readLatest} close={close} saved={savedPreferences} />}
      {panel === 'tags' && <TagManager close={close} reload={readLatest} page={data} grid={current.grid} boundary={current.boundary}
        locate={location => { close(); setHighlighted({ ...location }); }} suspended={suspended} />}
      {panel === 'restore' && <Dialog title="恢复整点网格？" close={close} design>
        <p className="schedule-muted">全部格子重新对齐为以日界点为基准的每小时一格。每格取该小时开始时刻的活动，保存后才生效。</p>
        <div className="row justify-end"><Button variant="outline" onClick={close}>取消</Button>
          <Button disabled={disabled || template.cellDirty} onClick={() => {
            template.editCell(undefined);
            template.change(restoreHours(current.grid));
            close();
          }}>恢复</Button></div>
      </Dialog>}
    </>}
    <ScheduleLeaveConfirmation blocker={blocker} discard={template.reset} />
    <ScheduleToast toast={toast} dismiss={dismissToast} />
  </>;
}
