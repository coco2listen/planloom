import { clockTime, type GridCell } from './templateGrid';

export type GridLocation = { column: number; start: number };
export type GridSelection = { anchor: GridLocation; end: number };
export type CellFocus = { key: string; selection?: [number, number, 'forward' | 'backward' | 'none'] };

export type CellValues = {
  tagId: string;
  fixed: boolean;
  start: string;
  end: string;
  split?: string;
};

export type CellDraft = {
  selection: GridSelection;
  initial: CellValues;
  values: CellValues;
  focus?: CellFocus;
  validationError?: 'time' | 'split';
};

export function selectedCells(cells: GridCell[], { anchor, end }: GridSelection) {
  const from = Math.min(anchor.start, end);
  const to = Math.max(anchor.start, end);
  return cells.filter(cell => cell.start >= from && cell.start <= to);
}

export function readCellValues(cells: GridCell[], boundary: number): CellValues {
  const first = cells[0];
  const last = cells.at(-1)!;
  const sameTag = cells.every(cell => cell.activity?.activityTagId === first.activity?.activityTagId);
  return { tagId: sameTag ? first.activity?.activityTagId ?? '' : '', fixed: first.activity?.fixedOccupied ?? false,
    start: clockTime(first.start, boundary), end: clockTime(last.end, boundary) };
}

export function cellHasChanges(cell: CellDraft | undefined) {
  return !!cell && (Object.keys(cell.values) as (keyof CellValues)[])
    .some(field => cell.initial[field] !== cell.values[field]);
}
