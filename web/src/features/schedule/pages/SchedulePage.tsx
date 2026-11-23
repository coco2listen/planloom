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
import { ScheduleWeekMatrix, type GridLocation } from '../components/ScheduleWeekMatrix';
import {
  ScheduleConnectionBanner, ScheduleLeaveConfirmation, ScheduleReadState, ScheduleToast,
  useScheduleLeaveConfirmation, useScheduleToast,
} from '../components/ScheduleStates';
import { useScheduleConnection } from '../hooks/useScheduleConnection';
import { TagManager } from '../components/TagManager';
import { applySuggestions, gridBoundaries, gridSuggestions, restoreHours, setGridColumn } from '../components/templateGrid';
import { useScheduleTemplateDraft } from '../hooks/useScheduleTemplateDraft';
import './SchedulePage.css';

export function SchedulePage() {
  const [panel, setPanel] = useState<'tags' | 'preferences' | 'restore'>();
  const [highlighted, setHighlighted] = useState<GridLocation>();
  const schedule = useGetSchedulePage({ refetchInterval: 15000 });
  const data = schedule.data?.data.data;
  const health = useGetHealth(undefined, false);
  const status = health.data?.data.data;
  const welcome = useWelcomeProgress(status?.status === 'UP' && !health.isError, status?.pid);
  const onboarding = welcome.data && !welcome.data.completedAt;
  const { toast, showToast, dismissToast } = useScheduleToast();

  async function readLatest() {
    const latest = await schedule.refetch({ throwOnError: true, cancelRefetch: false });
    if (!latest.data) throw new Error('读取作息失败。');
    return latest.data.data.data;
  }

  const { suspended, connectionBanner } = useScheduleConnection({
    error: schedule.error, dataUpdatedAt: schedule.dataUpdatedAt, reload: readLatest,
  });
  const template = useScheduleTemplateDraft(data, readLatest, showToast);
  const phase = template.phase;
  const busy = phase === 'saving' || template.reading;
  const disabled = suspended || busy || phase !== 'draft';
  const shouldGuard = !!template.changes || phase !== 'draft';
  const blocker = useScheduleLeaveConfirmation(shouldGuard);
  const current = template.current;
  const grid = current?.grid;
  const suggestions = data && !data.configured && current
    ? gridSuggestions(data.activityTags, current.boundary, current.grid.base) : [];
  const canRestore = grid && [grid.base, ...Object.values(grid.overrides)].some(cells => cells && gridBoundaries(cells).length > 0);
  const close = () => setPanel(undefined);

  function savedPreferences() {
    close();
    showToast({ kind: 'success', message: '时长与偏好已保存' });
    void queryClient.invalidateQueries({ queryKey: schedulePageQueryKey() });
  }

  return <main className="ui-theme schedule-page">
    <ScheduleConnectionBanner state={connectionBanner} />
    <ScheduleReadState pending={schedule.isPending} fetching={schedule.isFetching}
      error={!data ? schedule.error ?? undefined : undefined} retry={() => void schedule.refetch()} />
    {data && current && <>
      <header className="schedule-heading">
        <div className="schedule-title-group">
          <h1>作息</h1>
          {suspended ? <UiStatusPill kind="readonly">只读</UiStatusPill>
            : phase === 'saving' ? <UiStatusPill kind="saving">保存中</UiStatusPill>
            : phase === 'uncertain' || phase === 'retry' ? <UiStatusPill kind="uncertain">待核实</UiStatusPill>
            : phase === 'conflict' ? <UiStatusPill kind="conflict">有冲突</UiStatusPill>
            : template.changes ? <UiStatusPill kind="dirty">{template.changes} 处未保存</UiStatusPill>
            : !data.configured ? <UiStatusPill kind="missing">未配置</UiStatusPill>
            : <UiStatusPill kind="saved">已保存</UiStatusPill>}
          {onboarding && <nav className="schedule-welcome-breadcrumb" aria-label="首次引导 › 作息">
            <House size={13} aria-hidden="true" /><Link to="/welcome" search={{}}>首次引导</Link>
            <ChevronRight size={12} aria-hidden="true" /><span aria-current="page">作息</span>
          </nav>}
        </div>
        <div className="schedule-page-actions">
          {suggestions.length > 0 && <Button size="sm" disabled={disabled}
            onClick={() => template.change(setGridColumn(current.grid, 0, applySuggestions(current.grid.base, suggestions)))}>
            采用建议
          </Button>}
          {canRestore && <Button size="sm" variant="ghost" disabled={disabled} onClick={() => setPanel('restore')}>恢复整点网格</Button>}
          <EntryPill tone="tags" disabled={suspended} onClick={() => setPanel('tags')}>活动标签</EntryPill>
          <EntryPill tone="prefs" disabled={suspended} onClick={() => setPanel('preferences')}>时长与偏好</EntryPill>
        </div>
      </header>
      <ScheduleWeekMatrix grid={current.grid} boundary={current.boundary} tags={data.activityTags}
        suggestions={suggestions} disabled={disabled} highlighted={highlighted} removedOverrides={current.removed}
        onChange={template.change} addOverride={weekday => template.change(setGridColumn(current.grid, weekday, current.grid.base))}
        removeOverride={template.removeOverride} undoOverride={template.undoOverride} />
      {(shouldGuard || !data.configured) && <section className="schedule-save-bar" aria-label="保存作息">
        <div className="schedule-save-info">
          {busy && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}
          {!busy && <span className="schedule-save-dot" data-phase={phase} aria-hidden="true" />}
          <div>
            <strong>{phase === 'saving' ? '正在保存'
              : phase === 'uncertain' ? '结果待核实'
              : phase === 'retry' ? '已读回当前数据'
              : phase === 'conflict' ? '作息已在其他位置更新'
              : template.changes ? `${template.changes} 处未保存` : '未配置'}</strong>
            <div className="schedule-muted">{phase === 'saving' ? '请稍候片刻'
              : phase === 'uncertain' ? '先读回当前数据，再按原请求重试'
              : phase === 'retry' ? '可以按原请求重试，复用原请求内容和幂等键'
              : phase === 'conflict' ? '读回最新作息后再保存，保留你的改动'
              : '从保存时刻生效'}</div>
          </div>
        </div>
        {phase !== 'saving' && <div className="schedule-save-actions">
          {shouldGuard && <Button size="sm" variant="ghost" disabled={busy} onClick={template.reset}>
            {phase === 'draft' ? '放弃' : phase === 'conflict' ? '放弃改动' : '取消'}
          </Button>}
          {(phase === 'draft' || phase === 'retry' || phase === 'uncertain') && <Button size="sm" disabled={suspended || busy || phase === 'uncertain'}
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
          <Button disabled={disabled} onClick={() => { template.change(restoreHours(current.grid)); close(); }}>恢复</Button></div>
      </Dialog>}
    </>}
    <ScheduleLeaveConfirmation blocker={blocker} />
    <ScheduleToast toast={toast} dismiss={dismissToast} />
  </main>;
}
