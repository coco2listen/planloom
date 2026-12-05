import { Check, X } from 'lucide-react';
import { Switch } from 'radix-ui';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Button } from '../../../components/ui/button';
import type { ActivityTagVO } from '../types/schedule';
import { cellHasChanges, type CellDraft, type CellValues } from './scheduleCellDraft';
import { scheduleTagTone } from './schedulePresentation';
import { ScheduleTimeInput } from './ScheduleTimeInput';
import { clockTime, day, mergeAdjacentCell, offsetFromBoundary, resizeCell, type GridActivity, type GridCell } from './templateGrid';
import './ScheduleCellEditor.css';

export function ScheduleCellEditor({ selectionLabel, selected, cells, boundary, tags, draft, change, close, apply, narrow }: {
  selectionLabel?: string;
  selected: GridCell[];
  cells: GridCell[];
  boundary: number;
  tags: ActivityTagVO[];
  draft: CellDraft;
  change: (draft: CellDraft) => void;
  close: () => void;
  apply: (cells: GridCell[]) => void;
  narrow?: boolean;
}) {
  const first = selected[0];
  const multiple = selected.length > 1;
  const { tagId, fixed, start: startInput, end: endInput, split: splitTime } = draft.values;
  const update = (values: Partial<CellValues>) => change({ ...draft, validationError: undefined, values: { ...draft.values, ...values } });
  const [overlayContainer, setOverlayContainer] = useState<HTMLDivElement | null>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const chipsRef = useRef<HTMLDivElement>(null);
  const splitButton = useRef<HTMLButtonElement>(null);
  const splitField = useRef<HTMLDivElement>(null);
  const timeLabelId = useId();
  const activityLabelId = useId();
  const heading = multiple ? `已选 ${selected.length} 格` : selectionLabel;
  const activityLabelInHeading = !heading;
  const tag = tags.find(item => item.activityTagId === tagId);
  const selectedStarts = new Set(selected.map(cell => cell.start));

  useLayoutEffect(() => {
    const editor = editorRef.current;
    const chips = chipsRef.current;
    if (!editor || !chips) return;

    const surface = editor.closest<HTMLElement>('.schedule-grid-popover') ?? editor;
    const buttons = Array.from(chips.children);
    if (!buttons.length) return;

    const alignToChips = () => {
      // 先按原始宽度换行，再将面板收紧到最宽的标签行。
      surface.style.removeProperty('--schedule-editor-chip-width');
      const left = chips.getBoundingClientRect().left;
      const right = Math.max(...buttons.map(button => button.getBoundingClientRect().right));
      // 浮层开合时的缩放只影响呈现，按实际布局宽度对齐。
      const scale = Number.parseFloat(getComputedStyle(surface).scale) || 1;
      surface.style.setProperty('--schedule-editor-chip-width', `${Math.ceil((right - left) / scale)}px`);
    };

    alignToChips();
    const observer = new ResizeObserver(alignToChips);
    observer.observe(editor);
    observer.observe(chips);
    for (const button of buttons) observer.observe(button);
    return () => {
      observer.disconnect();
      surface.style.removeProperty('--schedule-editor-chip-width');
    };
  }, [tags, tagId]);


  function toOffset(value: string, end = false) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return NaN;
    const offset = offsetFromBoundary(value, boundary);
    return end && offset === 0 ? day : offset;
  }

  function finish(clear = false) {
    if (!clear && !cellHasChanges(draft)) {
      close();
      return;
    }
    if (multiple) {
      apply(cells.map(cell => {
        if (!selectedStarts.has(cell.start)) return cell;
        if (clear) return { ...cell, activity: null };
        const id = tagId || cell.activity?.activityTagId;
        if (!id) return cell;
        return { ...cell, activity: {
          activityTagId: id,
          fixedOccupied: (!tag || tag.category === 'TASK') && (cell.activity?.fixedOccupied ?? false),
        } };
      }));
      return;
    }
    if (clear) {
      apply(cells.map(cell => cell.start === first.start ? { ...cell, activity: null } : cell));
      return;
    }
    const start = toOffset(startInput);
    const end = toOffset(endInput, true);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end || start >= first.end || end <= first.start) {
      change({ ...draft, validationError: 'time' });
      return;
    }
    const activity: GridActivity | null = tag ? {
      activityTagId: tag.activityTagId, fixedOccupied: tag.category === 'TASK' && fixed,
    } : tagId === first.activity?.activityTagId ? first.activity : null;
    apply(resizeCell(cells, first, start, end, activity));
  }

  function split() {
    const offset = toOffset(splitTime ?? '');
    if (!Number.isFinite(offset) || offset <= first.start || offset >= first.end) {
      change({ ...draft, validationError: 'split' });
      return;
    }
    apply(cells.flatMap(cell => cell.start === first.start
      ? [{ ...cell, end: offset }, { ...cell, start: offset }] : [cell]));
  }

  return <div ref={editorRef} className="schedule-cell-editor" data-narrow={narrow || undefined}>
    <div className="schedule-editor-heading">
      {heading && <h2>{heading}</h2>}
      {activityLabelInHeading && <span id={activityLabelId} className="schedule-editor-field-label">活动标签</span>}
      <Button type="button" variant="ghost" size="icon-sm" className="schedule-editor-close"
        aria-label="关闭格子编辑" data-editor-focus="close" onClick={close}>
        <X aria-hidden="true" />
      </Button>
    </div>
    <div className="schedule-editor-body">
      <fieldset className="schedule-field" aria-labelledby={activityLabelId}>
        {!activityLabelInHeading && <legend id={activityLabelId}>活动标签</legend>}
        <div ref={chipsRef} className="schedule-chips">
          {tags.filter(item => !item.disabledAt || item.activityTagId === tagId).map(item => {
            const chosen = item.activityTagId === tagId;
            return <button type="button" key={item.activityTagId} aria-pressed={chosen}
              disabled={!!item.disabledAt} data-editor-focus={`tag-${item.activityTagId}`} style={scheduleTagTone(item)}
              onClick={() => update({ tagId: item.activityTagId, fixed: item.category === 'TASK' && fixed })}>
              {chosen ? <Check size={12} aria-hidden="true" /> : <span className="schedule-chip-dot" aria-hidden="true" />}{item.name}
            </button>;
          })}
        </div>
      </fieldset>
      {!multiple && <div className="schedule-editor-time-row" role="group" aria-labelledby={timeLabelId}>
        <span id={timeLabelId}>时间</span>
        <div className="schedule-editor-time-inputs">
          <ScheduleTimeInput label="开始时间" focusKey="start" value={startInput} onChange={start => update({ start })} overlayContainer={overlayContainer} />
          <span aria-hidden="true">–</span>
          <ScheduleTimeInput label="结束时间" focusKey="end" value={endInput} onChange={end => update({ end })} overlayContainer={overlayContainer} />
        </div>
      </div>}
      {!multiple && (splitTime === undefined
        ? <div className="schedule-editor-time-actions" role="group" aria-label="时段操作">
          <Button ref={splitButton} type="button" variant="outline" size="sm" data-editor-focus="start-split"
            onClick={() => {
              update({ split: clockTime(Math.floor((first.start + first.end) / 2), boundary) });
              requestAnimationFrame(() => splitField.current?.querySelector('input')?.focus());
            }}>拆分</Button>
          <Button type="button" variant="outline" size="sm" data-editor-focus="merge-up"
            disabled={!first.activity || first.start === 0}
            onClick={() => apply(mergeAdjacentCell(cells, first, 'up'))}>向上合并</Button>
          <Button type="button" variant="outline" size="sm" data-editor-focus="merge-down"
            disabled={!first.activity || first.end === day}
            onClick={() => apply(mergeAdjacentCell(cells, first, 'down'))}>向下合并</Button>
        </div>
        : <div className="schedule-split" ref={splitField}>
          <span>拆分时间</span>
          <ScheduleTimeInput label="拆分时间" focusKey="split" value={splitTime} onChange={split => update({ split })} overlayContainer={overlayContainer} />
        </div>)}
    </div>
    <div className="schedule-editor-footer">
      {draft.validationError && <p className="schedule-error" role="alert">{draft.validationError === 'time'
        ? '请输入业务日内有效的开始和结束时间，且保留当前格子的一部分。'
        : '拆分时间须在当前格子的开始和结束时间之间。'}</p>}
      <div className="schedule-editor-actions">
        {!multiple && tag?.category === 'TASK' && <Switch.Root type="button" aria-label="固定占用" className="schedule-editor-fixed"
          data-editor-focus="fixed" checked={fixed} onCheckedChange={checked => update({ fixed: checked })}>
          <Switch.Thumb className="schedule-editor-fixed-thumb" aria-hidden="true" />
          <span className="schedule-editor-fixed-on" aria-hidden="true">固定占用</span>
          <span className="schedule-editor-fixed-off" aria-hidden="true">未固定占用</span>
        </Switch.Root>}
        {splitTime === undefined ? <>
          <Button type="button" variant="pill-neutral" className="schedule-editor-clear" data-editor-focus="clear"

            onClick={() => finish(true)}>清空未安排</Button>
          <Button type="button" variant="pill-primary" className="schedule-editor-apply" data-editor-focus="apply" onClick={() => finish()}>
            {multiple ? `完成 ${selected.length} 格编辑` : '完成编辑'}
          </Button>
        </> : <>
          <Button type="button" variant="ghost" data-editor-focus="cancel-split" onClick={() => {
            update({ split: undefined });
            requestAnimationFrame(() => splitButton.current?.focus());
          }}>取消</Button>
          <Button type="button" variant="pill-primary" className="schedule-editor-apply" data-editor-focus="confirm-split" onClick={split}>确认拆分</Button>
        </>}
      </div>
    </div>
    {narrow && <div className="schedule-editor-overlays" ref={setOverlayContainer} />}
  </div>;
}
