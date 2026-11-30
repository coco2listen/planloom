import { clockTime, day, type GridCell, type TemplateGrid } from './templateGrid';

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

export type CellConflict = {
  [Field in keyof CellValues]-?: { field: Field; current: NonNullable<CellValues[Field]> }
}[keyof CellValues];

export type CellDraft = {
  selection: GridSelection;
  initial: CellValues;
  values: CellValues;
  focus?: CellFocus;
  conflicts?: CellConflict[];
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

type CellDraftGrid = { grid: TemplateGrid; original: TemplateGrid; boundary: number };

export function rebaseCellDraft(cell: CellDraft, before: CellDraftGrid, after: CellDraftGrid): CellDraft {
  const { anchor, end } = cell.selection;
  const column = (grid: TemplateGrid) => grid.overrides[anchor.column] ?? grid.base;
  const previous = column(before.grid);
  function selectionIn(cells: GridCell[], boundary: number): GridSelection {
    function locate(start: number) {
      const oldCell = previous.find(item => item.start <= start && start < item.end);
      const center = (start + ((oldCell?.end ?? start) - start) / 2 + before.boundary - boundary + day) % day;
      return cells.find(item => item.start <= center && center < item.end)?.start ?? start;
    }
    return { anchor: { ...anchor, start: locate(anchor.start) }, end: locate(end) };
  }

  const selection = selectionIn(column(after.grid), after.boundary);
  const initial = readCellValues(selectedCells(column(after.grid), selection), after.boundary);
  const originalColumn = column(before.original);
  const currentColumn = column(after.original);
  const original = readCellValues(selectedCells(originalColumn, selectionIn(originalColumn, before.boundary)), before.boundary);
  const current = readCellValues(selectedCells(currentColumn, selectionIn(currentColumn, after.boundary)), after.boundary);
  const values = { ...cell.values };
  const conflicts: CellConflict[] = [];
  function compare<Field extends Exclude<keyof CellValues, 'split'>>(field: Field) {
    const unresolved = cell.conflicts?.some(conflict => conflict.field === field);
    if ((!unresolved && current[field] === original[field]) || current[field] === values[field]) return;
    if (!unresolved && values[field] === original[field]) values[field] = current[field];
    else conflicts.push({ field, current: current[field] } as CellConflict);
  }
  compare('start');
  compare('end');
  compare('tagId');
  compare('fixed');
  return { ...cell, selection, initial, values, conflicts };
}
