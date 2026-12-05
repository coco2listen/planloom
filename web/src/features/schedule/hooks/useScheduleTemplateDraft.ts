import { useMutation } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { queryClient } from '../../../app/providers';
import { ProblemError } from '../../../lib/http';
import { saveScheduleTemplate, schedulePageQueryKey } from '../api/schedule';
import { cellHasChanges, type CellDraft, type CellFocus, type GridSelection } from '../components/scheduleCellDraft';
import { saveScheduleTemplateSchema } from '../api/validation';
import {
  changedCells, clockMinute, readTemplateGrid, setGridColumn, templateChanges, templatePayload,
  type GridCell, type TemplateGrid,
} from '../components/templateGrid';
import type { SaveScheduleTemplateDTO, SchedulePageVO } from '../types/schedule';

type Draft = {
  baseVersion: string | undefined;
  boundary: number;
  timezone: string;
  original: TemplateGrid;
  grid: TemplateGrid;
  removed: Partial<Record<number, GridCell[]>>;
};

type SavePhase = 'draft' | 'saving' | 'failed' | 'conflict';

function initialDraft(page: SchedulePageVO): Draft {
  const boundary = clockMinute(page.dayBoundary.localTime);
  const grid = readTemplateGrid(page, boundary);
  return { baseVersion: page.template?.version.versionId, boundary, timezone: page.dayBoundary.timezone,
    original: grid, grid, removed: {} };
}

function sameBoundary(page: SchedulePageVO, draft: Draft) {
  return clockMinute(page.dayBoundary.localTime) === draft.boundary && page.dayBoundary.timezone === draft.timezone;
}

function sameBaseline(page: SchedulePageVO, draft: Draft) {
  return page.template?.version.versionId === draft.baseVersion && sameBoundary(page, draft);
}

export function useScheduleTemplateDraft(page: SchedulePageVO | undefined, readLatest: () => Promise<SchedulePageVO>,
  notify: (result: { kind: 'success' | 'error'; message: string; retry?: () => void }) => void) {
  const [draft, setDraft] = useState<Draft>();
  const [cell, setCell] = useState<CellDraft>();
  const [phase, setPhase] = useState<SavePhase>('draft');
  const mutation = useMutation({
    mutationFn: ({ payload, version }: { payload: SaveScheduleTemplateDTO; version?: string }) =>
      saveScheduleTemplate(payload, { 'X-Planloom-Template-Version': version ?? 'unconfigured' }),
  });
  const locked = useRef(false);
  const cellFocus = useRef<{ selection: GridSelection; focus: CellFocus }>(undefined);
  const clean = useMemo(() => page && initialDraft(page), [page]);
  const changes = draft ? templateChanges(draft.original, draft.grid) : 0;
  const canUndo = !!(draft && page && sameBaseline(page, draft) && Object.keys(draft.removed).length);
  const current = draft && (changes || canUndo || cell || phase !== 'draft') ? draft : clean;
  const cellDirty = cellHasChanges(cell);
  const stale = !!((changes || cell) && draft && page && !sameBaseline(page, draft));
  const visiblePhase = phase === 'draft' && stale ? 'conflict' : phase;

  function focusForCell(currentCell: CellDraft) {
    const remembered = cellFocus.current;
    return remembered?.selection === currentCell.selection ? remembered.focus : currentCell.focus;
  }

  function rememberCellFocus(selection: GridSelection, focus: CellFocus) {
    if (cell?.selection !== selection) return;
    const previous = focusForCell(cell);
    if (previous?.key === focus.key && previous.selection?.join() === focus.selection?.join()) return;
    // 同一页面内切换编辑器布局时恢复光标和选区。
    cellFocus.current = { selection, focus };
  }

  function reset() {
    setDraft(undefined);
    setCell(undefined);
    setPhase('draft');
  }

  function editCell(next: CellDraft | undefined) {
    setDraft(previous => {
      if (previous && (templateChanges(previous.original, previous.grid) || canUndo || (next && cell))) return previous;
      return next ? current : undefined;
    });
    setCell(next);
  }

  function change(grid: TemplateGrid, removed = current?.removed ?? {}) {
    if (!current || visiblePhase !== 'draft') return;
    const before = templatePayload(current.original, current.boundary);
    const after = templatePayload(grid, current.boundary);
    if (JSON.stringify(before) === JSON.stringify(after)) return;
    void save({ ...current, grid, removed });
  }

  function enableBlank() {
    if (current && !page?.configured && visiblePhase === 'draft') void save(current);
  }

  function retry() {
    if (current && phase === 'failed') void save(current);
  }

  function applyCell(column: number, cells: GridCell[]) {
    if (!current) return;
    const previous = current.grid.overrides[column] ?? current.grid.base;
    if (changedCells(previous, cells)) {
      const removed = { ...current.removed };
      delete removed[column];
      change(setGridColumn(current.grid, column, cells), removed);
    }
    setCell(undefined);
  }

  function addOverride(column: number) {
    if (!current) return;
    const removed = { ...current.removed };
    delete removed[column];
    change(setGridColumn(current.grid, column, current.grid.base), removed);
  }

  function removeOverride(column: number) {
    const cells = current?.grid.overrides[column];
    if (current && cells) change(setGridColumn(current.grid, column), { ...current.removed, [column]: cells });
  }

  function undoOverride(column: number) {
    if (!current) return;
    const removed = { ...current.removed };
    const cells = removed[column];
    delete removed[column];
    if (cells) change(setGridColumn(current.grid, column, cells), removed);
  }

  function errorMessage(failure: unknown) {
    return failure instanceof Error ? failure.message : '作息请求失败。';
  }

  async function save(snapshot: Draft) {
    if (locked.current) return;
    const payload = templatePayload(snapshot.grid, snapshot.boundary);
    const parsed = saveScheduleTemplateSchema.safeParse(payload);
    if (!parsed.success) {
      notify({ kind: 'error', message: '请检查作息格子的时间和活动标签。' });
      return;
    }
    locked.current = true;
    setDraft(snapshot);
    setPhase('saving');
    try {
      await mutation.mutateAsync({ payload: parsed.data, version: snapshot.baseVersion });
      const latest = await readLatest().catch(() => undefined);
      if (latest) complete(latest, snapshot.removed);
      else {
        reset();
        void queryClient.invalidateQueries({ queryKey: schedulePageQueryKey() });
        notify({ kind: 'error', message: '作息已保存，暂时无法刷新。' });
      }
    } catch (failure) {
      setPhase(failure instanceof ProblemError && failure.status === 409 ? 'conflict' : 'failed');
      notify({ kind: 'error', message: errorMessage(failure) });
    } finally {
      locked.current = false;
    }
  }

  function complete(latest: SchedulePageVO, removed: Draft['removed'] = {}) {
    reset();
    if (Object.keys(removed).length) setDraft({ ...initialDraft(latest), removed });
    void queryClient.invalidateQueries({ predicate: query => String(query.queryKey[0]).startsWith('/api/days/') });
  }

  return { current, cell, cellDirty, setCell, editCell, focusForCell, rememberCellFocus, phase: visiblePhase,
    enableBlank, retry, reset, change, applyCell, addOverride, removeOverride, undoOverride };
}
