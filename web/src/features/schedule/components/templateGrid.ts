import type { ActivityTagVO, SaveScheduleTemplateDTO, SchedulePageVO, ScheduleTemplateSlotVO } from '../types/schedule';

export type GridActivity = {
  activityTagId: string;
  fixedOccupied: boolean;
};

export type GridCell = {
  start: number;
  end: number;
  activity: GridActivity | null;
};

export type TemplateGrid = {
  base: GridCell[];
  overrides: Partial<Record<number, GridCell[]>>;
};

export type GridSuggestion = { start: number; end: number; tag: ActivityTagVO };

export const hour = 60;
export const day = 24 * hour;

export function clockMinute(time: string) {
  const [h, m] = time.split(':').map(Number);
  return h * hour + m;
}

export function offsetFromBoundary(time: string, boundary: number) {
  return (clockMinute(time) - boundary + day) % day;
}

export function clockTime(offset: number, boundary: number) {
  const minute = (boundary + offset) % day;
  return [Math.floor(minute / hour), minute % hour].map(value => String(value).padStart(2, '0')).join(':');
}

export function gridTime(offset: number, boundary: number) {
  return (boundary + offset >= day ? '次日 ' : '') + clockTime(offset, boundary);
}

export function gridBoundaries(cells: GridCell[]) {
  return cells.slice(1).map(cell => cell.start).filter(time => time % hour !== 0);
}

function splitHours(cell: GridCell): GridCell[] {
  if (cell.end - cell.start <= hour) return [cell];
  const edges = [cell.start];
  for (let edge = (Math.floor(cell.start / hour) + 1) * hour; edge < cell.end; edge += hour) {
    edges.push(edge);
  }
  return edges.map((start, index) => ({ start, end: edges[index + 1] ?? cell.end, activity: cell.activity }));
}

function buildCells(slots: GridCell[]): GridCell[] {
  const cells: GridCell[] = [];
  let cursor = 0;
  for (const slot of slots.filter(slot => slot.start < slot.end).sort((a, b) => a.start - b.start)) {
    if (slot.start > cursor) cells.push(...splitHours({ start: cursor, end: slot.start, activity: null }));
    // 保留时段边界，避免读回时拆开跨整点合并的格子。
    cells.push(slot);
    cursor = slot.end;
  }
  if (cursor < day) cells.push(...splitHours({ start: cursor, end: day, activity: null }));
  return cells;
}

function readCells(slots: ScheduleTemplateSlotVO[], boundary: number) {
  const ranges = slots.flatMap(({ startTime, endTime, activityTag, fixedOccupied }) => {
    const start = offsetFromBoundary(startTime, boundary);
    const end = offsetFromBoundary(endTime, boundary) || day;
    const activity: GridActivity = { activityTagId: activityTag.activityTagId, fixedOccupied };
    // 旧时段可能跨越今天的日界，拆到周矩阵的首尾。
    return end > start ? [{ start, end, activity }] : [
      { start, end: day, activity },
      { start: 0, end, activity },
    ];
  });
  return buildCells(ranges);
}

export function readTemplateGrid(page: SchedulePageVO, boundary: number): TemplateGrid {
  return {
    base: readCells(page.template?.baseSlots ?? [], boundary),
    overrides: Object.fromEntries((page.template?.weekdayOverrides ?? [])
      .map(({ weekday, slots }) => [weekday, readCells(slots, boundary)])),
  };
}

export function templatePayload(grid: TemplateGrid, boundary: number): SaveScheduleTemplateDTO {
  function toSlots(cells: GridCell[]) {
    return cells.flatMap(({ start, end, activity }) => activity ? [{
      startTime: clockTime(start, boundary), endTime: clockTime(end, boundary), ...activity,
    }] : []);
  }

  return {
    baseSlots: toSlots(grid.base),
    weekdayOverrides: Object.entries(grid.overrides)
      .flatMap(([weekday, cells]) => cells ? [{ weekday: Number(weekday), slots: toSlots(cells) }] : []),
  };
}

export function activityEqual(left: GridActivity | null, right: GridActivity | null) {
  return left?.activityTagId === right?.activityTagId
    && left?.fixedOccupied === right?.fixedOccupied;
}

function sameCell(left: GridCell | undefined, right: GridCell) {
  return left?.end === right.end && activityEqual(left.activity, right.activity);
}

export function changedCells(original: GridCell[], current: GridCell[]) {
  const byStart = new Map(original.map(cell => [cell.start, cell]));
  const currentStarts = new Set(current.map(cell => cell.start));
  return current.filter(cell => {
    const previous = byStart.get(cell.start);
    return !sameCell(previous, cell);
  }).length + original.filter(cell => !currentStarts.has(cell.start)).length;
}

export function templateChanges(original: TemplateGrid, draft: TemplateGrid) {
  let count = changedCells(original.base, draft.base);
  for (let weekday = 1; weekday <= 7; weekday += 1) {
    const previous = original.overrides[weekday];
    const current = draft.overrides[weekday];
    if (previous && current) count += changedCells(previous, current);
    else if (previous || current) count += 1;
  }
  return count;
}

function replaceCells(cells: GridCell[], start: number, end: number, replacement: GridCell[]) {
  const before = cells.filter(cell => cell.start < start).map(cell => ({ ...cell, end: Math.min(cell.end, start) }));
  const after = cells.filter(cell => cell.end > end).map(cell => ({ ...cell, start: Math.max(cell.start, end) }));
  return [...before, ...replacement, ...after];
}

export function mergeGridColumn(latest: GridCell[], original: GridCell[], draft: GridCell[]) {
  const previous = new Map(original.map(cell => [cell.start, cell]));
  return draft.filter(cell => !sameCell(previous.get(cell.start), cell))
    .reduce((current, cell) => replaceCells(current, cell.start, cell.end, [cell]), latest);
}

export function reanchorColumn(cells: GridCell[], originalBoundary: number, boundary: number) {
  if (originalBoundary === boundary) return cells;
  return cells.flatMap(cell => {
    const start = (cell.start + originalBoundary - boundary + day) % day;
    const end = start + cell.end - cell.start;
    return end <= day ? [{ ...cell, start, end }] : [
      { ...cell, start, end: day }, { ...cell, start: 0, end: end - day },
    ];
  }).sort((left, right) => left.start - right.start);
}

export function setGridColumn(grid: TemplateGrid, column: number, cells?: GridCell[]): TemplateGrid {
  if (column === 0) return { ...grid, base: cells ?? grid.base };
  const overrides = { ...grid.overrides };
  if (cells) overrides[column] = cells;
  else delete overrides[column];
  return { ...grid, overrides };
}

export function restoreHours(grid: TemplateGrid): TemplateGrid {
  function restore(cells: GridCell[]) {
    return Array.from({ length: 24 }, (_, index) => {
      const start = index * hour;
      return { start, end: start + hour, activity: cells.find(cell => cell.start <= start && start < cell.end)?.activity ?? null };
    });
  }
  return {
    base: restore(grid.base),
    overrides: Object.fromEntries(Object.entries(grid.overrides).flatMap(([weekday, cells]) => cells
      ? [[weekday, restore(cells)]] : [])),
  };
}

export function mergeAdjacentCell(cells: GridCell[], cell: GridCell, direction: 'up' | 'down') {
  const index = cells.findIndex(item => item.start === cell.start);
  const activity = cells[index]?.activity;
  const neighborIndex = index + (direction === 'up' ? -1 : 1);
  // 未安排格不会保存为时段，合并后的边界无法读回。
  if (!activity || !cells[neighborIndex]) return cells;

  const first = Math.min(index, neighborIndex);
  const last = first + 1;
  const merged = { start: cells[first].start, end: cells[last].end, activity };
  return [...cells.slice(0, first), merged, ...cells.slice(last + 1)];
}

export function resizeCell(cells: GridCell[], cell: GridCell, start: number, end: number, activity: GridActivity | null) {
  const index = cells.findIndex(item => item.start === cell.start);
  const before = cells.slice(0, index).filter(item => item.start < start);
  const after = cells.slice(index + 1).filter(item => item.end > end);
  const prior = before.at(-1);
  const next = after[0];

  if (prior) before[before.length - 1] = { ...prior, end: start };
  else if (start > 0) before.push({ start: 0, end: start, activity: null });
  if (next) after[0] = { ...next, start: end };
  else if (end < day) after.push({ start: end, end: day, activity: null });

  return [...before, { start, end, activity }, ...after];
}

const suggestedTimes = [
  ['23:00', '07:00', 'SLEEP'],
  ['09:00', '12:00', 'STUDY'],
  ['12:00', '13:00', 'MEAL'],
];

export function gridSuggestions(tags: ActivityTagVO[], boundary: number, cells: GridCell[]): GridSuggestion[] {
  return suggestedTimes.flatMap(([from, to, builtin]) => {
    const tag = tags.find(item => item.builtinCode === builtin && !item.disabledAt);
    if (!tag) return [];
    const start = offsetFromBoundary(from, boundary);
    const end = offsetFromBoundary(to, boundary) || day;
    const segments = end > start ? [[start, end]] : [[start, day], [0, end]];
    return segments.flatMap(([start, end]) => cells.some(cell => cell.activity && cell.start < end && cell.end > start)
      ? [] : [{ start, end, tag }]);
  });
}

export function applySuggestions(cells: GridCell[], suggestions: GridSuggestion[]) {
  return suggestions.reduce((current, { start, end, tag }) => replaceCells(current, start, end, splitHours({
    start,
    end,
    activity: { activityTagId: tag.activityTagId, fixedOccupied: false },
  })), cells);
}
