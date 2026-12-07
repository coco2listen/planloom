import { ArrowDown, LockKeyhole } from 'lucide-react';
import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState, type CSSProperties, type Dispatch, type SetStateAction, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Dialog } from '../../../components/common/Dialog';
import { Button } from '../../../components/ui/button';
import { Popover, PopoverAnchor, PopoverContent } from '../../../components/ui/popover';
import type { ActivityTagVO } from '../types/schedule';
import { readCellValues, selectedCells, type CellDraft, type GridLocation, type GridSelection } from './scheduleCellDraft';
import { ScheduleCellEditor } from './ScheduleCellEditor';
import { scheduleTagTone } from './schedulePresentation';
import { activityEqual, applySuggestions, day, gridBoundaries, gridTime, hour, type GridCell, type GridSuggestion } from './templateGrid';

const ticks = Array.from({ length: 25 }, (_, i) => i * hour);
const singleDayQuery = '(max-width: 640px)';
const position = (start: number, end?: number): CSSProperties => ({ top: `${start / day * 100}%`, height: end === undefined ? undefined : `${(end - start) / day * 100}%` });

function activityBlocks(cells: GridCell[]) {
  const blocks: GridCell[] = [];
  for (const c of cells) {
    const prev = blocks.at(-1);
    if (prev?.end === c.start && activityEqual(prev.activity, c.activity)) prev.end = c.end;
    else blocks.push({ ...c });
  }
  return blocks;
}

export function ScheduleTemplateGrid({ restoreAction, cells, boundary, tags, suggestions, disabled, highlighted,
  cellDraft, cellDirty, editCell, setCell, onChange, applyCell }: {
  cells: GridCell[]; boundary: number; tags: ActivityTagVO[]; suggestions: GridSuggestion[]; disabled: boolean;
  highlighted?: GridLocation; cellDraft?: CellDraft; cellDirty: boolean; editCell: (c: CellDraft | undefined) => void;
  setCell: Dispatch<SetStateAction<CellDraft | undefined>>; onChange: (c: GridCell[]) => void; applyCell: (c: GridCell[]) => void; restoreAction?: ReactNode;
}) {
  const selection = cellDraft?.selection, gridId = useId();
  const [dragRange, setDragRange] = useState<GridSelection>();
  const [narrow, setNarrow] = useState(() => window.matchMedia(singleDayQuery).matches);
  const [showGrid, setShowGrid] = useState(!!selection);
  const [tapRange, setTapRange] = useState<GridLocation | 'start'>();
  const pointer = useRef<(GridSelection & { id: number; dragging: boolean })>(undefined);
  const suppressClick = useRef(false), root = useRef<HTMLElement>(null), body = useRef<HTMLDivElement>(null);
  const keepGridFocus = useRef(false), pendingGridFocus = useRef<GridLocation>(undefined);
  const editor = useRef<HTMLDivElement>(null), exitingPopover = useRef<HTMLDivElement>(null), popoverAnchor = useRef<HTMLButtonElement>(null);
  const previousAnchor = useRef<GridSelection>(undefined), previousForm = useRef<ReactNode>(null);

  const active = disabled ? undefined : selection;
  const range = disabled ? undefined : dragRange ?? active ?? (narrow && tapRange && tapRange !== 'start' ? { anchor: tapRange, end: tapRange.start } : undefined);
  const tagById = new Map(tags.map(t => [t.activityTagId, t]));
  const blocks = activityBlocks(cells), gridVisible = !narrow || showGrid || !!range, offHours = gridBoundaries(cells);
  const selected = active ? selectedCells(cells, active) : undefined;
  const editorOpen = !dragRange && !!selected?.length && (!narrow || !keepGridFocus.current);

  const cellButton = ({ start }: GridLocation) => root.current?.querySelector<HTMLButtonElement>(`[data-start="${start}"]`);
  const hitCell = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-start]');

  function restoreGridFocus(location: GridLocation) {
    requestAnimationFrame(() => {
      if (editor.current?.closest('[data-state="open"]')) return;
      const btn = cellButton(location);
      if (btn?.disabled) pendingGridFocus.current = location; else btn?.focus({ preventScroll: true });
    });
  }

  useEffect(() => {
    const loc = pendingGridFocus.current;
    if (disabled || !loc) return;
    pendingGridFocus.current = undefined;
    if (document.activeElement === document.body) restoreGridFocus(loc);
  }, [disabled]);

  function closeEditor(refocus = true) {
    keepGridFocus.current = false; editCell(undefined);
    if (refocus && active) restoreGridFocus({ start: active.end });
  }

  function rememberFocus(el: HTMLElement) {
    const key = el.closest<HTMLElement>('[data-editor-focus]')?.dataset.editorFocus;
    if (!key || !active) return;
    keepGridFocus.current = false;
    const input = editor.current?.querySelector<HTMLInputElement>(`input[data-editor-focus="${CSS.escape(key)}"]`);
    const focus: CellDraft['focus'] = { key, ...(input?.selectionStart != null && input.selectionEnd != null ? { selection: [input.selectionStart, input.selectionEnd, input.selectionDirection ?? 'none'] } : {}) };
    setCell(prev => {
      if (prev?.selection !== active) return prev;
      const r = prev.focus;
      if (r?.key === focus.key && (r.selection === focus.selection || r.selection?.every((v, i) => v === focus.selection?.[i]))) return prev;
      return { ...prev, focus };
    });
  }

  const rememberSelection = useEffectEvent(() => {
    if (document.activeElement instanceof HTMLInputElement && editor.current?.contains(document.activeElement)) rememberFocus(document.activeElement);
  });
  useEffect(() => { document.addEventListener('selectionchange', rememberSelection); return () => document.removeEventListener('selectionchange', rememberSelection); }, []);

  function editorFocus() {
    const rem = cellDraft?.focus, key = rem?.key === 'grid' ? 'close' : rem?.key;
    const target = key && editor.current?.querySelector<HTMLElement>(`[data-editor-focus="${CSS.escape(key)}"]:not(:disabled)`);
    return {
      target: target || editor.current?.querySelector<HTMLElement>('[data-editor-focus="close"]') || null,
      restoreCaret: () => { if (rem?.selection && target instanceof HTMLInputElement) target.setSelectionRange(...rem.selection); },
    };
  }

  const focusReopenedPopover = useEffectEvent(() => { const { target, restoreCaret } = editorFocus(); target?.focus({ preventScroll: true }); restoreCaret(); });
  useLayoutEffect(() => {
    const node = editor.current;
    if (!narrow && editorOpen && node && node === exitingPopover.current && !keepGridFocus.current && !node.contains(document.activeElement)) focusReopenedPopover();
    exitingPopover.current = !narrow && !editorOpen ? node : null;
  }, [editorOpen, narrow]);

  function restoreFocus(e: Event) {
    if (keepGridFocus.current) { e.preventDefault(); return; }
    if (!active || !cellDraft?.focus) return;
    e.preventDefault();
    const focused = document.activeElement, anchor = cellButton({ start: active.end });
    if (focused && focused !== document.body && focused !== anchor && !editor.current?.contains(focused)) return;
    const { target, restoreCaret } = editorFocus();
    target?.focus({ preventScroll: true }); restoreCaret();
  }

  useEffect(() => {
    const mq = window.matchMedia(singleDayQuery);
    const onChange = () => { rememberSelection(); if (body.current?.contains(document.activeElement)) setShowGrid(true); setNarrow(mq.matches); setTapRange(undefined); };
    mq.addEventListener('change', onChange); return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!highlighted) return;
    setShowGrid(true);
    const frame = requestAnimationFrame(() => { const el = cellButton(highlighted); el?.scrollIntoView({ block: 'center', inline: 'nearest' }); el?.focus({ preventScroll: true }); });
    return () => cancelAnimationFrame(frame);
  }, [highlighted]);

  function editSelection(next: GridSelection, keyboard = false) {
    if (disabled || cellDirty) return;
    const values = readCellValues(selectedCells(cells, next), boundary);
    setShowGrid(true); keepGridFocus.current = keyboard;
    editCell({ selection: next, initial: values, values, focus: keyboard ? { key: 'grid' } : undefined });
    if (keyboard) requestAnimationFrame(() => cellButton({ start: next.end })?.focus());
  }

  function clearPointer() {
    const cur = pointer.current; pointer.current = undefined;
    if (!cur?.dragging) return;
    suppressClick.current = true; setDragRange(undefined);
    if (body.current?.hasPointerCapture(cur.id)) body.current.releasePointerCapture(cur.id);
  }

  function movePointer(e: ReactPointerEvent<HTMLDivElement>) {
    const drag = pointer.current;
    if (!drag || drag.id !== e.pointerId || disabled) return;
    if (e.clientX < 0 || e.clientY < 0 || e.clientX >= window.innerWidth || e.clientY >= window.innerHeight) { clearPointer(); return; }
    const target = hitCell(e.clientX, e.clientY);
    if (!target) return;
    const end = Number(target.dataset.start);
    if (end === drag.end) return;
    if (!drag.dragging) { drag.dragging = true; e.currentTarget.setPointerCapture(e.pointerId); }
    drag.end = end; setDragRange({ anchor: drag.anchor, end });
  }

  const finishPointer = useEffectEvent((e: PointerEvent) => {
    const cur = pointer.current;
    if (!cur || cur.id !== e.pointerId) return;
    clearPointer();
    if (!cur.dragging || e.type !== 'pointerup') return;
    const target = hitCell(e.clientX, e.clientY);
    if (target) editSelection({ anchor: cur.anchor, end: Number(target.dataset.start) });
  });

  useEffect(() => {
    const leave = (e: PointerEvent) => { if (!e.relatedTarget && !pointer.current?.dragging) clearPointer(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && pointer.current) { suppressClick.current = true; e.preventDefault(); e.stopPropagation(); clearPointer(); } };
    window.addEventListener('pointerup', finishPointer); window.addEventListener('pointercancel', finishPointer);
    window.addEventListener('pointerout', leave); window.addEventListener('blur', clearPointer);
    window.addEventListener('resize', clearPointer); window.addEventListener('keydown', esc, true);
    return () => {
      window.removeEventListener('pointerup', finishPointer); window.removeEventListener('pointercancel', finishPointer);
      window.removeEventListener('pointerout', leave); window.removeEventListener('blur', clearPointer);
      window.removeEventListener('resize', clearPointer); window.removeEventListener('keydown', esc, true);
    };
  }, []);

  useEffect(() => { if (disabled) { clearPointer(); setTapRange(undefined); } }, [disabled]);

  function showTime(start: number) {
    const cell = cells.find(i => i.start <= start && start < i.end);
    if (!cell) return;
    setShowGrid(true);
    requestAnimationFrame(() => { const el = cellButton({ start: cell.start }); el?.scrollIntoView({ block: 'center' }); el?.focus({ preventScroll: true }); });
  }

  const form = editorOpen && active && cellDraft && selected && (
    <ScheduleCellEditor key={`${active.anchor.start}:${active.end}`} selected={selected} cells={cells} narrow={narrow} boundary={boundary} tags={tags} draft={cellDraft}
      change={draft => setCell(prev => prev?.selection === active ? { ...draft, focus: prev.focus } : prev)} close={() => closeEditor()}
      apply={next => { applyCell(next); restoreGridFocus({ start: next.find(c => c.start <= active.end && active.end < c.end)?.start ?? active.end }); }} />
  );
  useLayoutEffect(() => { if (form && active) { previousForm.current = form; previousAnchor.current = active; } }, [form, active]);

  const [from, to] = range ? [Math.min(range.anchor.start, range.end), Math.max(range.anchor.start, range.end)] : [-1, -1];
  const anchor = active ?? previousAnchor.current;

  return <Popover open={!narrow && editorOpen} onOpenChange={open => { if (!open) closeEditor(); }}>
    <PopoverAnchor virtualRef={popoverAnchor} />
    <section className="schedule-matrix" aria-label="作息模板" ref={root}>
      <div className="schedule-matrix-header">
        {narrow ? <div className="schedule-day-controls">
          <Button type="button" variant="ghost" size="sm" aria-expanded={gridVisible} aria-controls={gridId} disabled={cellDirty}
            onClick={() => { closeEditor(false); setTapRange(undefined); setShowGrid(!gridVisible); }}>{gridVisible ? '查看概览' : '打开时间网格'}</Button>
          {gridVisible && restoreAction}
          {gridVisible && <Button className="schedule-multiselect" type="button" variant="ghost" size="sm" aria-pressed={!!tapRange} disabled={disabled || cellDirty}
            onClick={() => { closeEditor(false); setTapRange(tapRange ? undefined : 'start'); }}>选择多格</Button>}
          <span className="schedule-range-instruction schedule-muted" role="status">{tapRange === 'start' ? '选择第一格' : tapRange ? '选择范围的最后一格' : ''}</span>
        </div> : <><span aria-hidden="true" /><div className="schedule-template-header"><span className="schedule-base-pill">基础模板</span></div></>}
      </div>
      {narrow && !gridVisible && <div className="schedule-overview"><section aria-label="全天概览"><h2>全天概览</h2><ul>
        {blocks.map(cell => {
          const time = `${gridTime(cell.start, boundary)}–${gridTime(cell.end, boundary)}`;
          const activity = cell.activity ? tagById.get(cell.activity.activityTagId)?.name ?? '活动' : '未安排';
          return <li key={cell.start}><button type="button" className="schedule-overview-row" disabled={disabled}
            aria-label={`定位 ${time} ${activity}`} aria-description={cell.activity?.fixedOccupied ? '固定占用' : undefined} onClick={() => showTime(cell.start)}>
            <span className="schedule-overview-time">{time}</span>
            <span><span className="schedule-overview-activity">{activity}{cell.activity?.fixedOccupied && <LockKeyhole size={12} aria-hidden="true" />}</span></span>
            <ArrowDown size={14} aria-hidden="true" />
          </button></li>;
        })}
      </ul></section></div>}
      <div id={gridId} className="schedule-matrix-body" ref={body} hidden={!gridVisible} onPointerMove={movePointer}
        onLostPointerCapture={e => { if (e.target === body.current && e.pointerId === pointer.current?.id) clearPointer(); }}>
        <div className="schedule-time-axis" aria-hidden="true">
          {ticks.map(t => <span key={t} className="schedule-time-tick" style={position(t)}>{gridTime(t, boundary)}</span>)}
          {offHours.map(t => <span key={t} className="schedule-time-tick schedule-time-exact" style={position(t)}>{gridTime(t, boundary)}</span>)}
        </div>
        <div className="schedule-template-column" role="group" aria-label="基础模板">
          {cells.map((cell, idx) => {
            const tag = cell.activity ? tagById.get(cell.activity.activityTagId) : undefined;
            const label = `基础模板 ${gridTime(cell.start, boundary)} – ${gridTime(cell.end, boundary)} ${tag?.name ?? '未安排'}`;
            return <button key={cell.start} type="button" className="schedule-cell" disabled={disabled}
              ref={anchor?.end === cell.start ? popoverAnchor : undefined}
              data-joined-above={!!cell.activity && activityEqual(cells[idx - 1]?.activity ?? null, cell.activity)}
              data-joined-below={!!cell.activity && activityEqual(cells[idx + 1]?.activity ?? null, cell.activity)}
              data-start={cell.start} data-empty={!cell.activity} data-selected={cell.start >= from && cell.start <= to}
              data-highlighted={highlighted?.start === cell.start} aria-label={label} title={label}
              aria-keyshortcuts="Shift+ArrowUp Shift+ArrowDown" aria-expanded={active?.end === cell.start && editorOpen}
              style={{ ...position(cell.start, cell.end), ...scheduleTagTone(tag) }}
              onPointerDown={e => {
                if (e.button !== 0 || !e.isPrimary) return;
                clearPointer(); suppressClick.current = false;
                if (!e.shiftKey && !cellDirty && !(narrow && e.pointerType === 'touch')) pointer.current = { id: e.pointerId, anchor: { start: cell.start }, end: cell.start, dragging: false };
              }}
              onKeyDown={e => {
                if (narrow && e.key === 'Escape' && (keepGridFocus.current || tapRange)) { e.preventDefault(); setTapRange(undefined); closeEditor(); return; }
                if (!e.shiftKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
                e.preventDefault(); clearPointer();
                const cursor = keepGridFocus.current && selection ? selection.end : cell.start;
                const next = cells[cells.findIndex(i => i.start === cursor) + (e.key === 'ArrowDown' ? 1 : -1)];
                if (next) editSelection({ anchor: selection ? selection.anchor : { start: cell.start }, end: next.start }, true);
              }}
              onClick={e => {
                if (e.detail && suppressClick.current) return;
                const loc = { start: cell.start };
                if (narrow && tapRange === 'start') { setTapRange(loc); return; }
                const anc = narrow && tapRange && tapRange !== 'start' ? tapRange : (e.shiftKey || (narrow && keepGridFocus.current)) && selection ? selection.anchor : loc;
                setTapRange(undefined); editSelection({ anchor: anc, end: loc.start });
              }} />;
          })}
          {blocks.filter(b => b.activity).map(b => {
            const tag = tagById.get(b.activity!.activityTagId);
            return <span key={b.start} aria-hidden="true" className="schedule-block-label" style={{ ...position(b.start, b.end), ...scheduleTagTone(tag) }}>
              {b.end - b.start >= 20 && <>{tag?.name}{b.activity!.fixedOccupied && <LockKeyhole size={11} />}</>}
            </span>;
          })}
          {suggestions.map(s => <button key={s.start} type="button" className="schedule-suggestion" style={{ ...position(s.start, s.end), ...scheduleTagTone(s.tag) }}
            aria-label={`采用${s.tag.name}建议 ${gridTime(s.start, boundary)}`} onClick={() => onChange(applySuggestions(cells, [s]))} disabled={disabled}>{s.tag.name}</button>)}
        </div>
      </div>
    </section>
    {narrow ? (
      <Dialog title="编辑作息格子" className="schedule-grid-sheet" design showDesignClose={false} open={editorOpen} overlayClassName="schedule-grid-sheet-scrim"
        close={() => closeEditor()} restoreFocus={() => false} initialFocus={() => { const { target, restoreCaret } = editorFocus(); queueMicrotask(restoreCaret); return target; }}>
        <div className="schedule-sheet-content" ref={editor} onFocusCapture={e => rememberFocus(e.target as HTMLElement)}>{form || previousForm.current}</div>
      </Dialog>
    ) : (
      <PopoverContent side="bottom" sideOffset={12} align="start" collisionPadding={12} aria-label="编辑作息格子" ref={editor}
        className="ui-theme schedule-grid-popover" onOpenAutoFocus={restoreFocus} onFocusCapture={e => rememberFocus(e.target as HTMLElement)}
        onCloseAutoFocus={e => e.preventDefault()} onInteractOutside={e => { if (cellDirty || (e.target as HTMLElement).closest('.schedule-cell')) e.preventDefault(); }}>
        {form || previousForm.current}
      </PopoverContent>
    )}
  </Popover>;
}
