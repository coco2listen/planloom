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
    return end > start ? [{ start, end, activity }] : [
      { start, end: day, activity },
      { start: 0, end, activity },
    ];
  });
  return buildCells(ranges);
}

export function readTemplateGrid(page: SchedulePageVO, boundary: number) {
  return readCells(page.template?.baseSlots ?? [], boundary);
}

export function templatePayload(cells: GridCell[], boundary: number): SaveScheduleTemplateDTO {
  return {
    baseSlots: cells.flatMap(({ start, end, activity }) => activity ? [{
      startTime: clockTime(start, boundary), endTime: clockTime(end, boundary), ...activity,
    }] : []),
  };
}

export function activityEqual(left: GridActivity | null, right: GridActivity | null) {
  return left?.activityTagId === right?.activityTagId
    && left?.fixedOccupied === right?.fixedOccupied;
}

function replaceCells(cells: GridCell[], start: number, end: number, replacement: GridCell[]) {
  const before = cells.filter(cell => cell.start < start).map(cell => ({ ...cell, end: Math.min(cell.end, start) }));
  const after = cells.filter(cell => cell.end > end).map(cell => ({ ...cell, start: Math.max(cell.start, end) }));
  return [...before, ...replacement, ...after];
}

export function restoreHours(cells: GridCell[]): GridCell[] {
  return Array.from({ length: 24 }, (_, index) => {
    const start = index * hour;
    return { start, end: start + hour, activity: cells.find(cell => cell.start <= start && start < cell.end)?.activity ?? null };
  });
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
