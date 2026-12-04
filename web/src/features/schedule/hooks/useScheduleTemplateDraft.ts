import { useMemo, useRef, useState } from 'react';
import { getWorkspaceAdmission } from '../../../app/workspace-admission';
import { queryClient } from '../../../app/providers';
import { ProblemError } from '../../../lib/http';
import { isUncertainWrite } from '../../../lib/useWriteReadBack';
import { listScheduleTemplateVersions, saveScheduleTemplate } from '../api/schedule';
import { cellHasChanges, rebaseCellDraft, type CellDraft, type CellFocus, type GridSelection } from '../components/scheduleCellDraft';
import { saveScheduleTemplateSchema } from '../api/validation';
import {
  changedCells, clockMinute, mergeGridColumn, readTemplateGrid, reanchorColumn, setGridColumn, templateChanges, templatePayload,
  type GridCell, type TemplateGrid,
} from '../components/templateGrid';
import type { SaveScheduleTemplateDTO, SchedulePageVO, ScheduleTemplateVO } from '../types/schedule';

type Draft = {
  baseVersion: string | undefined;
  boundary: number;
  timezone: string;
  original: TemplateGrid;
  grid: TemplateGrid;
  removed: Partial<Record<number, GridCell[]>>;
};

type SavePhase = 'draft' | 'saving' | 'uncertain' | 'observed' | 'failed' | 'conflict';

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

type Submission = { payload: SaveScheduleTemplateDTO; versionId?: string };
function matchesTemplate(submitted: SaveScheduleTemplateDTO, template: ScheduleTemplateVO) {
  const slots = (entries: SaveScheduleTemplateDTO['baseSlots']) => entries
    .map(({ startTime, endTime, activityTagId, fixedOccupied }) => [startTime, endTime, activityTagId, fixedOccupied])
    .sort((left, right) => String(left[0]).localeCompare(String(right[0])));
  const slotDTOs = (entries: ScheduleTemplateVO['baseSlots']) =>
    entries.map(entry => ({ ...entry, activityTagId: entry.activityTag.activityTagId }));
  const overrides = (entries: SaveScheduleTemplateDTO['weekdayOverrides']) =>
    entries.map(({ weekday, slots: entries }) => [weekday, slots(entries)])
      .sort((left, right) => Number(left[0]) - Number(right[0]));
  return JSON.stringify(slots(submitted.baseSlots)) === JSON.stringify(slots(slotDTOs(template.baseSlots)))
    && JSON.stringify(overrides(submitted.weekdayOverrides)) === JSON.stringify(overrides(
      template.weekdayOverrides.map(({ weekday, slots }) => ({ weekday, slots: slotDTOs(slots) }))));
}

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
  const [evidence, setEvidence] = useState<string>();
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
    setEvidence(undefined);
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
    if (pid === undefined || locked.current) return;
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
      const latest = await readLatest().catch(failure => {
        setPhase('failed');
        notify({ kind: 'error', message: errorMessage(failure) });
      });
      if (!latest) return;
      if (!sameBaseline(latest, snapshot)) {
        setPhase('conflict');
        return;
      }
      setEvidence(undefined);
      const sent = { payload: parsed.data };
      // 浏览器重载后仍可核对之前的草稿和已知版本。
      storePendingWrite(storageKey, { draft: snapshot, submission: sent });
      setSubmission(sent);
      let versionId: string;
      try {
        const response = await saveScheduleTemplate(parsed.data, {
          'X-Planloom-Template-Version': snapshot.baseVersion ?? 'unconfigured',
          'X-Planloom-Service-Pid': String(pid),
        });
        versionId = response.data.data.versionId;
        const saved = { ...sent, versionId };
        setSubmission(saved);
        storePendingWrite(storageKey, { draft: snapshot, submission: saved });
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
      if (getWorkspaceAdmission().workspace?.path !== space) throw new Error('请切回原规划空间。');
      const latest = await readLatest();
      if (visiblePhase === 'uncertain' && submission) {
        const { items } = (await listScheduleTemplateVersions(submission.versionId)).data.data;
        if (getWorkspaceAdmission().workspace?.path !== space) throw new Error('请切回原规划空间。');
        if (submission.versionId && items.some(item => item.template.version.versionId === submission.versionId)) {
          const isLatest = latest.template?.version.versionId === submission.versionId;
          complete(latest, isLatest ? current.removed : {});
          if (!isLatest) notify({ kind: 'success', message: '已核实保存的模板版本，当前已有后续版本。' });
          return;
        }
        const matchesCurrent = latest.template && matchesTemplate(submission.payload, latest.template);
        const candidate = items.some(({ template }) => template.version.versionId !== current.baseVersion
          && matchesTemplate(submission.payload, template));
        setEvidence(matchesCurrent ? '当前模板与草稿一致，原请求结果仍待核实。'
          : candidate ? '历史中有与草稿相同的版本，当前模板已有差异。原请求结果仍待核实。'
          : '当前模板与草稿有差异，原请求结果仍待核实。请检查草稿后再保存。');
        if (matchesCurrent) {
          setPhase('observed');
          return;
        }
      }
      if (getWorkspaceAdmission().workspace?.path !== space) throw new Error('请切回原规划空间。');
      if (!latest.configured && !current.baseVersion && !templateChanges(current.original, current.grid)) {
        setPhase('failed');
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
      if (visiblePhase === 'uncertain' && !rebased && !cell) {
        setPhase('observed');
        return;
      }
      setDraft(cell || rebased ? { ...refreshed, grid, removed } : undefined);
      setPhase(rebased ? 'failed' : 'draft');
      if (visiblePhase !== 'uncertain') {
        storePendingWrite(storageKey);
        setSubmission(undefined);
      }
    } catch (failure) {
      notify({ kind: 'error', message: errorMessage(failure), retry: () => void recover() });
    } finally {
      setReading(false);
      locked.current = false;
    }
  }

  return { current, cell, cellDirty, setCell, editCell, focusForCell, rememberCellFocus, phase: visiblePhase, evidence,
    reading, enableBlank, retry, recover, reset, change, applyCell, addOverride, removeOverride, undoOverride };
}
