import { useRef, useState } from 'react';
import { queryClient } from '../../../app/providers';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { isUncertainWrite } from '../../../lib/useWriteReadBack';
import type { ApiResponse } from '../../../types/api';
import { saveScheduleTemplate, schedulePageQueryKey } from '../api/schedule';
import { saveScheduleTemplateSchema } from '../api/validation';
import {
  clockMinute, mergeGridColumn, readTemplateGrid, reanchorColumn, setGridColumn, templateChanges, templatePayload,
  type GridCell, type TemplateGrid,
} from '../components/templateGrid';
import type {
  SaveScheduleTemplateDTO, SchedulePageVO, ScheduleTemplateSlotDTO, ScheduleTemplateSlotVO, ScheduleTemplateVersionVO,
} from '../types/schedule';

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

type TemplateSlot = ScheduleTemplateSlotDTO | ScheduleTemplateSlotVO;

function templateContent(template: { baseSlots: TemplateSlot[]; weekdayOverrides: { weekday: number; slots: TemplateSlot[] }[] }) {
  // 读取原始起止时间，避免周矩阵拆格后把不同的模板判为相同。
  function slotsContent(slots: TemplateSlot[]) {
    return slots.toSorted((left, right) => left.startTime.localeCompare(right.startTime)).map(slot => [
      slot.startTime, slot.endTime, 'activityTagId' in slot ? slot.activityTagId : slot.activityTag.activityTagId,
      slot.fixedOccupied,
    ]);
  }
  return JSON.stringify([
    slotsContent(template.baseSlots),
    template.weekdayOverrides.toSorted((left, right) => left.weekday - right.weekday)
      .map(({ weekday, slots }) => [weekday, slotsContent(slots)]),
  ]);
}

function canRetry(page: SchedulePageVO, draft: Draft, payload: SaveScheduleTemplateDTO | undefined) {
  return sameBaseline(page, draft) || !!(sameBoundary(page, draft) && page.template && payload
    && templateContent(page.template) === templateContent(payload));
}

function cachedTemplate(page: SchedulePageVO, version: ScheduleTemplateVersionVO, payload: SaveScheduleTemplateDTO): SchedulePageVO {
  function view(slots: SaveScheduleTemplateDTO['baseSlots']) {
    return slots.flatMap(({ activityTagId, ...slot }) => {
      const activityTag = page.activityTags.find(tag => tag.activityTagId === activityTagId);
      return activityTag ? [{ ...slot, activityTag, crossesMidnight: slot.endTime <= slot.startTime,
        allocatable: activityTag.category === 'TASK' && !slot.fixedOccupied }] : [];
    });
  }
  return { ...page, configured: true, template: {
    version, baseSlots: view(payload.baseSlots),
    weekdayOverrides: payload.weekdayOverrides.map(({ weekday, slots }) => ({ weekday, slots: view(slots) })),
  } };
}

export function useScheduleTemplateDraft(page: SchedulePageVO | undefined, readLatest: () => Promise<SchedulePageVO>,
  notify: (result: { kind: 'success' | 'error'; message: string; retry?: () => void }) => void) {
  const [draft, setDraft] = useState<Draft>();
  const [phase, setPhase] = useState<SavePhase>('draft');
  const [reading, setReading] = useState(false);
  const submitted = useRef<SaveScheduleTemplateDTO>(undefined);
  const locked = useRef(false);
  const keys = useIdempotencyKey();
  const current = draft ?? (page && initialDraft(page));
  const changes = current ? templateChanges(current.original, current.grid) : 0;
  const stale = !!(changes && draft && page && !sameBaseline(page, draft));
  const visiblePhase = phase === 'draft' && stale ? 'conflict' : phase;

  function reset() {
    setDraft(undefined);
    setPhase('draft');
    submitted.current = undefined;
    keys.clear();
  }

  function change(grid: TemplateGrid, removed = current?.removed ?? {}) {
    if (!current || phase !== 'draft' || locked.current) return;
    setDraft(templateChanges(current.original, grid) ? { ...current, grid, removed } : undefined);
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
    if (!current || locked.current || (retry ? phase !== 'retry' : visiblePhase !== 'draft')) return;
    const snapshot = current;
    const payload = retry ? submitted.current : templatePayload(snapshot.grid, snapshot.boundary);
    if (!payload) return;
    const parsed = saveScheduleTemplateSchema.safeParse(payload);
    if (!parsed.success) {
      notify({ kind: 'error', message: '请检查作息格子的时间、活动标签和名称。' });
      return;
    }
    locked.current = true;
    setPhase('saving');
    try {
      const latest = await readLatest().catch(failure => {
        setPhase(retry ? 'retry' : 'draft');
        notify({ kind: 'error', message: errorMessage(failure) });
      });
      if (!latest) return;
      if (!(retry ? canRetry(latest, snapshot, parsed.data) : sameBaseline(latest, snapshot))) {
        setDraft(snapshot);
        setPhase('conflict');
        return;
      }
      submitted.current = parsed.data;
      const headers = keys.headers(parsed.data).headers;
      try {
        const response = await saveScheduleTemplate(parsed.data, headers);
        const version = response.data.data;
        queryClient.setQueryData<ApiResponse<SchedulePageVO>>(schedulePageQueryKey(), cached => {
          const cachedVersion = cached?.data.data.template?.version.versionId;
          // 重放可能确认的是旧版本。保留读回时已看到的其他版本，随后重新读取。
          if (!cached || (retry && cachedVersion !== snapshot.baseVersion && cachedVersion !== version.versionId)) {
            return cached;
          }
          return { ...cached, data: { ...cached.data, data: cachedTemplate(cached.data.data, version, parsed.data) } };
        });
      } catch (failure) {
        if (isUncertainWrite(failure)) {
          setDraft(snapshot);
          setPhase('uncertain');
          return;
        }
        throw failure;
      }
      reset();
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: schedulePageQueryKey() }),
        queryClient.invalidateQueries({ predicate: query => String(query.queryKey[0]).startsWith('/api/days/') }),
      ]);
    } catch (failure) {
      setPhase('draft');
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
        setPhase(canRetry(latest, current, submitted.current) ? 'retry' : 'conflict');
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
      setDraft(templateChanges(refreshed.original, grid) ? { ...refreshed, grid, removed } : undefined);
      setPhase('draft');
      submitted.current = undefined;
      keys.clear();
    } catch (failure) {
      notify({ kind: 'error', message: errorMessage(failure), retry: () => void recover() });
    } finally {
      setReading(false);
      locked.current = false;
    }
  }

  return { current, changes, phase: visiblePhase, reading, save, recover, reset, change, addOverride, removeOverride, undoOverride };
}
