import { LoaderCircle } from 'lucide-react';
import { useContext, useRef, useState } from 'react';
import { queryClient } from '../../../app/providers';
import { UiStatusPill } from '../../../components/common/DesignPills';
import { Dialog } from '../../../components/common/Dialog';
import { Button } from '../../../components/ui/button';
import { WorkspaceAdmissionContext } from '../../../app/workspace-admission';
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

type SchedulePanel = 'tags' | 'preferences' | 'restore';

export function SchedulePage() {
  const admission = useContext(WorkspaceAdmissionContext);
  const schedule = useGetSchedulePage({ enabled: admission.ready, refetchInterval: 15000 });
  const data = schedule.data?.data.data;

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
    <ScheduleReadState pending={schedule.isPending && (admission.ready || (!connectionBanner && !identityError))} fetching={schedule.isFetching}
      error={!data ? schedule.error ?? undefined : identityError ?? undefined} retry={() => void retry().catch(() => {})} />
    {space && <ScheduleWorkspace key={space} space={space} pid={admission.workspace?.pid} data={data} readLatest={readLatest}
      suspended={suspended} />}
  </main>;
}

function ScheduleWorkspace({ space, pid, data, readLatest, suspended }: {
  space: string;
  pid?: number;
  data: SchedulePageVO | undefined;
  readLatest: () => Promise<SchedulePageVO>;
  suspended: boolean;
}) {
  const [panel, setPanel] = useState<{ name: SchedulePanel; open: boolean; session: number; completed?: boolean }>();
  const activePanel = useRef<SchedulePanel>(undefined);
  const tagsTrigger = useRef<HTMLButtonElement>(null);
  const [highlighted, setHighlighted] = useState<GridLocation>();
  const { toast, showToast, dismissToast } = useScheduleToast();
  const template = useScheduleTemplateDraft(space, pid, data, readLatest, showToast);
  const phase = template.phase;
  const busy = phase === 'saving' || template.reading;
  const disabled = suspended || busy || phase !== 'draft';
  const showSaveBar = !!template.changes || template.cellDirty || phase !== 'draft';
  const shouldGuard = showSaveBar;
  const blocker = useScheduleLeaveConfirmation(shouldGuard);
  const current = template.current;
  const grid = current?.grid;
  const suggestions = data && !data.configured && current
    ? gridSuggestions(data.activityTags, current.boundary, current.grid.base) : [];
  const canRestore = grid && [grid.base, ...Object.values(grid.overrides)]
    .some(cells => cells?.some(cell => cell.end - cell.start !== hour));

  function showPanel(name: SchedulePanel) {
    activePanel.current = name;
    setPanel(current => ({
      name,
      open: true,
      session: (current?.session ?? 0) + (current?.completed ? 1 : 0),
    }));
  }

  function closePanel(completed: boolean) {
    activePanel.current = undefined;
    setPanel(current => current?.open ? { ...current, open: false, completed } : current);
  }

  const close = () => closePanel(false);

  function clearPanel(name: SchedulePanel) {
    setPanel(current => current?.name === name && !current.open ? undefined : current);
  }

  const restorePanelFocus = () => !activePanel.current;

  function savedPreferences() {
    closePanel(true);
    showToast({ kind: 'success', message: '时长与偏好已保存' });
    void queryClient.invalidateQueries({ queryKey: schedulePageQueryKey() });
  }

  return <>
    {data && current && <>
      <header className="schedule-heading">
        <div className="schedule-title-group">
          <h1 className="sr-only">作息</h1>
          <span role="status" className="inline-flex">
            {suspended ? <UiStatusPill kind="readonly">只读</UiStatusPill>
              : phase === 'saving' ? <UiStatusPill kind="saving">保存中</UiStatusPill>
              : phase === 'uncertain' || phase === 'retry' ? <UiStatusPill kind="uncertain">待核实</UiStatusPill>
              : phase === 'conflict' ? <UiStatusPill kind="conflict">有冲突</UiStatusPill>
              : showSaveBar ? null
              : !data.configured ? <UiStatusPill kind="missing">未配置</UiStatusPill>
              : <UiStatusPill kind="saved">已保存</UiStatusPill>}
          </span>
        </div>
        <div className="schedule-page-actions">
          {suggestions.length > 0 && <Button variant="pill-primary" disabled={disabled || template.cellDirty}
            onClick={() => {
              template.editCell(undefined);
              template.change(setGridColumn(current.grid, 0, applySuggestions(current.grid.base, suggestions)));
            }}>
            采用建议
          </Button>}
          {canRestore && <Button className="schedule-restore schedule-restore-top" variant="ghost" disabled={disabled || template.cellDirty} onClick={() => showPanel('restore')}>恢复整点网格</Button>}
          <Button ref={tagsTrigger} variant="pill-neutral" disabled={suspended} onClick={() => showPanel('tags')}>活动标签</Button>
          <Button variant="pill-neutral" disabled={suspended} onClick={() => showPanel('preferences')}>时长与偏好</Button>
        </div>
      </header>
      <ScheduleWeekMatrix restoreAction={canRestore ? <Button className="schedule-restore" type="button" variant="ghost" size="sm"
        disabled={disabled || template.cellDirty} onClick={() => showPanel('restore')}>恢复整点网格</Button> : null}
        grid={current.grid} boundary={current.boundary} tags={data.activityTags}
        suggestions={suggestions} disabled={disabled} highlighted={highlighted} removedOverrides={current.removed}
        cellDraft={template.cell} cellDirty={template.cellDirty} editCell={template.editCell} setCell={template.setCell}
        focusForCell={template.focusForCell} rememberCellFocus={template.rememberCellFocus}
        onChange={template.change} applyCell={template.applyCell} addOverride={template.addOverride}
        removeOverride={template.removeOverride} undoOverride={template.undoOverride} />
      {(showSaveBar || !data.configured) && <section className="schedule-save-bar" aria-label="保存作息">
        <div className="schedule-save-info" role="status">
          {busy && <LoaderCircle size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {!busy && <span className="schedule-save-dot" data-phase={phase} aria-hidden="true" />}
          <strong>{phase === 'saving' ? '正在保存'
            : phase === 'uncertain' ? '结果待核实'
            : phase === 'retry' ? '已读回当前数据'
            : phase === 'conflict' ? '作息已在其他位置更新'
            : <>{template.changes ? `${template.changes} 处未保存` : template.cellDirty ? '格内有未应用改动' : '未配置'}
              {!!template.changes && template.cellDirty && <small>格内有未应用改动</small>}</>}</strong>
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
      {panel?.name === 'preferences' && <SchedulePreferencesDialog key={panel.session} settings={data.settings} repetitionSettings={data.repetitionSettings}
        open={panel.open} close={close} onClosed={() => clearPanel('preferences')} restoreFocus={restorePanelFocus}
        suspended={suspended} readLatest={readLatest} saved={savedPreferences} />}
      {panel?.name === 'tags' && <TagManager open={panel.open} close={close} onClosed={() => clearPanel('tags')} restoreFocus={restorePanelFocus}
        reload={readLatest} page={data} grid={current.grid} boundary={current.boundary}
        locate={location => { close(); setHighlighted({ ...location }); }} suspended={suspended} />}
      {panel?.name === 'restore' && <Dialog title="恢复整点网格？" open={panel.open} close={close} onClosed={() => clearPanel('restore')} design
        restoreFocus={() => {
          if (!restorePanelFocus()) return false;
          if (canRestore) return true;
          tagsTrigger.current?.focus({ preventScroll: true });
          return false;
        }}>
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
