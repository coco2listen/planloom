import { LockKeyhole, Pencil, Undo2 } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type Dispatch, type SetStateAction, type PointerEvent as ReactPointerEvent } from 'react';
import { Button } from '../../../components/ui/button';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import type { ActivityTagVO } from '../types/schedule';
import { readCellValues, selectedCells, type CellDraft, type GridLocation, type GridSelection } from './scheduleCellDraft';
import { ScheduleCellEditor } from './ScheduleCellEditor';
import { scheduleTagTone, weekdays } from './schedulePresentation';
import {
  activityEqual, applySuggestions, day, gridBoundaries, gridTime, hour, setGridColumn,
  type GridCell, type GridSuggestion, type TemplateGrid,
} from './templateGrid';

const columns = ['基础', '周一', '周二', '周三', '周四', '周五', '周六', '周日'];
const columnNames = ['基础模板', ...weekdays];
const ticks = Array.from({ length: 25 }, (_, index) => index * hour);
// 中间列的左右都可能放不下编辑弹层，改为在格子的上下定位。
const compactEditorQuery = '(max-width: 1200px)';

function sameColumnOrder({ anchor, end }: GridSelection) {
  return [Math.min(anchor.start, end), Math.max(anchor.start, end)];
}

function position(start: number, end?: number): CSSProperties {
  return { top: `${start / day * 100}%`, height: end === undefined ? undefined : `${(end - start) / day * 100}%` };
}

function blocks(cells: GridCell[]) {
  const result: GridCell[] = [];
  for (const cell of cells) {
    if (!cell.activity) continue;
    const previous = result.at(-1);
    if (previous?.end === cell.start && activityEqual(previous.activity, cell.activity)) {
      previous.end = cell.end;
    } else {
      result.push({ ...cell });
    }
  }
  return result;
}

export function ScheduleWeekMatrix({ grid, boundary, tags, suggestions, disabled, highlighted,
  removedOverrides, cellDraft, cellDirty, editCell, setCell, focusForCell, rememberCellFocus, onChange, addOverride, removeOverride, undoOverride }: {
  grid: TemplateGrid;
  boundary: number;
  tags: ActivityTagVO[];
  suggestions: GridSuggestion[];
  disabled: boolean;
  highlighted?: GridLocation;
  removedOverrides: Partial<Record<number, GridCell[]>>;
  cellDraft?: CellDraft;
  cellDirty: boolean;
  editCell: (cell: CellDraft | undefined) => void;
  setCell: Dispatch<SetStateAction<CellDraft | undefined>>;
  focusForCell: (cell: CellDraft) => CellDraft['focus'];
  rememberCellFocus: (selection: GridSelection, focus: NonNullable<CellDraft['focus']>) => void;
  onChange: (grid: TemplateGrid) => void;
  addOverride: (weekday: number) => void;
  removeOverride: (weekday: number) => void;
  undoOverride: (weekday: number) => void;
}) {
  const selection = cellDraft?.selection;
  const [dragRange, setDragRange] = useState<GridSelection>();
  const [menu, setMenu] = useState<number>();
  const [compactEditor, setCompactEditor] = useState(() => window.matchMedia(compactEditorQuery).matches);
  const pointer = useRef<(GridSelection & { id: number; dragging: boolean })>(undefined);
  const suppressClick = useRef(false);
  const root = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const keepGridFocus = useRef(false);
  const active = disabled ? undefined : selection;
  const range = disabled ? undefined : dragRange ?? active;
  const tagById = new Map(tags.map(tag => [tag.activityTagId, tag]));
  const offHours = [...new Set([grid.base, ...Object.values(grid.overrides)].flatMap(cells => cells ? gridBoundaries(cells) : []))].sort((a, b) => a - b);
  const activeCells = active ? (grid.overrides[active.anchor.column] ?? grid.base) : undefined;
  const selected = active && activeCells ? selectedCells(activeCells, active) : undefined;
  const editor = useRef<HTMLDivElement>(null);

  function cellButton({ column, start }: GridLocation) {
    return root.current?.querySelector<HTMLButtonElement>(`[data-column="${column}"][data-start="${start}"]`);
  }

  function closeEditor(refocus = true) {
    editCell(undefined);
    if (refocus && active) {
      requestAnimationFrame(() => cellButton({ column: active.anchor.column, start: active.end })?.focus({ preventScroll: true }));
    }
  }

  function rememberFocus(element: HTMLElement) {
    const target = element.closest<HTMLElement>('[data-editor-focus]');
    const key = target?.dataset.editorFocus;
    if (!key || !active) return;
    const input = editor.current?.querySelector<HTMLInputElement>(`input[data-editor-focus="${CSS.escape(key)}"]`);
    const focus: CellDraft['focus'] = { key };
    if (input?.selectionStart != null && input.selectionEnd != null) {
      focus.selection = [input.selectionStart, input.selectionEnd, input.selectionDirection ?? 'none'];
    }
    rememberCellFocus(active, focus);
  }

  const rememberSelection = useEffectEvent(() => {
    const focused = document.activeElement;
    if (focused instanceof HTMLInputElement && editor.current?.contains(focused)) rememberFocus(focused);
  });

  useEffect(() => {
    const onSelection = () => rememberSelection();
    document.addEventListener('selectionchange', onSelection);
    return () => document.removeEventListener('selectionchange', onSelection);
  }, []);

  function restoreFocus(event: Event) {
    if (keepGridFocus.current) {
      event.preventDefault();
      return;
    }
    const remembered = cellDraft && focusForCell(cellDraft);
    if (!active || !remembered) return;
    event.preventDefault();
    const focused = document.activeElement;
    const anchor = cellButton({ column: active.anchor.column, start: active.end });
    if (focused && focused !== document.body && focused !== anchor && !editor.current?.contains(focused)) return;
    const { key, selection } = remembered;
    const target = key === 'grid' ? anchor
      : editor.current?.querySelector<HTMLElement>(`[data-editor-focus="${CSS.escape(key)}"]:not(:disabled)`);
    (target ?? anchor)?.focus({ preventScroll: true });
    if (selection && target instanceof HTMLInputElement) target.setSelectionRange(...selection);
  }

  useEffect(() => {
    const query = window.matchMedia(compactEditorQuery);
    const onChange = () => setCompactEditor(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!highlighted) return;
    const element = root.current?.querySelector<HTMLElement>(
      `[data-column="${highlighted.column}"][data-start="${highlighted.start}"]`,
    );
    element?.scrollIntoView({ block: 'center', inline: 'nearest' });
    element?.focus({ preventScroll: true });
  }, [highlighted]);

  function editSelection(next: GridSelection, keyboard = false) {
    if (disabled || cellDirty) return;
    const { column } = next.anchor;
    const cells = grid.overrides[column] ?? grid.base;
    const values = readCellValues(selectedCells(cells, next), boundary);
    if (column > 0 && !grid.overrides[column]) addOverride(column);
    keepGridFocus.current = keyboard;
    editCell({ selection: next, initial: values, values, focus: keyboard ? { key: 'grid' } : undefined });
    if (keyboard) requestAnimationFrame(() => cellButton({ column, start: next.end })?.focus());
  }

  function clearPointer() {
    const current = pointer.current;
    pointer.current = undefined;
    if (!current?.dragging) return;
    suppressClick.current = true;
    setDragRange(undefined);
    if (body.current?.hasPointerCapture(current.id)) body.current.releasePointerCapture(current.id);
  }

  function hitCell(x: number, y: number) {
    return document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-column][data-start]');
  }

  function movePointer(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = pointer.current;
    if (!drag || drag.id !== event.pointerId || disabled) return;
    if (event.clientX < 0 || event.clientY < 0 || event.clientX >= window.innerWidth || event.clientY >= window.innerHeight) {
      clearPointer();
      return;
    }
    const target = hitCell(event.clientX, event.clientY);
    if (!target || Number(target.dataset.column) !== drag.anchor.column) return;
    const end = Number(target.dataset.start);
    if (end === drag.end) return;
    if (!drag.dragging) {
      drag.dragging = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    drag.end = end;
    setDragRange({ anchor: drag.anchor, end });
  }

  const finishPointer = useEffectEvent((event: PointerEvent) => {
    const current = pointer.current;
    if (!current || current.id !== event.pointerId) return;
    clearPointer();
    if (!current.dragging || event.type !== 'pointerup') return;
    const target = hitCell(event.clientX, event.clientY);
    if (target && Number(target.dataset.column) === current.anchor.column) {
      editSelection({ anchor: current.anchor, end: Number(target.dataset.start) });
    }
  });

  useEffect(() => {
    const finish = (event: PointerEvent) => finishPointer(event);
    const leave = (event: PointerEvent) => { if (!event.relatedTarget && !pointer.current?.dragging) clearPointer(); };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !pointer.current) return;
      suppressClick.current = true;
      event.preventDefault();
      event.stopPropagation();
      clearPointer();
    };
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    window.addEventListener('pointerout', leave);
    window.addEventListener('blur', clearPointer);
    window.addEventListener('resize', clearPointer);
    window.addEventListener('keydown', escape, true);
    return () => {
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      window.removeEventListener('pointerout', leave);
      window.removeEventListener('blur', clearPointer);
      window.removeEventListener('resize', clearPointer);
      window.removeEventListener('keydown', escape, true);
    };
  }, []);

  useEffect(() => { if (disabled) clearPointer(); }, [disabled]);

  return <Popover open={!dragRange && !!selected?.length} onOpenChange={open => { if (!open) closeEditor(); }}>
    <section className="schedule-matrix" aria-label="作息周矩阵" ref={root}>
      <div className="schedule-matrix-header">
        <span aria-hidden="true" />
        {columns.map((name, column) => <div className="schedule-week-header" key={name}>
          {column === 0 ? <span className="schedule-base-pill">{name}</span> : removedOverrides[column] ? <>
            <span className="schedule-removed-weekday">{name}</span>
            <button className="schedule-undo" type="button" disabled={disabled} onClick={() => undoOverride(column)}
              aria-label={`${name}撤销`}><Undo2 size={13} aria-hidden="true" />撤销</button>
          </> : grid.overrides[column] ? <Popover open={!disabled && menu === column}
            onOpenChange={open => { if (open && cellDirty) return; closeEditor(false); setMenu(open ? column : undefined); }}>
            <PopoverTrigger asChild>
              <button type="button" className="schedule-week-menu" disabled={disabled}
                title="已单独设置" aria-label={`${name}已单独设置`}>{name}<Pencil size={12} aria-hidden="true" /></button>
            </PopoverTrigger>
            <PopoverContent className="ui-theme schedule-override-menu" align="end">
              <span className="schedule-muted">{name}已单独设置</span>
              <Button type="button" variant="ghost" size="sm" onClick={() => { removeOverride(column); setMenu(undefined); }}>
                移除单独设置，改回沿用基础
              </Button>
            </PopoverContent>
          </Popover> : <span>{name}</span>}
        </div>)}
      </div>
      <div className="schedule-matrix-body" ref={body} onPointerMove={movePointer}
        onLostPointerCapture={event => {
          if (event.target === body.current && event.pointerId === pointer.current?.id) clearPointer();
        }}>
        <div className="schedule-time-axis" aria-hidden="true">
          {ticks.map(time => <span key={time} className="schedule-time-tick" style={position(time)}>{gridTime(time, boundary)}</span>)}
          {offHours.map(time => <span key={time} className="schedule-time-tick schedule-time-exact" style={position(time)}>
            {gridTime(time, boundary)}
          </span>)}
        </div>
        {columns.map((name, column) => {
          const cells = grid.overrides[column] ?? grid.base;
          return <div className="schedule-week-column" role="group" aria-label={columnNames[column]} key={name}>
            {cells.map(cell => {
              const [from, to] = range ? sameColumnOrder(range) : [-1, -1];
              const chosen = range?.anchor.column === column && cell.start >= from && cell.start <= to;
              const target = highlighted?.column === column && highlighted.start === cell.start;
              const tag = cell.activity ? tagById.get(cell.activity.activityTagId) : undefined;
              const style = { ...position(cell.start, cell.end), ...scheduleTagTone(tag) };
              const label = `${columnNames[column]} ${gridTime(cell.start, boundary)} – ${gridTime(cell.end, boundary)} ${tag?.name ?? '未安排'}`;
              const button = <button key={cell.start} type="button" className="schedule-cell" disabled={disabled}
                data-column={column} data-start={cell.start} data-empty={!cell.activity} data-selected={chosen}
                data-highlighted={target} aria-label={label} aria-keyshortcuts="Shift+ArrowUp Shift+ArrowDown" title={label}
                aria-expanded={active?.anchor.column === column && active.end === cell.start}
                onPointerDown={event => {
                  if (event.button !== 0 || !event.isPrimary) return;
                  clearPointer();
                  suppressClick.current = false;
                  if (event.shiftKey || cellDirty) return;
                  pointer.current = { id: event.pointerId, anchor: { column, start: cell.start }, end: cell.start, dragging: false };
                }}
                onKeyDown={event => {
                  if (!event.shiftKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
                  event.preventDefault();
                  clearPointer();
                  const ongoingRange = keepGridFocus.current && selection?.anchor.column === column;
                  const cursor = ongoingRange ? selection.end : cell.start;
                  const index = cells.findIndex(item => item.start === cursor) + (event.key === 'ArrowDown' ? 1 : -1);
                  const next = cells[index];
                  if (!next) return;
                  const anchor = selection?.anchor.column === column ? selection.anchor : { column, start: cell.start };
                  editSelection({ anchor, end: next.start }, true);
                }}
                onClick={event => {
                  if (event.detail && suppressClick.current) return;
                  const anchor = event.shiftKey && selection?.anchor.column === column
                    ? selection.anchor : { column, start: cell.start };
                  editSelection({ anchor, end: cell.start });
                }} style={style} />;
              return active?.anchor.column === column && active.end === cell.start
                ? <PopoverAnchor asChild key={cell.start}>{button}</PopoverAnchor> : button;
            })}
            {blocks(cells).map(block => {
              const activity = block.activity!;
              const tag = tagById.get(activity.activityTagId);
              return <span key={block.start} aria-hidden="true" className="schedule-block-label"
                style={{ ...position(block.start, block.end), ...scheduleTagTone(tag) }}>
                {block.end - block.start >= 20 && <>{tag?.name}
                  {activity.fixedOccupied && <LockKeyhole size={11} />}</>}
              </span>;
            })}
            {column === 0 && suggestions.map(suggestion => <button key={suggestion.start} type="button"
              className="schedule-suggestion" style={{ ...position(suggestion.start, suggestion.end), ...scheduleTagTone(suggestion.tag) }}
              aria-label={`采用${suggestion.tag.name}建议 ${gridTime(suggestion.start, boundary)}`}
              onClick={() => onChange(setGridColumn(grid, column, applySuggestions(cells, [suggestion])))} disabled={disabled}>
              {suggestion.tag.name}
            </button>)}
          </div>;
        })}
      </div>
    </section>
    {active && !dragRange && cellDraft && activeCells && selected && selected.length > 0 &&
      <PopoverContent side={compactEditor ? 'bottom' : 'right'} sideOffset={12} align="start" collisionPadding={12} aria-label="编辑作息格子"
        ref={editor} className="ui-theme schedule-grid-popover" onOpenAutoFocus={restoreFocus}
        onFocusCapture={event => rememberFocus(event.target as HTMLElement)}
        onCloseAutoFocus={event => event.preventDefault()}
        onInteractOutside={event => {
          if (cellDirty || (event.target as HTMLElement).closest('.schedule-cell')) event.preventDefault();
        }}>
        <ScheduleCellEditor key={`${active.anchor.column}:${active.anchor.start}:${active.end}`} selected={selected} cells={activeCells}
          boundary={boundary} tags={tags} draft={cellDraft}
          change={draft => setCell(previous => previous?.selection === active ? { ...draft, focus: previous.focus } : previous)}
          close={closeEditor}
          apply={cells => {
            onChange(setGridColumn(grid, active.anchor.column, cells));
            setCell(undefined);
            const point = cells.find(cell => cell.start <= active.end && active.end < cell.end);
            requestAnimationFrame(() => cellButton({ column: active.anchor.column, start: point?.start ?? active.end })?.focus({ preventScroll: true }));
          }} />
      </PopoverContent>}
  </Popover>;
}
