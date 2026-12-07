import { Check, X } from 'lucide-react';
import { Switch } from 'radix-ui';
import { useId, useRef } from 'react';
import { Button } from '../../../components/ui/button';
import type { ActivityTagVO } from '../types/schedule';
import { cellHasChanges, type CellDraft, type CellValues } from './scheduleCellDraft';
import { scheduleTagTone } from './schedulePresentation';
import { ScheduleTimeInput } from './ScheduleTimeInput';
import { clockTime, day, mergeAdjacentCell, offsetFromBoundary, resizeCell, type GridActivity, type GridCell } from './templateGrid';

export function ScheduleCellEditor({ selected, cells, boundary, tags, draft, change, close, apply, narrow }: {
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
  const splitButton = useRef<HTMLButtonElement>(null);
  const splitField = useRef<HTMLDivElement>(null);
  const timeLabelId = useId();
  const activityLabelId = useId();
  const heading = multiple ? `已选 ${selected.length} 格` : undefined;
  const tag = tags.find(item => item.activityTagId === tagId);
  const selectedStarts = new Set(selected.map(cell => cell.start));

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

  const sectionPad = narrow ? 'px-4 py-3' : '';

  return <div className={`min-w-0 grid grid-rows-[auto_minmax(0,1fr)_auto] max-h-[var(--schedule-editor-max-height,none)] ${narrow ? 'gap-0' : 'gap-3'}`} data-narrow={narrow || undefined}>
    <div className={`flex justify-between items-center gap-2 ${sectionPad} ${narrow && !heading ? 'pb-0' : ''}`}>
      {heading ? <h2 className="font-semibold text-[var(--text-ui-dialog-title)] leading-[var(--leading-ui-dialog-title)]">{heading}</h2>
        : <span id={activityLabelId} className="font-medium">活动标签</span>}
      <Button type="button" variant="ghost" size="icon-sm" className="ml-auto justify-center border-0"
        aria-label="关闭格子编辑" data-editor-focus="close" onClick={close}>
        <X aria-hidden="true" />
      </Button>
    </div>
    <div className={`min-w-0 grid content-start gap-4 overflow-y-auto overscroll-y-contain scroll-py-2 ${sectionPad}`}>
      <fieldset className="min-w-0 grid gap-2" aria-labelledby={activityLabelId}>
        {heading && <legend id={activityLabelId} className="mb-2 font-medium">活动标签</legend>}
        <div className="flex flex-wrap gap-1">
          {tags.filter(item => !item.disabledAt || item.activityTagId === tagId).map(item => {
            const chosen = item.activityTagId === tagId;
            return <button type="button" key={item.activityTagId} aria-pressed={chosen}
              disabled={!!item.disabledAt} data-editor-focus={`tag-${item.activityTagId}`} style={scheduleTagTone(item)}
              className="inline-flex gap-1 items-center min-h-[var(--spacing-ui-control-sm)] max-w-full px-3 border border-[var(--color-ui-subtle)] rounded-full bg-[var(--color-ui-muted)] text-[var(--color-ui-primary)] text-left [overflow-wrap:anywhere] text-[var(--text-ui-label)] aria-[pressed=true]:border-[var(--schedule-tag-700,var(--color-ui-accent-strong))] aria-[pressed=true]:bg-[var(--schedule-tag-100,var(--color-ui-accent-soft))] aria-[pressed=true]:text-[var(--schedule-tag-700,var(--color-ui-accent-strong))] hover:enabled:aria-[pressed=false]:border-[var(--schedule-tag-accent,var(--color-ui-accent-default))]"
              onClick={() => update({ tagId: item.activityTagId, fixed: item.category === 'TASK' && fixed })}>
              {chosen ? <Check size={12} className="flex-none" aria-hidden="true" />
                : <span className="flex-none w-[7px] aspect-square rounded-full bg-[var(--schedule-tag-accent,var(--color-ui-secondary))]" aria-hidden="true" />}
              {item.name}
            </button>;
          })}
        </div>
      </fieldset>
      {!multiple && <div className="grid grid-cols-[auto_minmax(0,244px)] items-center justify-between gap-3 font-medium" role="group" aria-labelledby={timeLabelId}>
        <span id={timeLabelId}>时间</span>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 w-full p-1 border border-[var(--color-ui-border-default)] rounded-[var(--radius-ui-lg)] bg-[var(--color-ui-muted)]">
          <ScheduleTimeInput label="开始时间" focusKey="start" value={startInput} onChange={start => update({ start })} />
          <span className="text-[var(--color-ui-secondary)]" aria-hidden="true">–</span>
          <ScheduleTimeInput label="结束时间" focusKey="end" value={endInput} onChange={end => update({ end })} />
        </div>
      </div>}
      {!multiple && (splitTime === undefined
        ? <div className="grid grid-cols-3 gap-2" role="group" aria-label="时段操作">
          <Button ref={splitButton} type="button" variant="outline" size="sm" className="min-h-[var(--spacing-ui-control)] px-2 whitespace-nowrap" data-editor-focus="start-split"
            onClick={() => {
              update({ split: clockTime(Math.floor((first.start + first.end) / 2), boundary) });
              requestAnimationFrame(() => splitField.current?.querySelector('input')?.focus());
            }}>拆分</Button>
          <Button type="button" variant="outline" size="sm" className="min-h-[var(--spacing-ui-control)] px-2 whitespace-nowrap" data-editor-focus="merge-up"
            disabled={!first.activity || first.start === 0}
            onClick={() => apply(mergeAdjacentCell(cells, first, 'up'))}>向上合并</Button>
          <Button type="button" variant="outline" size="sm" className="min-h-[var(--spacing-ui-control)] px-2 whitespace-nowrap" data-editor-focus="merge-down"
            disabled={!first.activity || first.end === day}
            onClick={() => apply(mergeAdjacentCell(cells, first, 'down'))}>向下合并</Button>
        </div>
        : <div className="flex flex-wrap items-center justify-start gap-3 p-2 bg-[var(--color-ui-muted)] rounded-[var(--radius-ui-sm)]" ref={splitField}>
          <span>拆分时间</span>
          <ScheduleTimeInput label="拆分时间" focusKey="split" value={splitTime} onChange={split => update({ split })} />
        </div>)}
    </div>
    <div className={`grid gap-2 mt-1 ${narrow ? 'px-4 py-3 border-t border-[var(--color-ui-subtle)] pb-[max(12px,env(safe-area-inset-bottom))]' : ''}`}>
      {draft.validationError && <p className="text-[var(--color-ui-danger-strong)]" role="alert">{draft.validationError === 'time'
        ? '请输入业务日内有效的开始和结束时间，且保留当前格子的一部分。'
        : '拆分时间须在当前格子的开始和结束时间之间。'}</p>}
      <div className={`flex items-center justify-end whitespace-nowrap ${narrow ? 'gap-1' : 'gap-2'}`}>
        {!multiple && tag?.category === 'TASK' && <Switch.Root type="button" aria-label="固定占用"
          className="group relative grid grid-cols-2 items-center flex-none mr-auto w-[152px] min-h-[var(--spacing-ui-control)] p-0.5 border border-[var(--color-ui-border-default)] rounded-full bg-[var(--color-ui-muted)] text-[var(--color-ui-secondary)] text-[var(--text-ui-label)] font-medium whitespace-nowrap hover:border-[var(--color-ui-accent-default)]"
          data-editor-focus="fixed" checked={fixed} onCheckedChange={checked => update({ fixed: checked })}>
          <Switch.Thumb className="absolute inset-y-0.5 left-0.5 w-[calc(50%-2px)] rounded-full bg-[var(--color-ui-accent-soft)] shadow-[var(--shadow-ui-hairline)] group-data-[state=unchecked]:left-1/2 group-data-[state=unchecked]:bg-[#E7DEF5] transition-all duration-150" aria-hidden="true" />
          <span className="relative group-data-[state=checked]:text-[var(--color-ui-accent-strong)]" aria-hidden="true">固定占用</span>
          <span className="relative group-data-[state=unchecked]:text-[var(--color-ui-accent-strong)]" aria-hidden="true">未固定占用</span>
        </Switch.Root>}
        {splitTime === undefined ? <>
          <Button type="button" variant="pill-neutral" className="text-[var(--color-ui-danger-strong)] bg-[var(--color-ui-danger-soft)] hover:enabled:brightness-95" data-editor-focus="clear"
            onClick={() => finish(true)}>清空未安排</Button>
          <Button type="button" variant="pill-primary" className="text-[var(--color-ui-accent-strong)] bg-[var(--color-ui-accent-soft)] hover:enabled:brightness-95" data-editor-focus="apply" onClick={() => finish()}>
            {multiple ? `完成 ${selected.length} 格编辑` : '完成编辑'}
          </Button>
        </> : <>
          <Button type="button" variant="ghost" data-editor-focus="cancel-split" onClick={() => {
            update({ split: undefined });
            requestAnimationFrame(() => splitButton.current?.focus());
          }}>取消</Button>
          <Button type="button" variant="pill-primary" className="text-[var(--color-ui-accent-strong)] bg-[var(--color-ui-accent-soft)] hover:enabled:brightness-95" data-editor-focus="confirm-split" onClick={split}>确认拆分</Button>
        </>}
      </div>
    </div>
  </div>;
}
