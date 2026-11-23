import { LockKeyhole, Pencil, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Button } from '../../../components/ui/button';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import type { ActivityTagVO } from '../types/schedule';
import { ScheduleCellEditor } from './ScheduleCellEditor';
import { scheduleTagTone, weekdays } from './schedulePresentation';
import {
  applySuggestions, day, gridBoundaries, gridTime, hour, setGridColumn,
  type GridCell, type GridSuggestion, type TemplateGrid,
} from './templateGrid';

const columns = ['基础', '周一', '周二', '周三', '周四', '周五', '周六', '周日'];
const columnNames = ['基础模板', ...weekdays];
const ticks = Array.from({ length: 25 }, (_, index) => index * hour);
// 中间列的左右都可能放不下编辑弹层，改为在格子的上下定位。
const compactEditorQuery = '(max-width: 1200px)';

export type GridLocation = { column: number; start: number };
type Selection = { anchor: GridLocation; end: number };

function sameColumnOrder({ anchor, end }: Selection) {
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
    if (previous?.end === cell.start && previous.activity?.activityTagId === cell.activity.activityTagId
      && previous.activity.fixedOccupied === cell.activity.fixedOccupied) {
      previous.end = cell.end;
    } else {
      result.push({ ...cell });
    }
  }
  return result;
}

export function ScheduleWeekMatrix({ grid, boundary, tags, suggestions, disabled, highlighted,
  removedOverrides, onChange, addOverride, removeOverride, undoOverride }: {
  grid: TemplateGrid;
  boundary: number;
  tags: ActivityTagVO[];
  suggestions: GridSuggestion[];
  disabled: boolean;
  highlighted?: GridLocation;
  removedOverrides: Partial<Record<number, GridCell[]>>;
  onChange: (grid: TemplateGrid) => void;
  addOverride: (weekday: number) => void;
  removeOverride: (weekday: number) => void;
  undoOverride: (weekday: number) => void;
}) {
  const [selection, setSelection] = useState<Selection>();
  const [dragRange, setDragRange] = useState<Selection>();
  const [menu, setMenu] = useState<number>();
  const [compactEditor, setCompactEditor] = useState(() => window.matchMedia(compactEditorQuery).matches);
  const pointer = useRef<{ anchor: GridLocation; end: number; dragging: boolean }>(undefined);
  const suppressClick = useRef(false);
  const root = useRef<HTMLElement>(null);
  const active = disabled ? undefined : selection;
  const range = dragRange ?? active;
  const tagById = new Map(tags.map(tag => [tag.activityTagId, tag]));
  const offHours = [...new Set([grid.base, ...Object.values(grid.overrides)].flatMap(cells => cells ? gridBoundaries(cells) : []))].sort((a, b) => a - b);
  const activeCells = active ? (active.anchor.column === 0 ? grid.base : grid.overrides[active.anchor.column]) : undefined;
  const selected = active && activeCells?.filter(cell => {
    const [from, to] = sameColumnOrder(active);
    return cell.start >= from && cell.start <= to;
  });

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

  useEffect(() => {
    function release() {
      const current = pointer.current;
      pointer.current = undefined;
      if (!current?.dragging) return;
      suppressClick.current = true;
      setDragRange(undefined);
      setSelection({ anchor: current.anchor, end: current.end });
      window.setTimeout(() => { suppressClick.current = false; }, 0);
    }
    function cancel() {
      pointer.current = undefined;
      setDragRange(undefined);
    }
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', cancel);
    return () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', cancel);
    };
  }, []);

  return <Popover open={!!selected?.length} onOpenChange={open => { if (!open) setSelection(undefined); }}>
    <section className="schedule-matrix" aria-label="作息周矩阵" ref={root}>
      <div className="schedule-matrix-header">
        <span aria-hidden="true" />
        {columns.map((name, column) => <div className="schedule-week-header" key={name}>
          {column === 0 ? <span className="schedule-base-pill">{name}</span> : removedOverrides[column] ? <>
            <span className="schedule-removed-weekday">{name}</span>
            <button className="schedule-undo" type="button" disabled={disabled} onClick={() => undoOverride(column)}
              aria-label={`${name}撤销`}><Undo2 size={13} aria-hidden="true" />撤销</button>
          </> : grid.overrides[column] ? <Popover open={!disabled && menu === column}
            onOpenChange={open => { setSelection(undefined); setMenu(open ? column : undefined); }}>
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
      <div className="schedule-matrix-body" onPointerMove={event => {
        const drag = pointer.current;
        if (!drag || disabled || !(event.buttons & 1)) return;
        const target = (event.target as HTMLElement).closest<HTMLElement>('[data-column][data-start]');
        if (!target || Number(target.dataset.column) !== drag.anchor.column) return;
        const end = Number(target.dataset.start);
        if (end === drag.end) return;
        drag.end = end;
        drag.dragging = true;
        setSelection(undefined);
        setDragRange({ anchor: drag.anchor, end });
      }}>
        <div className="schedule-time-axis" aria-hidden="true">
          {ticks.map(time => <span key={time} className="schedule-time-tick" style={position(time)}>{gridTime(time, boundary)}</span>)}
          {offHours.map(time => <span key={time} className="schedule-time-tick schedule-time-exact" style={position(time)}>
            {gridTime(time, boundary)}
          </span>)}
        </div>
        {columns.map((name, column) => {
          const inherited = column > 0 && !grid.overrides[column];
          const cells = grid.overrides[column] ?? grid.base;
          return <div className="schedule-week-column" role="group" aria-label={columnNames[column]} key={name}>
            {cells.map(cell => {
              const [from, to] = range ? sameColumnOrder(range) : [-1, -1];
              const chosen = range?.anchor.column === column && cell.start >= from && cell.start <= to;
              const target = highlighted?.column === column && highlighted.start === cell.start;
              const tag = cell.activity ? tagById.get(cell.activity.activityTagId) : undefined;
              const style = { ...position(cell.start, cell.end), ...scheduleTagTone(tag) };
              const label = `${columnNames[column]} ${gridTime(cell.start, boundary)} – ${gridTime(cell.end, boundary)} ${tag?.name ?? '未安排'}`;
              if (inherited) return <div key={cell.start} className="schedule-cell" data-inherited
                data-empty={!cell.activity} style={style} aria-hidden="true" />;
              const button = <button key={cell.start} type="button" className="schedule-cell" disabled={disabled}
                data-column={column} data-start={cell.start} data-empty={!cell.activity} data-selected={chosen}
                data-highlighted={target} aria-label={label} title={label}
                aria-expanded={active?.anchor.column === column && active.end === cell.start}
                onPointerDown={event => {
                  if (event.button !== 0 || event.pointerType !== 'mouse' || event.shiftKey) return;
                  pointer.current = { anchor: { column, start: cell.start }, end: cell.start, dragging: false };
                }}
                onClick={event => {
                  if (suppressClick.current) return;
                  const anchor = event.shiftKey && selection?.anchor.column === column
                    ? selection.anchor : { column, start: cell.start };
                  setSelection({ anchor, end: cell.start });
                }} style={style} />;
              return active?.anchor.column === column && active.end === cell.start
                ? <PopoverAnchor asChild key={cell.start}>{button}</PopoverAnchor> : button;
            })}
            {!inherited && blocks(cells).map(block => {
              const activity = block.activity!;
              const tag = tagById.get(activity.activityTagId);
              return <span key={block.start} aria-hidden="true" className="schedule-block-label"
                style={{ ...position(block.start, block.end), ...scheduleTagTone(tag) }}>
                {block.end - block.start >= 20 && <>{tag?.name}
                  {activity.fixedOccupied && <LockKeyhole size={11} />}</>}
              </span>;
            })}
            {!inherited && column === 0 && suggestions.map(suggestion => <button key={suggestion.start} type="button"
              className="schedule-suggestion" style={{ ...position(suggestion.start, suggestion.end), ...scheduleTagTone(suggestion.tag) }}
              aria-label={`采用${suggestion.tag.name}建议 ${gridTime(suggestion.start, boundary)}`}
              onClick={() => onChange(setGridColumn(grid, column, applySuggestions(cells, [suggestion])))} disabled={disabled}>
              {suggestion.tag.name}
            </button>)}
            {inherited && !removedOverrides[column] && <Button variant="outline" size="sm" type="button" className="schedule-make-override"
              aria-label={`${name}单独设置`} disabled={disabled} onClick={() => addOverride(column)}>单独设置</Button>}
          </div>;
        })}
      </div>
    </section>
    {active && activeCells && selected && selected.length > 0 &&
      <PopoverContent side={compactEditor ? 'bottom' : 'right'} sideOffset={12} align="start" collisionPadding={12} aria-label="编辑作息格子"
        className="ui-theme schedule-grid-popover" onCloseAutoFocus={event => event.preventDefault()}
        onInteractOutside={event => {
          if ((event.target as HTMLElement).closest('.schedule-cell')) event.preventDefault();
        }}>
        <ScheduleCellEditor key={`${active.anchor.column}:${active.anchor.start}:${active.end}`} selected={selected} cells={activeCells}
          boundary={boundary} tags={tags} close={() => setSelection(undefined)}
          apply={cells => { onChange(setGridColumn(grid, active.anchor.column, cells)); setSelection(undefined); }} />
      </PopoverContent>}
  </Popover>;
}
