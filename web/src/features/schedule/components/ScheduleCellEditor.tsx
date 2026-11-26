import { Check, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../../components/ui/button';
import type { ActivityTagVO } from '../types/schedule';
import { type CellDraft, type CellValues } from './scheduleCellDraft';
import { scheduleTagTone } from './schedulePresentation';
import { ScheduleTimeInput } from './ScheduleTimeInput';
import { clockTime, day, gridTime, mergeAdjacentCell, offsetFromBoundary, resizeCell, type GridActivity, type GridCell } from './templateGrid';

export function ScheduleCellEditor({ selected, cells, boundary, tags, draft, change, close, apply }: {
  selected: GridCell[];
  cells: GridCell[];
  boundary: number;
  tags: ActivityTagVO[];
  draft: CellDraft;
  change: (draft: CellDraft) => void;
  close: () => void;
  apply: (cells: GridCell[]) => void;
}) {
  const first = selected[0];
  const last = selected.at(-1)!;
  const multiple = selected.length > 1;
  const { tagId, fixed, start: startInput, end: endInput, split: splitTime } = draft.values;
  const conflicts = draft.conflicts ?? [];
  const unresolved = conflicts.length > 0;
  const update = (values: Partial<CellValues>) => change({ ...draft, values: { ...draft.values, ...values } });
  const [error, setError] = useState('');
  const tag = tags.find(item => item.activityTagId === tagId);
  const selectedStarts = new Set(selected.map(cell => cell.start));

  function fieldValue(field: keyof CellValues, value: string | boolean | undefined) {
    if (field === 'tagId') return value ? tags.find(tag => tag.activityTagId === value)?.name ?? '已停用的活动标签' : '未安排';
    if (field === 'fixed') return value ? '固定占用' : '可分配';
    return value;
  }

  function toOffset(value: string, end = false) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return NaN;
    const offset = offsetFromBoundary(value, boundary);
    return end && offset === 0 ? day : offset;
  }

  function finish(clear = false) {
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
      setError('请输入业务日内有效的开始和结束时间，且保留当前格子的一部分。');
      return;
    }
    const activity: GridActivity | null = tag ? {
      activityTagId: tag.activityTagId, fixedOccupied: tag.category === 'TASK' && fixed,
    } : null;
    apply(resizeCell(cells, first, start, end, activity));
  }

  function split() {
    const offset = toOffset(splitTime ?? '');
    if (!Number.isFinite(offset) || offset <= first.start || offset >= first.end) {
      setError('拆分时间须在当前格子的开始和结束时间之间。');
      return;
    }
    apply(cells.flatMap(cell => cell.start === first.start
      ? [{ ...cell, end: offset }, { ...cell, start: offset }] : [cell]));
  }

  return <div className="schedule-cell-editor">
    <div className="schedule-editor-heading">
      <strong>{multiple ? `已选 ${selected.length} 格` : `${gridTime(first.start, boundary)} – ${gridTime(last.end, boundary)}`}</strong>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="关闭格子编辑" data-editor-focus="close" onClick={close}><X /></Button>
    </div>
    {unresolved && <section className="schedule-cell-conflicts" aria-label="当前格子的改动">
      {conflicts.map(({ field, current }) => {
        const label = { start: '开始时间', end: '结束时间', tagId: '活动标签', fixed: '固定占用', split: '拆分时间' }[field];
        const resolve = (useCurrent: boolean) => change({ ...draft,
          values: useCurrent ? { ...draft.values, [field]: current } : draft.values,
          conflicts: conflicts.filter(item => item.field !== field),
        });
        return <div key={field}>
          <strong>{label}已在其他位置更新</strong>
          <p>我的修改 {fieldValue(field, draft.values[field])}</p>
          <p>当前值 {fieldValue(field, current)}</p>
          <div className="schedule-conflict-actions">
            <Button type="button" variant="outline" size="sm" onClick={() => resolve(true)}>使用当前值</Button>
            <Button type="button" variant="outline" size="sm" onClick={() => resolve(false)}>保留我的修改</Button>
          </div>
        </div>;
      })}
    </section>}
    <fieldset className="schedule-chip-field">
      <legend>活动标签</legend>
      <div className="schedule-chips">
        {tags.filter(item => !item.disabledAt || item.activityTagId === tagId).map(item => (
          <button type="button" key={item.activityTagId} aria-pressed={item.activityTagId === tagId}
            disabled={!!item.disabledAt} data-editor-focus={`tag-${item.activityTagId}`} style={scheduleTagTone(item)}
            onClick={() => update({ tagId: item.activityTagId, fixed: item.category === 'TASK' && fixed })}>
            {item.activityTagId === tagId && <Check size={12} aria-hidden="true" />}{item.name}
          </button>
        ))}
      </div>
    </fieldset>
    {!multiple && <>
      <div className="schedule-field">
        <label className="row"><input type="checkbox" data-editor-focus="fixed" checked={tag?.category === 'TASK' && fixed} disabled={tag?.category !== 'TASK'}
          onChange={event => update({ fixed: event.target.checked })} />固定占用</label>
        {tag?.category !== 'LIFE' && <span className="schedule-muted">该时段有固定安排，不排入任务</span>}
      </div>
      <div className="schedule-field">
        <span>时间</span>
        <div className="schedule-editor-times">
          <div className="schedule-editor-time-inputs">
            <ScheduleTimeInput label="开始时间" focusKey="start" value={startInput} onChange={start => update({ start })} />
            <span aria-hidden="true">–</span>
            <ScheduleTimeInput label="结束时间" focusKey="end" value={endInput} onChange={end => update({ end })} />
          </div>
          {splitTime === undefined && <div className="schedule-editor-time-actions">
            <Button type="button" variant="pill-neutral" onClick={() => {
              setError('');
              update({ split: clockTime(Math.floor((first.start + first.end) / 2), boundary) });
            }}>拆分</Button>
            <Button type="button" variant="pill-neutral" disabled={unresolved || !first.activity || first.start === 0}
              onClick={() => apply(mergeAdjacentCell(cells, first, 'up'))}>向上合并</Button>
            <Button type="button" variant="pill-neutral" disabled={unresolved || !first.activity || first.end === day}
              onClick={() => apply(mergeAdjacentCell(cells, first, 'down'))}>向下合并</Button>
          </div>}
        </div>
        {splitTime !== undefined && <label className="schedule-split">
          在 <ScheduleTimeInput label="拆分时间" focusKey="split" value={splitTime} onChange={split => update({ split })} /> 拆成两格，沿用当前活动
        </label>}
      </div>
    </>}
    {error && <p className="schedule-error" role="alert">{error}</p>}
    <div className="row between">
      {splitTime === undefined ? <>
        <Button type="button" variant="pill-warning" disabled={unresolved} onClick={() => finish(true)}>清空为未安排</Button>
        <Button type="button" variant="pill-primary" disabled={unresolved} onClick={() => finish()}>{multiple ? `应用到 ${selected.length} 格` : '完成'}</Button>
      </> : <>
        <Button type="button" variant="ghost" size="sm" onClick={() => { update({ split: undefined }); setError(''); }}>取消</Button>
        <Button type="button" size="sm" disabled={unresolved} onClick={split}>拆分</Button>
      </>}
    </div>
  </div>;
}
