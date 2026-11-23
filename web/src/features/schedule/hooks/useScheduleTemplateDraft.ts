import { useRef, useState } from 'react';
import { queryClient } from '../../../app/providers';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { isUncertainWrite } from '../../../lib/useWriteReadBack';
import type { ApiResponse } from '../../../types/api';
import { saveScheduleTemplate, schedulePageQueryKey } from '../api/schedule';
import { saveScheduleTemplateSchema } from '../api/validation';
import {
  clockMinute, readTemplateGrid, setGridColumn, templateChanges, templatePayload, type GridCell, type TemplateGrid,
} from '../components/templateGrid';
import type { SaveScheduleTemplateDTO, SchedulePageVO, ScheduleTemplateVersionVO } from '../types/schedule';

type Draft = {
  baseVersion: string | undefined;
  boundary: number;
  original: TemplateGrid;
  grid: TemplateGrid;
  removed: Partial<Record<number, GridCell[]>>;
};

type SavePhase = 'draft' | 'saving' | 'uncertain' | 'retry' | 'conflict';

function initialDraft(page: SchedulePageVO): Draft {
  const boundary = clockMinute(page.dayBoundary.localTime);
  const grid = readTemplateGrid(page, boundary);
  return { baseVersion: page.template?.version.versionId, boundary, original: grid, grid, removed: {} };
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
  const stale = !!(changes && draft && page && (page.template?.version.versionId !== draft.baseVersion
    || clockMinute(page.dayBoundary.localTime) !== draft.boundary));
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
      if (!retry) {
        const latest = await readLatest();
        if (latest.template?.version.versionId !== snapshot.baseVersion
          || clockMinute(latest.dayBoundary.localTime) !== snapshot.boundary) {
          if (!draft) setDraft(snapshot);
          setPhase('conflict');
          return;
        }
      }
      submitted.current = parsed.data;
      const headers = keys.headers(parsed.data).headers;
      try {
        const response = await saveScheduleTemplate(parsed.data, headers);
        queryClient.setQueryData<ApiResponse<SchedulePageVO>>(schedulePageQueryKey(), cached => cached && ({
          ...cached, data: { ...cached.data, data: cachedTemplate(cached.data.data, response.data.data, parsed.data) },
        }));
      } catch (failure) {
        if (isUncertainWrite(failure)) {
          setDraft(snapshot);
          setPhase('uncertain');
          return;
        }
        throw failure;
      }
      reset();
      notify({ kind: 'success', message: '从保存时刻生效' });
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
        setPhase('retry');
        return;
      }
      const refreshed = initialDraft(latest);
      const base = templateChanges(current.original, { ...current.original, base: current.grid.base })
        ? current.grid.base : refreshed.grid.base;
      let grid = { ...refreshed.grid, base };
      const removed: Draft['removed'] = {};
      for (let weekday = 1; weekday <= 7; weekday += 1) {
        const comparison = setGridColumn(current.original, weekday, current.grid.overrides[weekday]);
        if (templateChanges(current.original, comparison)) {
          grid = setGridColumn(grid, weekday, current.grid.overrides[weekday]);
          if (current.removed[weekday]) removed[weekday] = current.removed[weekday];
        }
      }
      if (current.boundary !== refreshed.boundary && changes) {
        const payload = templatePayload(grid, current.boundary);
        const localTemplate = cachedTemplate(latest, latest.template?.version ?? {
          versionId: '', effectiveAt: '', savedAt: '', superseded: false,
        }, payload);
        const rebased = readTemplateGrid(localTemplate, refreshed.boundary);
        setDraft({ ...refreshed, grid: rebased, removed: {} });
      } else {
        setDraft({ ...refreshed, grid, removed });
      }
      setPhase('draft');
    } catch (failure) {
      notify({ kind: 'error', message: errorMessage(failure), retry: () => void recover() });
    } finally {
      setReading(false);
      locked.current = false;
    }
  }

  return { current, changes, phase: visiblePhase, reading, save, recover, reset, change, removeOverride, undoOverride };
}
