import { useMemo, useRef, useState } from 'react';
import { queryClient } from '../../../app/providers';
import { ProblemError } from '../../../lib/http';
import { isUncertainWrite } from '../../../lib/useWriteReadBack';
import { readScheduleTemplateResult, saveScheduleTemplate } from '../api/schedule';
import { cellHasChanges, rebaseCellDraft, type CellDraft, type CellFocus, type GridSelection } from '../components/scheduleCellDraft';
import { saveScheduleTemplateSchema } from '../api/validation';
import {
  changedCells, clockMinute, mergeGridColumn, readTemplateGrid, reanchorColumn, setGridColumn, templateChanges, templatePayload,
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

type SavePhase = 'draft' | 'saving' | 'uncertain' | 'retry' | 'failed' | 'conflict';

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

type Submission = { payload: SaveScheduleTemplateDTO; key: string; versionId?: string };
type PendingWrite = { draft: Draft; submission: Submission };

function pendingWrite(storageKey: string): PendingWrite | undefined {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey) ?? 'null') ?? undefined;
  } catch {
    return undefined;
  }
}

function storePendingWrite(storageKey: string, value?: PendingWrite) {
  try {
    if (value) sessionStorage.setItem(storageKey, JSON.stringify(value));
    else sessionStorage.removeItem(storageKey);
  } catch {
    // 浏览器禁止写入会话存储时，留在当前页面仍可继续编辑。
  }
}

export function useScheduleTemplateDraft(space: string, pid: number | undefined, page: SchedulePageVO | undefined, readLatest: () => Promise<SchedulePageVO>,
  notify: (result: { kind: 'success' | 'error'; message: string; retry?: () => void }) => void) {
  const storageKey = `planloom.schedule.pending.v1:${space}`;
  const [pending] = useState(() => pendingWrite(storageKey));
  const [draft, setDraft] = useState(pending?.draft);
  const [cell, setCell] = useState<CellDraft>();
  const [submission, setSubmission] = useState(pending?.submission);
  const [phase, setPhase] = useState<SavePhase>(pending ? 'uncertain' : 'draft');
  const [reading, setReading] = useState(false);
  const locked = useRef(false);
  const cellFocus = useRef<{ selection: GridSelection; focus: CellFocus }>(undefined);
  const clean = useMemo(() => page && initialDraft(page), [page]);
  const changes = draft ? templateChanges(draft.original, draft.grid) : 0;
  const canUndo = !!(draft && page && sameBaseline(page, draft) && Object.keys(draft.removed).length);
  const current = draft && (changes || canUndo || cell || phase !== 'draft') ? draft : clean;
  const cellDirty = cellHasChanges(cell) || !!cell?.conflicts?.length;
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
    storePendingWrite(storageKey);
    setDraft(undefined);
    setCell(undefined);
    setPhase('draft');
    setSubmission(undefined);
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
    if (current && (phase === 'retry' || phase === 'failed')) void save(current, submission);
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

  async function save(snapshot: Draft, original?: Submission) {
    if (pid === undefined || locked.current) return;
    const payload = original?.payload ?? templatePayload(snapshot.grid, snapshot.boundary);
    const parsed = saveScheduleTemplateSchema.safeParse(payload);
    if (!parsed.success) {
      notify({ kind: 'error', message: '请检查作息格子的时间和活动标签。' });
      return;
    }
    locked.current = true;
    setDraft(snapshot);
    setPhase('saving');
    try {
      const latest = await readLatest().catch(failure => {
        setPhase(original && phase === 'retry' ? 'retry' : 'failed');
        notify({ kind: 'error', message: errorMessage(failure) });
      });
      if (!latest) return;
      if (!sameBaseline(latest, snapshot)) {
        setPhase('conflict');
        return;
      }
      const sent = original ?? { payload: parsed.data, key: crypto.randomUUID() };
      // 浏览器可能在收到回执前重载，发出写入前即保留原请求身份。
      storePendingWrite(storageKey, { draft: snapshot, submission: sent });
      setSubmission(sent);
      let versionId: string;
      try {
        const response = await saveScheduleTemplate(parsed.data, {
          'Idempotency-Key': sent.key,
          'X-Planloom-Template-Version': snapshot.baseVersion ?? 'unconfigured',
          'X-Planloom-Service-Pid': String(pid),
        });
        versionId = response.data.data.versionId;
        const receipt = { ...sent, versionId };
        setSubmission(receipt);
        storePendingWrite(storageKey, { draft: snapshot, submission: receipt });
      } catch (failure) {
        if (isUncertainWrite(failure)) {
          setPhase('uncertain');
          return;
        }
        throw failure;
      }
      const confirmed = await readLatest().catch(() => undefined);
      if (confirmed?.template?.version.versionId !== versionId) {
        setPhase('uncertain');
        return;
      }
      complete(confirmed, snapshot.removed);
    } catch (failure) {
      storePendingWrite(storageKey);
      if (failure instanceof ProblemError && failure.problem.code === 'VERSION_CONFLICT') {
        setPhase('conflict');
        return;
      }
      setPhase('failed');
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

  async function recover() {
    if (!current || locked.current || (visiblePhase !== 'uncertain' && visiblePhase !== 'conflict')) return;
    locked.current = true;
    setReading(true);
    try {
      const latest = await readLatest();
      const receipt = submission?.versionId
        ?? (submission && (await readScheduleTemplateResult(submission.payload, submission.key)).data.data?.versionId);
      if (receipt) {
        const confirmed = receipt === latest.template?.version.versionId ? latest : await readLatest();
        complete(confirmed, receipt === confirmed.template?.version.versionId ? current.removed : {});
        return;
      }
      if (visiblePhase === 'uncertain') {
        setPhase(sameBaseline(latest, current) ? 'retry' : 'conflict');
        return;
      }
      const refreshed = initialDraft(latest);
      const reanchor = (cells: GridCell[]) => reanchorColumn(cells, current.boundary, refreshed.boundary);
      const base = mergeGridColumn(refreshed.grid.base, reanchor(current.original.base), reanchor(current.grid.base));
      let grid = { ...refreshed.grid, base };
      const removed: Draft['removed'] = {};
      for (let weekday = 1; weekday <= 7; weekday += 1) {
        const original = current.original.overrides[weekday];
        const edited = current.grid.overrides[weekday];
        const latest = refreshed.grid.overrides[weekday];
        if (original === edited) continue;
        const comparison = setGridColumn(current.original, weekday, edited);
        if (!templateChanges(current.original, comparison)) continue;
        const cells = edited && (latest
          ? mergeGridColumn(latest, reanchor(original ?? current.original.base), reanchor(edited)) : reanchor(edited));
        grid = setGridColumn(grid, weekday, cells);
        if (!cells && latest && current.removed[weekday]) removed[weekday] = latest;
      }
      if (cell) setCell(rebaseCellDraft({ ...cell, focus: focusForCell(cell) },
        { grid: current.grid, original: current.original, boundary: current.boundary },
        { grid, original: refreshed.original, boundary: refreshed.boundary }));
      const rebased = templateChanges(refreshed.original, grid);
      setDraft(cell || rebased ? { ...refreshed, grid, removed } : undefined);
      setPhase(rebased ? 'failed' : 'draft');
      storePendingWrite(storageKey);
      setSubmission(undefined);
    } catch (failure) {
      notify({ kind: 'error', message: errorMessage(failure), retry: () => void recover() });
    } finally {
      setReading(false);
      locked.current = false;
    }
  }

  return { current, cell, cellDirty, setCell, editCell, focusForCell, rememberCellFocus, phase: visiblePhase,
    reading, enableBlank, retry, recover, reset, change, applyCell, addOverride, removeOverride, undoOverride };
}
