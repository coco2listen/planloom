import { ArrowDown, ChevronDown, LockKeyhole, Pencil, Undo2 } from 'lucide-react';
import { useEffect, useEffectEvent, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type Dispatch, type SetStateAction, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Dialog } from '../../../components/common/Dialog';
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
const columnTitles = [columnNames[0], ...columns.slice(1)];
const ticks = Array.from({ length: 25 }, (_, index) => index * hour);
const singleDayQuery = '(max-width: 640px)';
// 中间列的左右都可能放不下编辑弹层，改为在格子的上下定位。
const compactEditorQuery = '(max-width: 1200px)';

function sameColumnOrder({ anchor, end }: GridSelection) {
  return [Math.min(anchor.start, end), Math.max(anchor.start, end)];
}

function position(start: number, end?: number): CSSProperties {
  return { top: `${start / day * 100}%`, height: end === undefined ? undefined : `${(end - start) / day * 100}%` };
}

type ActivityBlock = GridCell & { original?: GridCell['activity'] };

function appendBlock(blocks: ActivityBlock[], start: number, end: number, activity: GridCell['activity'],
  original?: GridCell['activity']) {
  const previous = blocks.at(-1);
  if (previous?.end === start && activityEqual(previous.activity, activity)
      && (previous.original === original || activityEqual(previous.original ?? null, original ?? null))) {
    previous.end = end;
  } else {
    blocks.push(original === undefined ? { start, end, activity } : { start, end, activity, original });
  }
}

function activityBlocks(cells: GridCell[]) {
  const blocks: ActivityBlock[] = [];
  for (const { start, end, activity } of cells) appendBlock(blocks, start, end, activity);
  return blocks;
}

function overrideChanges(base: GridCell[], override: GridCell[]) {
  const blocks: ActivityBlock[] = [];
  let baseIndex = 0;
  let overrideIndex = 0;
  while (baseIndex < base.length && overrideIndex < override.length) {
    const original = base[baseIndex];
    const current = override[overrideIndex];
    const end = Math.min(original.end, current.end);
    if (!activityEqual(original.activity, current.activity)) {
      appendBlock(blocks, Math.max(original.start, current.start), end, current.activity, original.activity);
    }
    if (original.end <= end) baseIndex++;
    if (current.end <= end) overrideIndex++;
  }
  return blocks;
}

function weekColumns(grid: TemplateGrid) {
  const baseBlocks = activityBlocks(grid.base);
  return columns.map((name, column) => {
    const override = grid.overrides[column];
    return { name, column, override, cells: override ?? grid.base,
      blocks: override ? activityBlocks(override) : baseBlocks,
      changes: override ? overrideChanges(grid.base, override) : [] };
  });
}

export function ScheduleWeekMatrix({ restoreAction, grid, boundary, tags, suggestions, disabled, highlighted,
  removedOverrides, cellDraft, cellDirty, editCell, setCell, focusForCell, rememberCellFocus, onChange, applyCell,
  addOverride, removeOverride, undoOverride }: {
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
  applyCell: (column: number, cells: GridCell[]) => void;
  addOverride: (weekday: number) => void;
  removeOverride: (weekday: number) => void;
  undoOverride: (weekday: number) => void;
  restoreAction?: ReactNode;
}) {
  const selection = cellDraft?.selection;
  const gridId = useId();
  const [dragRange, setDragRange] = useState<GridSelection>();
  const [menu, setMenu] = useState<number>();
  const [compactEditor, setCompactEditor] = useState(() => window.matchMedia(compactEditorQuery).matches);
  const [narrow, setNarrow] = useState(() => window.matchMedia(singleDayQuery).matches);
  const [showGrid, setShowGrid] = useState(!!selection);
  const [singleDay, setSingleDay] = useState(selection?.anchor.column ?? 0);
  const [tapRange, setTapRange] = useState<GridLocation | 'start'>();
  const pointer = useRef<(GridSelection & { id: number; dragging: boolean })>(undefined);
  const suppressClick = useRef(false);
  const root = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const daySelector = useRef<HTMLSelectElement>(null);
  const keepGridFocus = useRef(false);
  const pendingGridFocus = useRef<GridLocation>(undefined);
  const active = disabled ? undefined : selection;
  const visibleColumn = active?.anchor.column ?? singleDay;
  const range = disabled ? undefined : dragRange ?? active
    ?? (narrow && tapRange && tapRange !== 'start' ? { anchor: tapRange, end: tapRange.start } : undefined);
  const tagById = new Map(tags.map(tag => [tag.activityTagId, tag]));
  const columnViews = useMemo(() => weekColumns(grid), [grid]);
  const visible = columnViews[visibleColumn] ?? columnViews[0];
  const gridVisible = !narrow || showGrid || !!range;
  const timeColumns = narrow ? [visible.cells] : [grid.base, ...Object.values(grid.overrides)];
  const offHours = [...new Set(timeColumns.flatMap(cells => cells ? gridBoundaries(cells) : []))].sort((a, b) => a - b);
  const activeCells = active && (columnViews[active.anchor.column]?.cells ?? grid.base);
  const selected = active && activeCells ? selectedCells(activeCells, active) : undefined;
  const editor = useRef<HTMLDivElement>(null);
  const exitingPopover = useRef<HTMLDivElement>(null);
  const popoverAnchor = useRef<HTMLButtonElement>(null);
  const previousAnchor = useRef<GridSelection>(undefined);
  const previousForm = useRef<ReactNode>(null);
  const editorOpen = !dragRange && !!selected?.length && (!narrow || !keepGridFocus.current);

  function cellButton({ column, start }: GridLocation) {
    return root.current?.querySelector<HTMLButtonElement>(`[data-column="${column}"][data-start="${start}"]`);
  }

  function restoreGridFocus(location: GridLocation) {
    requestAnimationFrame(() => {
      if (editor.current?.closest('[data-state="open"]')) return;
      const button = cellButton(location);
      if (button?.disabled) pendingGridFocus.current = location;
      else button?.focus({ preventScroll: true });
    });
  }

  useEffect(() => {
    const location = pendingGridFocus.current;
    if (disabled || !location) return;
    pendingGridFocus.current = undefined;
    if (document.activeElement === document.body) restoreGridFocus(location);
  }, [disabled]);

  function closeEditor(refocus = true) {
    keepGridFocus.current = false;
    editCell(undefined);
    if (refocus && active) {
      restoreGridFocus({ column: active.anchor.column, start: active.end });
    }
  }

  function rememberFocus(element: HTMLElement) {
    const target = element.closest<HTMLElement>('[data-editor-focus]');
    const key = target?.dataset.editorFocus;
    if (!key || !active) return;
    keepGridFocus.current = false;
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

  function editorFocus() {
    const remembered = cellDraft && focusForCell(cellDraft);
    const key = remembered?.key === 'grid' ? 'close' : remembered?.key;
    const target = key && editor.current?.querySelector<HTMLElement>(`[data-editor-focus="${CSS.escape(key)}"]:not(:disabled)`);
    const caret = remembered?.selection;
    return {
      target: target || editor.current?.querySelector<HTMLElement>('[data-editor-focus="close"]') || null,
      restoreCaret: () => {
        if (caret && target instanceof HTMLInputElement) target.setSelectionRange(...caret);
      },
    };
  }

  const focusReopenedPopover = useEffectEvent(() => {
    const { target, restoreCaret } = editorFocus();
    target?.focus({ preventScroll: true });
    restoreCaret();
  });

  useLayoutEffect(() => {
    const node = editor.current;
    if (!narrow && editorOpen && node && node === exitingPopover.current &&
        !keepGridFocus.current && !node.contains(document.activeElement)) {
      focusReopenedPopover();
    }
    exitingPopover.current = !narrow && !editorOpen ? node : null;
  }, [editorOpen, narrow]);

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
    const { target, restoreCaret } = editorFocus();
    target?.focus({ preventScroll: true });
    restoreCaret();
  }

  useEffect(() => {
    const query = window.matchMedia(compactEditorQuery);
    const singleDay = window.matchMedia(singleDayQuery);
    const onChange = () => setCompactEditor(query.matches);
    const onSingleDayChange = () => {
      rememberSelection();
      if (body.current?.contains(document.activeElement)) setShowGrid(true);
      setNarrow(singleDay.matches);
      setTapRange(undefined);
    };
    query.addEventListener('change', onChange);
    singleDay.addEventListener('change', onSingleDayChange);
    return () => {
      query.removeEventListener('change', onChange);
      singleDay.removeEventListener('change', onSingleDayChange);
    };
  }, []);

  useEffect(() => {
    if (!highlighted) return;
    setShowGrid(true);
    setSingleDay(highlighted.column);
    const frame = requestAnimationFrame(() => {
      const element = cellButton(highlighted);
      element?.scrollIntoView({ block: 'center', inline: 'nearest' });
      element?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [highlighted]);

  function editSelection(next: GridSelection, keyboard = false) {
    if (disabled || cellDirty) return;
    const { column } = next.anchor;
    const cells = columnViews[column]?.cells ?? grid.base;
    const values = readCellValues(selectedCells(cells, next), boundary);
    setSingleDay(column);
    setShowGrid(true);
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

  useEffect(() => {
    if (!disabled) return;
    clearPointer();
    setTapRange(undefined);
  }, [disabled]);

  function changeDay(column: number) {
    closeEditor(false);
    setMenu(undefined);
    setTapRange(undefined);
    setSingleDay(column);
  }

  function showTime(start: number) {
    const cell = visible.cells.find(item => item.start <= start && start < item.end);
    if (!cell) return;
    setShowGrid(true);
    requestAnimationFrame(() => {
      const element = cellButton({ column: visibleColumn, start: cell.start });
      element?.scrollIntoView({ block: 'center' });
      element?.focus({ preventScroll: true });
    });
  }

  function activityName(activity: GridCell['activity']) {
    return activity ? tagById.get(activity.activityTagId)?.name ?? '活动' : '未安排';
  }

  function timeRow(cell: ActivityBlock) {
    const { original } = cell;
    const time = `${gridTime(cell.start, boundary)}–${gridTime(cell.end, boundary)}`;
    const activity = activityName(cell.activity);
    const originalLabel = original === undefined ? undefined
      : `基础 · ${activityName(original)}${original?.fixedOccupied ? ' · 固定占用' : ''}`;
    const description = [originalLabel, cell.activity?.fixedOccupied ? '固定占用' : undefined].filter(Boolean).join('，');
    return <li key={cell.start}>
      <button type="button" className="schedule-overview-row" disabled={disabled}
        aria-label={`定位 ${time} ${activity}`} aria-description={description || undefined}
        onClick={() => showTime(cell.start)}>
        <span className="schedule-overview-time">{time}</span>
        <span>
          {originalLabel && <small>{originalLabel}</small>}
          <span className="schedule-overview-activity">{activity}
            {cell.activity?.fixedOccupied && <LockKeyhole size={12} aria-hidden="true" />}
          </span>
        </span>
        <ArrowDown size={14} aria-hidden="true" />
      </button>
    </li>;
  }

  const form = editorOpen && active && cellDraft && activeCells && selected &&
    <ScheduleCellEditor key={`${active.anchor.column}:${active.anchor.start}:${active.end}`} selected={selected} cells={activeCells}
      selectionLabel={active.anchor.column > 0 ? columnTitles[active.anchor.column] : undefined}
      narrow={narrow} boundary={boundary} tags={tags} draft={cellDraft}
      change={draft => setCell(previous => previous?.selection === active ? { ...draft, focus: previous.focus } : previous)}
      close={() => closeEditor()}
      apply={cells => {
        applyCell(active.anchor.column, cells);
        const point = cells.find(cell => cell.start <= active.end && active.end < cell.end);
        restoreGridFocus({ column: active.anchor.column, start: point?.start ?? active.end });
      }} />;

  useLayoutEffect(() => {
    if (form && active) {
      previousForm.current = form;
      previousAnchor.current = active;
    }
  }, [form, active]);

  return <Popover open={!narrow && editorOpen} onOpenChange={open => { if (!open) closeEditor(); }}>
    <PopoverAnchor virtualRef={popoverAnchor} />
    <section className="schedule-matrix" aria-label={narrow ? '单日作息' : '作息周矩阵'} ref={root}>
      <div className="schedule-matrix-header">
        {narrow && <div className="schedule-day-controls">
          <select ref={daySelector} aria-label="显示日期" value={visibleColumn} disabled={cellDirty}
            onChange={event => changeDay(Number(event.target.value))}>
            {columnTitles.map((name, column) => <option key={name} value={column}>{name}</option>)}
          </select>
          <Button type="button" variant="ghost" size="sm" aria-expanded={gridVisible} aria-controls={gridId} disabled={cellDirty}
            onClick={() => {
              closeEditor(false);
              setTapRange(undefined);
              setShowGrid(!gridVisible);
            }}>{gridVisible ? '查看概览' : '打开时间网格'}</Button>
          {gridVisible && restoreAction}
          {gridVisible && <Button className="schedule-multiselect" type="button" variant="ghost" size="sm"
            aria-pressed={!!tapRange} disabled={disabled || cellDirty}
            onClick={() => { closeEditor(false); setTapRange(tapRange ? undefined : 'start'); }}>选择多格</Button>}
          <span className="schedule-range-instruction schedule-muted" role="status">
            {tapRange === 'start' ? '选择第一格' : tapRange ? '选择范围的最后一格' : ''}
          </span>
        </div>}
        <span aria-hidden="true" hidden={narrow && visibleColumn === 0} />
        {columnViews.map(({ name, column, override }) => <div className="schedule-week-header" key={name} hidden={narrow && (column === 0 || column !== visibleColumn)}>
          {column === 0 ? <span className="schedule-base-pill">{name}</span> : removedOverrides[column] ? <>
            <span className="schedule-removed-weekday">{name}</span>
            <button className="schedule-undo" type="button" disabled={disabled} onClick={() => undoOverride(column)}
              aria-label={`${name}撤销`}><Undo2 size={13} aria-hidden="true" />撤销</button>
          </> : <Popover open={!disabled && menu === column && (!narrow || column === visibleColumn)}
            onOpenChange={open => {
              if (open) {
                if (cellDirty) return;
                closeEditor(false);
                setTapRange(undefined);
              }
              setMenu(open ? column : undefined);
            }}>
            <PopoverTrigger asChild>
              <button type="button" className="schedule-week-menu" disabled={disabled}
                title={override ? '已单独设置' : '沿用基础'}
                aria-label={`${name}${override ? '已单独设置' : '沿用基础'}`}>
                {!narrow && name}{override
                  ? <><Pencil size={12} aria-hidden="true" /><span className="schedule-override-label">覆盖</span></>
                  : <>{narrow && '沿用基础'}<ChevronDown size={12} aria-hidden="true" /></>}
              </button>
            </PopoverTrigger>
            <PopoverContent className="ui-theme schedule-override-menu" align="end">
              <span className="schedule-muted">{name}{override ? '已单独设置' : '沿用基础'}</span>
              {override
                ? <Button type="button" variant="ghost" size="sm" onClick={() => { removeOverride(column); setMenu(undefined); }}>
                  移除单独设置，改回沿用基础
                </Button>
                : <Button type="button" variant="ghost" size="sm" onClick={() => { addOverride(column); setMenu(undefined); }}>
                  单独设置
                </Button>}
            </PopoverContent>
          </Popover>}
        </div>)}
      </div>
      {narrow && !gridVisible && <div className="schedule-overview">
        {visibleColumn === 0 && columnViews.some(({ override }) => override) &&
          <div className="schedule-override-shortcuts" role="group" aria-label="覆盖基础作息的星期">
            {columnViews.flatMap(({ name, column, override }) => override
              ? [<Button key={column} type="button" variant="ghost" size="sm" onClick={() => {
                changeDay(column);
                daySelector.current?.focus();
              }}>
                {name}覆盖
              </Button>] : [])}
          </div>}
        {visible.override && <section aria-label="覆盖时段">
          <h2>覆盖时段</h2>
          {visible.changes.length > 0
            ? <ul>{visible.changes.map(timeRow)}</ul>
            : <p className="schedule-muted">各时段与基础模板相同</p>}
        </section>}
        <section aria-label="全天概览">
          <h2>全天概览</h2>
          <ul>{visible.blocks.map(timeRow)}</ul>
        </section>
      </div>}
      <div id={gridId} className="schedule-matrix-body" ref={body} hidden={!gridVisible} onPointerMove={movePointer}
        onLostPointerCapture={event => {
          if (event.target === body.current && event.pointerId === pointer.current?.id) clearPointer();
        }}>
        <div className="schedule-time-axis" aria-hidden="true">
          {ticks.map(time => <span key={time} className="schedule-time-tick" style={position(time)}>{gridTime(time, boundary)}</span>)}
          {offHours.map(time => <span key={time} className="schedule-time-tick schedule-time-exact" style={position(time)}>
            {gridTime(time, boundary)}
          </span>)}
        </div>
        {columnViews.map(({ name, column, override, cells, blocks, changes }) => {
          const isChanged = (start: number, end: number) =>
            changes.some(change => change.start < end && start < change.end);
          return <div className="schedule-week-column" role="group" aria-label={columnNames[column]} key={name}
            data-base={column === 0} data-inherited={column > 0 && !override}
            hidden={narrow && column !== visibleColumn}>
            {cells.map((cell, index) => {
              const [from, to] = range ? sameColumnOrder(range) : [-1, -1];
              const chosen = range?.anchor.column === column && cell.start >= from && cell.start <= to;
              const target = highlighted?.column === column && highlighted.start === cell.start;
              const changed = isChanged(cell.start, cell.end);
              const tag = cell.activity ? tagById.get(cell.activity.activityTagId) : undefined;
              const style = { ...position(cell.start, cell.end), ...scheduleTagTone(tag) };
              const label = `${columnNames[column]} ${gridTime(cell.start, boundary)} – ${gridTime(cell.end, boundary)} ${tag?.name ?? '未安排'}`;
              const isAnchor = active?.anchor.column === column && active.end === cell.start;
              const anchor = active ?? previousAnchor.current;
              const isPopoverAnchor = anchor?.anchor.column === column && anchor.end === cell.start;
              const joinedAbove = !!cell.activity && activityEqual(cells[index - 1]?.activity ?? null, cell.activity);
              const joinedBelow = !!cell.activity && activityEqual(cells[index + 1]?.activity ?? null, cell.activity);
              return <button key={cell.start} type="button" className="schedule-cell" disabled={disabled}
                ref={isPopoverAnchor ? popoverAnchor : undefined} data-joined-above={joinedAbove} data-joined-below={joinedBelow}
                data-column={column} data-start={cell.start} data-empty={!cell.activity} data-selected={chosen}
                data-highlighted={target} data-override-change={changed} aria-label={label}
                aria-description={changed ? '包含覆盖时段' : undefined} aria-keyshortcuts="Shift+ArrowUp Shift+ArrowDown" title={label}
                aria-expanded={isAnchor && editorOpen}
                onPointerDown={event => {
                  if (event.button !== 0 || !event.isPrimary) return;
                  clearPointer();
                  suppressClick.current = false;
                  if (event.shiftKey || cellDirty || (narrow && event.pointerType === 'touch')) return;
                  pointer.current = { id: event.pointerId, anchor: { column, start: cell.start }, end: cell.start, dragging: false };
                }}
                onKeyDown={event => {
                  if (narrow && event.key === 'Escape' && (keepGridFocus.current || tapRange)) {
                    event.preventDefault();
                    setTapRange(undefined);
                    closeEditor();
                    return;
                  }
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
                  const location = { column, start: cell.start };
                  if (narrow && tapRange === 'start') {
                    setTapRange(location);
                    return;
                  }
                  const anchor = narrow && tapRange && tapRange !== 'start' ? tapRange
                    : (event.shiftKey || (narrow && keepGridFocus.current)) && selection?.anchor.column === column
                      ? selection.anchor : location;
                  setTapRange(undefined);
                  editSelection({ anchor, end: location.start });
                }} style={style} />;
            })}
            {blocks.filter(block => block.activity).map(block => {
              const activity = block.activity!;
              const tag = tagById.get(activity.activityTagId);
              return <span key={block.start} aria-hidden="true" className="schedule-block-label"
                data-override-change={isChanged(block.start, block.end)}
                style={{ ...position(block.start, block.end), ...scheduleTagTone(tag) }}>
                {block.end - block.start >= 20 && <>{tag?.name}
                  {activity.fixedOccupied && <LockKeyhole size={11} />}</>}
              </span>;
            })}
            {!narrow && changes.map(change => <span key={change.start}
              aria-hidden="true" className="schedule-override-marker" style={position(change.start, change.end)} />)}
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
    {narrow
      ? <Dialog title="编辑作息格子" className="schedule-grid-sheet" design showDesignClose={false}
        open={editorOpen} overlayClassName="schedule-grid-sheet-scrim"
        close={() => closeEditor()} restoreFocus={() => false} initialFocus={() => {
          const { target, restoreCaret } = editorFocus();
          queueMicrotask(restoreCaret);
          return target;
        }}>
        <div className="schedule-sheet-content" ref={editor} onFocusCapture={event => rememberFocus(event.target as HTMLElement)}>
          {form || previousForm.current}
        </div>
      </Dialog>
      : <PopoverContent side={compactEditor ? 'bottom' : 'right'} sideOffset={12} align="start" collisionPadding={12} aria-label="编辑作息格子"
        ref={editor} className="ui-theme schedule-grid-popover" onOpenAutoFocus={restoreFocus}
        onFocusCapture={event => rememberFocus(event.target as HTMLElement)}
        onCloseAutoFocus={event => event.preventDefault()}
        onInteractOutside={event => {
          if (cellDirty || (event.target as HTMLElement).closest('.schedule-cell')) event.preventDefault();
        }}>
        {form || previousForm.current}
      </PopoverContent>}
  </Popover>;
}
