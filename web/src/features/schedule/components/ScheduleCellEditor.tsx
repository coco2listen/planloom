import { Check, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import type { ActivityTagVO } from '../types/schedule';
import { scheduleTagTone } from './schedulePresentation';
import { clockTime, day, gridTime, offsetFromBoundary, resizeCell, type GridActivity, type GridCell } from './templateGrid';

export function ScheduleCellEditor({ selected, cells, columnName, boundary, tags, close, apply }: {
  selected: GridCell[];
  cells: GridCell[];
  columnName: string;
  boundary: number;
  tags: ActivityTagVO[];
  close: () => void;
  apply: (cells: GridCell[]) => void;
}) {
  const first = selected[0];
  const last = selected.at(-1)!;
  const multiple = selected.length > 1;
  const sameTag = selected.every(cell => cell.activity?.activityTagId === first.activity?.activityTagId);
  const sameName = selected.every(cell => cell.activity?.activityName === first.activity?.activityName);
  const [tagId, setTagId] = useState(sameTag ? first.activity?.activityTagId ?? '' : '');
  const [name, setName] = useState(sameName ? first.activity?.activityName ?? '' : '');
  const [nameChanged, setNameChanged] = useState(false);
  const [fixed, setFixed] = useState(first.activity?.fixedOccupied ?? false);
  const [startInput, setStart] = useState(clockTime(first.start, boundary));
  const [endInput, setEnd] = useState(clockTime(last.end, boundary));
  const [splitTime, setSplitTime] = useState<string>();
  const [error, setError] = useState('');
  const tag = tags.find(item => item.activityTagId === tagId);
  const selectedStarts = new Set(selected.map(cell => cell.start));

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
          activityName: nameChanged ? name.trim() || null : cell.activity?.activityName ?? null,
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
      activityTagId: tag.activityTagId, activityName: name.trim() || null, fixedOccupied: tag.category === 'TASK' && fixed,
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
      <div><strong>{multiple ? `已选 ${selected.length} 格` : `${gridTime(first.start, boundary)} – ${gridTime(last.end, boundary)}`}</strong>
        <div className="schedule-muted">{multiple ? `${gridTime(first.start, boundary)} – ${gridTime(last.end, boundary)}` : columnName}</div>
      </div>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="关闭格子编辑" onClick={close}><X /></Button>
    </div>
    <fieldset className="schedule-chip-field">
      <legend>活动标签</legend>
      <div className="schedule-chips">
        {tags.filter(item => !item.disabledAt || item.activityTagId === tagId).map(item => (
          <button type="button" key={item.activityTagId} aria-pressed={item.activityTagId === tagId}
            disabled={!!item.disabledAt} style={scheduleTagTone(item)}
            onClick={() => { setTagId(item.activityTagId); if (item.category === 'LIFE') setFixed(false); }}>
            {item.activityTagId === tagId && <Check size={12} aria-hidden="true" />}{item.name}
          </button>
        ))}
      </div>
    </fieldset>
    <label className="schedule-field">名称
      <Input value={name} maxLength={200} placeholder={sameName ? '填写具体名称' : '各格名称不同，留空则保留'}
        onChange={event => { setName(event.target.value); setNameChanged(true); }} />
    </label>
    {!multiple && <>
      <div className="schedule-field">
        <label className="row"><input type="checkbox" checked={tag?.category === 'TASK' && fixed} disabled={tag?.category !== 'TASK'}
          onChange={event => setFixed(event.target.checked)} />固定占用</label>
        <span className="schedule-muted">{tag?.category === 'LIFE' ? '生活类时段始终不可分配，不排入任务' : '该时段有固定安排，不排入任务'}</span>
      </div>
      <div className="schedule-field">
        <span>时间</span>
        <div className="schedule-editor-times">
          <Input aria-label="开始时间" type="time" value={startInput} onChange={event => setStart(event.target.value)} />
          <span aria-hidden="true">–</span>
          <Input aria-label="结束时间" type="time" value={endInput} onChange={event => setEnd(event.target.value)} />
          {splitTime === undefined && <Button type="button" variant="outline" size="sm" onClick={() => {
            setError('');
            setSplitTime(clockTime(Math.floor((first.start + first.end) / 2), boundary));
          }}>拆分</Button>}
        </div>
        {splitTime !== undefined && <label className="schedule-split">
          在 <Input aria-label="拆分时间" type="time" value={splitTime} onChange={event => setSplitTime(event.target.value)} /> 拆成两格，沿用当前活动
        </label>}
        <span className="schedule-muted">改动时间只移动与相邻格的分界</span>
      </div>
    </>}
    {error && <p className="schedule-error" role="alert">{error}</p>}
    <div className="row between">
      {splitTime === undefined ? <>
        <Button type="button" variant="ghost" size="sm" onClick={() => finish(true)}>清空为未安排</Button>
        <Button type="button" size="sm" onClick={() => finish()}>{multiple ? `应用到 ${selected.length} 格` : '完成'}</Button>
      </> : <>
        <Button type="button" variant="ghost" size="sm" onClick={() => { setSplitTime(undefined); setError(''); }}>取消</Button>
        <Button type="button" size="sm" onClick={split}>拆分</Button>
      </>}
    </div>
  </div>;
}
