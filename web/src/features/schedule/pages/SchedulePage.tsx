import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { UiStatusPill } from '../../../components/common/DesignPills';
import { Dialog } from '../../../components/common/Dialog';
import { UnsavedChanges, useUnsavedChanges } from '../../../components/common/UnsavedChanges';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { useDebouncedSave } from '../../../hooks/useDebouncedSave';
import type { ApiResponse } from '../../../types/api';
import { effectiveScheduleQueryKey, saveScheduleTemplate, schedulePageQueryKey, useGetSchedulePage } from '../api/schedule';
import { saveScheduleTemplateSchema } from '../api/validation';
import { SchedulePreferencesDialog } from '../components/SchedulePreferencesDialog';
import { ScheduleTemplateGrid } from '../components/ScheduleTemplateGrid';
import { cellHasChanges, type CellDraft, type GridLocation } from '../components/scheduleCellDraft';
import { DesignAlert, DesignConnectionBanner, DesignLoading, DesignToast, useDesignToast } from '../../../components/common/DesignFeedback';
import { useScheduleConnection } from '../hooks/useScheduleConnection';
import { TagManager } from '../components/TagManager';
import { applySuggestions, clockMinute, gridSuggestions, hour, readTemplateGrid, restoreHours, templatePayload, type GridCell } from '../components/templateGrid';
import type { SchedulePageVO } from '../types/schedule';
import './SchedulePage.css';

type SchedulePanel = 'tags' | 'preferences' | 'restore';

export function SchedulePage() {
  const schedule = useGetSchedulePage({ refetchInterval: 15_000 });
  const data = schedule.data?.data.data;

  async function readLatest() {
    const latest = await schedule.refetch({ throwOnError: true, cancelRefetch: false });
    if (!latest.data) throw new Error('读取作息失败。');
    return latest.data.data.data;
  }

  const { suspended, connectionBanner, retry } = useScheduleConnection({
    error: schedule.error, dataUpdatedAt: schedule.dataUpdatedAt, reload: readLatest,
  });
  return <main className="ui-theme schedule-page">
    <DesignConnectionBanner state={connectionBanner} />
    {(schedule.isPending || (!data && schedule.error && schedule.isFetching)) ? <DesignLoading />
      : !data && schedule.error ? <DesignAlert title="读取失败" action="重试" confirm={() => void retry().catch(() => {})} showIcon>请确认服务连接后重试。</DesignAlert> : null}
    {data && <ScheduleWorkspace data={data} readLatest={readLatest} suspended={suspended} />}
  </main>;
}

function ScheduleWorkspace({ data, readLatest, suspended }: {
  data: SchedulePageVO;
  readLatest: () => Promise<SchedulePageVO>;
  suspended: boolean;
}) {
  const queryClient = useQueryClient();
  const [panel, setPanel] = useState<{ name: SchedulePanel; open: boolean }>();
  const [cell, setCell] = useState<CellDraft>();
  const [draft, setDraft] = useState<{ cells: GridCell[]; boundary: number }>();
  const activePanel = useRef<SchedulePanel>(undefined);
  const tagsTrigger = useRef<HTMLButtonElement>(null);
  const [highlighted, setHighlighted] = useState<GridLocation>();
  const { toast, showToast, dismissToast } = useDesignToast();
  const boundary = draft?.boundary ?? clockMinute(data.dayBoundary.localTime);
  const cells = draft?.cells ?? readTemplateGrid(data, boundary);
  const cellDirty = cellHasChanges(cell);
  const suggestions = !data.configured && !draft ? gridSuggestions(data.activityTags, boundary, cells) : [];
  const canRestore = cells.some(cell => cell.end - cell.start !== hour);
  const save = useDebouncedSave({
    scope: 'schedule-template',
    draft,
    enabled: !suspended,
    write: ({ cells, boundary }) => saveScheduleTemplate(saveScheduleTemplateSchema.parse(templatePayload(cells, boundary))),
    confirm: async (receipt, submitted) => {
      const key = schedulePageQueryKey();
      await queryClient.cancelQueries({ queryKey: key });
      const template = receipt.data.data;
      const configured = template.baseSlots.length > 0;
      queryClient.setQueryData<ApiResponse<SchedulePageVO>>(key, cached => cached && ({
        ...cached,
        data: { ...cached.data, data: { ...cached.data.data, template: configured ? template : null, configured } },
      }));
      setDraft(latest => latest === submitted ? undefined : latest);
      void queryClient.invalidateQueries({ queryKey: effectiveScheduleQueryKey() });
    },
  });
  const blocker = useUnsavedChanges(cellDirty || !!draft);

  function change(next: GridCell[]) {
    setCell(undefined);
    setHighlighted(undefined);
    setDraft({ cells: next, boundary });
  }

  function showPanel(name: SchedulePanel) {
    activePanel.current = name;
    setPanel({ name, open: true });
  }

  function close() {
    activePanel.current = undefined;
    setPanel(current => current?.open ? { ...current, open: false } : current);
  }

  function clearPanel(name: SchedulePanel) {
    setPanel(current => current?.name === name && !current.open ? undefined : current);
  }

  const restorePanelFocus = () => !activePanel.current;

  return <>
    <header className="schedule-heading">
      <div className="schedule-title-group">
        <h1 className="sr-only">作息</h1>
        <span role="status" className="inline-flex">
          {suspended ? <UiStatusPill kind="readonly">只读</UiStatusPill>
            : save.error ? <UiStatusPill kind="missing">未保存</UiStatusPill>
            : draft ? <UiStatusPill kind="saving">保存中</UiStatusPill>
            : !data.configured ? <UiStatusPill kind="missing">未配置</UiStatusPill>
            : <UiStatusPill kind="saved">已保存</UiStatusPill>}
        </span>
      </div>
      <div className="schedule-page-actions">
        {suggestions.length > 0 && <Button variant="pill-primary" disabled={suspended || cellDirty}
          onClick={() => change(applySuggestions(cells, suggestions))}>采用建议</Button>}
        {canRestore && <Button className="schedule-restore schedule-restore-top" variant="ghost"
          disabled={suspended || cellDirty} onClick={() => showPanel('restore')}>恢复整点网格</Button>}
        <Button ref={tagsTrigger} variant="pill-neutral" disabled={suspended} onClick={() => showPanel('tags')}>活动标签</Button>
        <Button variant="pill-neutral" disabled={suspended} onClick={() => showPanel('preferences')}>时长与偏好</Button>
      </div>
    </header>
    <ScheduleTemplateGrid restoreAction={canRestore ? <Button className="schedule-restore" type="button" variant="ghost" size="sm"
      disabled={suspended || cellDirty} onClick={() => showPanel('restore')}>恢复整点网格</Button> : null}
      cells={cells} boundary={boundary} tags={data.activityTags} suggestions={suggestions}
      disabled={suspended} highlighted={highlighted} cellDraft={cell} cellDirty={cellDirty}
      editCell={setCell} setCell={setCell} onChange={change} applyCell={change} />
    {save.error && <section className="schedule-save-bar" aria-label="保存作息">
      <Feedback error={save.error} />
      <div className="schedule-save-actions">
        <Button size="sm" variant="ghost" onClick={() => { setCell(undefined); setDraft(undefined); }}>放弃改动</Button>
        <Button size="sm" disabled={suspended} onClick={save.retry}>重试</Button>
      </div>
    </section>}
    {panel?.name === 'preferences' && <SchedulePreferencesDialog settings={data.settings} repetitionSettings={data.repetitionSettings}
      open={panel.open} close={close} onClosed={() => clearPanel('preferences')} restoreFocus={restorePanelFocus}
      suspended={suspended} readLatest={readLatest} saved={() => {
        close();
        showToast({ kind: 'success', message: '时长与偏好已保存' });
      }} />}
    {panel?.name === 'tags' && <TagManager open={panel.open} close={close} onClosed={() => clearPanel('tags')} restoreFocus={restorePanelFocus}
      reload={readLatest} page={data} cells={cells} boundary={boundary}
      locate={location => { close(); setHighlighted({ ...location }); }} suspended={suspended} />}
    {panel?.name === 'restore' && <Dialog title="恢复整点网格？" open={panel.open} close={close} onClosed={() => clearPanel('restore')} design
      restoreFocus={() => {
        if (!restorePanelFocus()) return false;
        if (canRestore) return true;
        tagsTrigger.current?.focus({ preventScroll: true });
        return false;
      }}>
      <p className="schedule-muted">全部格子重新对齐为以日界点为基准的每小时一格。每格取该小时开始时刻的活动，恢复后自动保存。</p>
      <div className="row justify-end">
        <Button variant="outline" onClick={close}>取消</Button>
        <Button disabled={suspended || cellDirty} onClick={() => { change(restoreHours(cells)); close(); }}>恢复整点网格</Button>
      </div>
    </Dialog>}
    <UnsavedChanges blocker={blocker} discard={() => { setCell(undefined); setDraft(undefined); }} />
    <DesignToast toast={toast} dismiss={dismissToast} />
  </>;
}
