import { useLayoutEffect, useMemo, useRef, useState } from 'react';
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

type SavePhase = 'draft' | 'saving' | 'uncertain' | 'retry' | 'conflict';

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
type SessionDraft = { draft?: Draft; cell?: CellDraft; phase?: SavePhase; submission?: Submission };

function sessionDraft(storageKey: string): SessionDraft {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

function storeSessionDraft(storageKey: string, value?: SessionDraft) {
  try {
    if (value) sessionStorage.setItem(storageKey, JSON.stringify(value));
    else sessionStorage.removeItem(storageKey);
  } catch {
    // 浏览器禁止写入会话存储时，留在当前页面仍可继续编辑。
  }
}

export function useScheduleTemplateDraft(space: string, pid: number | undefined, page: SchedulePageVO | undefined, readLatest: () => Promise<SchedulePageVO>,
  notify: (result: { kind: 'success' | 'error'; message: string; retry?: () => void }) => void) {
  const storageKey = `planloom.schedule.draft.v1:${space}`;
  const [saved] = useState(() => sessionDraft(storageKey));
  const [draft, setDraft] = useState(saved.draft);
  const [cell, setCell] = useState(saved.cell);
  const [submission, setSubmission] = useState(saved.submission);
  const [phase, setPhase] = useState<SavePhase>(() => saved.phase === 'saving'
    ? (saved.submission ? 'uncertain' : 'draft') : saved.phase ?? 'draft');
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

  function cellWithFocus(currentCell: CellDraft | undefined) {
    return currentCell && { ...currentCell, focus: focusForCell(currentCell) };
  }

  useLayoutEffect(() => {
    const value = changes || canUndo || cell || phase !== 'draft' ? { draft, cell: cellWithFocus(cell), phase, submission } : undefined;
    storeSessionDraft(storageKey, value);
  }, [storageKey, changes, canUndo, draft, cell, phase, submission]);

  function rememberCellFocus(selection: GridSelection, focus: CellFocus) {
    if (cell?.selection !== selection) return;
    const previous = focusForCell(cell);
    if (previous?.key === focus.key && previous.selection?.join() === focus.selection?.join()) return;
    // 光标和选区只供恢复使用，持久化时无需重新渲染矩阵。
    cellFocus.current = { selection, focus };
    storeSessionDraft(storageKey, { draft, cell: { ...cell, focus }, phase, submission });
  }

  function reset() {
    storeSessionDraft(storageKey);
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
    if (!current || phase !== 'draft' || locked.current) return;
    setDraft(cell || Object.keys(removed).length || templateChanges(current.original, grid)
      ? { ...current, grid, removed } : undefined);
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

  async function save(retry = false) {
    if (pid === undefined || !current || cellDirty || locked.current || (retry ? phase !== 'retry' : visiblePhase !== 'draft')) return;
    const snapshot = current;
    const payload = retry ? submission?.payload : templatePayload(snapshot.grid, snapshot.boundary);
    if (!payload) return;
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
        setPhase(retry ? 'retry' : 'draft');
        notify({ kind: 'error', message: errorMessage(failure) });
      });
      if (!latest) return;
      if (!sameBaseline(latest, snapshot)
        && !(retry && submission?.versionId && latest.template?.version.versionId === submission.versionId
          && sameBoundary(latest, snapshot))) {
        setDraft(snapshot);
        setPhase('conflict');
        return;
      }
      const sent = retry && submission ? submission : { payload: parsed.data, key: crypto.randomUUID() };
      // 浏览器可能在收到回执前重载，发出写入前即保留原请求身份。
      storeSessionDraft(storageKey, { draft: snapshot, cell: cellWithFocus(cell), phase: 'saving', submission: sent });
      setSubmission(sent);
      let versionId: string;
      try {
        const response = await saveScheduleTemplate(parsed.data, {
          'Idempotency-Key': sent.key,
          'X-Planloom-Template-Version': snapshot.baseVersion ?? 'unconfigured',
          'X-Planloom-Service-Pid': String(pid),
        });
        versionId = response.data.data.versionId;
        setSubmission({ ...sent, versionId });
      } catch (failure) {
        if (isUncertainWrite(failure)) {
          setDraft(snapshot);
          setPhase('uncertain');
          return;
        }
        throw failure;
      }
      const confirmed = await readLatest().catch(() => undefined);
      if (confirmed?.template?.version.versionId !== versionId) {
        setDraft(snapshot);
        setPhase(confirmed ? 'conflict' : 'uncertain');
        return;
      }
      reset();
      void queryClient.invalidateQueries({ predicate: query => String(query.queryKey[0]).startsWith('/api/days/') });
    } catch (failure) {
      if (failure instanceof ProblemError && failure.problem.code === 'VERSION_CONFLICT') {
        setPhase('conflict');
        return;
      }
      setPhase('draft');
      setSubmission(undefined);
      notify({ kind: 'error', message: errorMessage(failure) });
    } finally {
      locked.current = false;
    }
  }

  async function recover() {
    if (!current || locked.current || (visiblePhase !== 'uncertain' && visiblePhase !== 'conflict')) return;
    locked.current = true;
    setReading(true);
    try {
      const latest = await readLatest();
      if (visiblePhase === 'uncertain') {
        if (submission?.versionId && submission.versionId === latest.template?.version.versionId) {
          reset();
          void queryClient.invalidateQueries({ predicate: query => String(query.queryKey[0]).startsWith('/api/days/') });
          return;
        }
        const original = submission && (await readScheduleTemplateResult(submission.payload, submission.key)).data.data;
        if (submission && original && original.versionId === latest.template?.version.versionId && sameBoundary(latest, current)) {
          setSubmission({ ...submission, versionId: original.versionId });
          setPhase('retry');
        } else {
          setPhase(!original && sameBaseline(latest, current) ? 'retry' : 'conflict');
        }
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
      setDraft(cell || templateChanges(refreshed.original, grid) ? { ...refreshed, grid, removed } : undefined);
      setPhase('draft');
      setSubmission(undefined);
    } catch (failure) {
      notify({ kind: 'error', message: errorMessage(failure), retry: () => void recover() });
    } finally {
      setReading(false);
      locked.current = false;
    }
  }

  return { current, changes, cell, cellDirty, setCell, editCell, focusForCell, rememberCellFocus, phase: visiblePhase,
    reading, save, recover, reset, change, applyCell, addOverride, removeOverride, undoOverride };
}
