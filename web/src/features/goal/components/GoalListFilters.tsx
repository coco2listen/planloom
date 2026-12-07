import { ArrowDown, ArrowUp, Check, ChevronDown, Search, SlidersHorizontal, X } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useRef, useState } from 'react';
import { ignoreTriggerPointerOutside } from '../../../components/common/keep-trigger-pointer';
import { DateField, calendarDate } from '../../../components/common/DateField';
import { Input } from '../../../components/ui/input';
import { Dialog } from '../../../components/common/Dialog';
import { deadlines, defaultGoalSort, goalSortDirections, goalStatuses, priorities, sorts, type Deadline, type GoalSearch, type GoalSort } from '../types/goal';

const defaultStatuses = ['active', 'paused'];
const statusOptions = Object.entries(goalStatuses).map(([value, label]) => ({ value: value.toLowerCase(), label }));
const priorityOptions = Object.entries(priorities).map(([value, label]) => ({ value: value.toLowerCase(), label }));
const deadlineOptions = { '': '不限', ...deadlines };
const isDefaultStatuses = (sel: string[]) => sel.length === defaultStatuses.length && defaultStatuses.every(s => sel.includes(s));
const goalStatusesIn = (s?: string) => s === 'all' ? statusOptions.map(o => o.value) : s === undefined ? defaultStatuses : s.split(',').filter(Boolean);
const toggleOpt = (opts: { value: string }[], sel: string[], val: string) =>
  opts.map(o => o.value).filter(o => (o === val ? !sel.includes(o) : sel.includes(o))).join(',');

export const clearGoalFilters = (search: GoalSearch): GoalSearch => ({ sort: search.sort, direction: search.direction });

const ctrlBtn = 'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[10px] border border-[#dce2df] bg-[#f8f7f4] px-3 text-[13px] font-medium whitespace-nowrap text-[#1f2124] transition-colors hover:border-[#d8cbec] hover:bg-[#ece5fa] hover:text-[#4e3b65] disabled:opacity-50';
const pillCls = (on: boolean) => `inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-[10px] border px-3 text-[13px] font-medium transition-colors ${on ? 'border-[#6f5a8c] bg-[#ece5fa] text-[#4e3b65]' : 'border-[#dce2df] bg-white text-[#3d4046] hover:border-[#d8cbec] hover:bg-[#f8f5fc]'}`;
const boxCls = (on: boolean) => `inline-flex size-4 flex-none items-center justify-center rounded-[4px] border ${on ? 'border-[#6f5a8c] bg-[#6f5a8c] text-white' : 'border-[#c5ccc9] bg-white text-transparent'}`;

export function GoalListFilters({ search, disabled, total, change }: { search: GoalSearch; disabled: boolean; total?: number; change: (next: GoalSearch, replace?: boolean) => void }) {
  const [draft, setDraft] = useState<GoalSearch>(search);
  const [filterOpen, setFilterOpen] = useState(false), [sortOpen, setSortOpen] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null), filterTrigger = useRef<HTMLButtonElement>(null), firstPriorityBtn = useRef<HTMLButtonElement>(null);
  const sortTrigger = useRef<HTMLButtonElement>(null), directionBtn = useRef<HTMLButtonElement>(null), nextSortFocus = useRef<HTMLButtonElement | null>(null);

  const appliedStatuses = goalStatusesIn(search.status), order = search.sort ?? defaultGoalSort;
  const direction = search.direction ?? goalSortDirections[order].default, DirectionIcon = direction === 'asc' ? ArrowUp : ArrowDown;
  const update = (fields: Partial<GoalSearch>) => setDraft(p => ({ ...p, ...fields }));

  const chips: { label: string; name: string; remove: Partial<GoalSearch> }[] = [];
  if (search.status && !isDefaultStatuses(appliedStatuses)) {
    chips.push({ label: search.status === 'all' ? '全部状态' : statusOptions.filter(o => appliedStatuses.includes(o.value)).map(o => o.label).join('、'), name: '状态', remove: { status: undefined } });
  }
  if (search.includeArchived) chips.push({ label: '含已归档', name: '归档', remove: { includeArchived: undefined } });
  if (search.priority) chips.push({ label: `优先级 ${priorityOptions.filter(o => search.priority?.split(',').includes(o.value)).map(o => o.label).join('、')}`, name: '优先级', remove: { priority: undefined } });
  if (search.deadline) chips.push({ label: `截止 ${deadlines[search.deadline]}`, name: '截止', remove: { deadline: undefined, deadlineFrom: undefined, deadlineTo: undefined } });

  const scopeSummary = total !== undefined ? `${chips.length === 0 && !search.q ? '进行中与暂停' : '当前结果'} · ${total}` : '';
  const statuses = goalStatusesIn(draft.status), selectedPriorities = draft.priority?.split(',').filter(Boolean) ?? [];
  const range = draft.deadline === 'RANGE', from = draft.deadlineFrom ?? '', to = draft.deadlineTo ?? '';
  const fromDate = calendarDate(from), toDate = calendarDate(to);
  const invalidFrom = range && Boolean(from) && !fromDate, invalidTo = range && Boolean(to) && !toDate;
  const reversedRange = range && Boolean(fromDate && toDate && from > to), rangeMissing = range && (!from || !to);
  const rangeError = invalidFrom || invalidTo ? '请输入有效的日期（YYYY-MM-DD）' : reversedRange ? '结束日期不能早于开始日期' : '';
  const canApply = statuses.length > 0 && !rangeMissing && !rangeError;
  const disabledReason = statuses.length === 0 ? '请至少选择一个状态' : rangeMissing ? '请填写完整的起止日期' : '';

  return <>
    <div className="flex flex-wrap items-center justify-between gap-3" role="group" aria-label="目标列表工具栏">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
        <div className="flex h-9 w-[min(280px,100%)] items-center gap-2 rounded-[10px] border border-[#dce2df] bg-white px-2.5 text-[#5e6e6a] focus-within:border-[#6f5a8c] focus-within:ring-2 focus-within:ring-[#6f5a8c]/15">
          <Search size={15} className="shrink-0" aria-hidden="true" />
          <Input ref={searchInput} id="goal-search" type="search" aria-label="搜索目标名称" placeholder="搜索目标名称" maxLength={200}
            className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-[13.5px] text-[#1f2124] shadow-none outline-none focus-visible:ring-0"
            value={search.q ?? ''} disabled={disabled} onChange={e => change({ ...search, q: e.target.value || undefined }, true)} />
          {search.q && <button type="button" className="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[#5e6e6a] hover:bg-[#efede8] hover:text-[#1f2124]"
            aria-label="清除搜索" disabled={disabled} onClick={() => { searchInput.current?.focus({ preventScroll: true }); change({ ...search, q: undefined }, true); }}><X size={14} aria-hidden="true" /></button>}
        </div>
        {scopeSummary && <span className="text-[12.5px] font-medium tabular-nums text-[#5e6e6a]" aria-live="polite">{scopeSummary}</span>}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button ref={filterTrigger} type="button" className={`${ctrlBtn} ${chips.length > 0 ? 'border-[#6f5a8c] bg-[#ece5fa] text-[#4e3b65]' : ''}`}
          disabled={disabled} aria-haspopup="dialog" aria-expanded={filterOpen} aria-label={chips.length > 0 ? `筛选目标，已启用 ${chips.length} 项` : '筛选目标'}
          onClick={() => { setDraft({ ...search }); setFilterOpen(true); }}>
          <SlidersHorizontal size={15} aria-hidden="true" /><span>筛选</span>
          {chips.length > 0 && <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#6f5a8c] px-1 text-[11px] font-semibold text-white">{chips.length}</span>}
        </button>

        <Dialog open={filterOpen} title="筛选目标" design className="max-w-[520px]" close={() => setFilterOpen(false)} dismissOutside
          initialFocus={() => firstPriorityBtn.current} restoreFocus={() => { filterTrigger.current?.focus({ preventScroll: true }); return false; }}>
          <form className="grid gap-5" onSubmit={e => {
            e.preventDefault();
            if (!canApply) return;
            change({
              ...draft, q: search.q,
              status: statuses.length === statusOptions.length ? 'all' : isDefaultStatuses(statuses) ? undefined : statuses.join(','),
              deadlineFrom: range ? from : undefined, deadlineTo: range ? to : undefined,
            });
            setFilterOpen(false);
          }}>
            <fieldset className="m-0 grid gap-2.5 border-0 p-0">
              <legend className="mb-1.5 text-[13px] font-semibold text-[#1f2124]">优先级</legend>
              <div className="grid grid-cols-4 max-sm:grid-cols-2 gap-2">
                <button ref={firstPriorityBtn} type="button" className={pillCls(selectedPriorities.length === 0)} aria-pressed={selectedPriorities.length === 0} onClick={() => update({ priority: undefined })}>
                  <span className={boxCls(selectedPriorities.length === 0)} aria-hidden="true"><Check size={11} strokeWidth={2.5} /></span><span>不限</span>
                </button>
                {priorityOptions.map(({ value, label }) => {
                  const on = selectedPriorities.includes(value);
                  return <button key={value} type="button" className={pillCls(on)} aria-pressed={on}
                    onClick={() => update({ priority: toggleOpt(priorityOptions, selectedPriorities, value) || undefined })}>
                    <span className={boxCls(on)} aria-hidden="true"><Check size={11} strokeWidth={2.5} /></span><span>{label}</span>
                  </button>;
                })}
              </div>
            </fieldset>

            <fieldset className="m-0 grid gap-2.5 border-0 p-0">
              <legend className="mb-1.5 text-[13px] font-semibold text-[#1f2124]">截止日期</legend>
              <div className="flex flex-wrap gap-1.5 rounded-[10px] bg-[#f1efea] p-1" role="radiogroup" aria-label="截止日期">
                {Object.entries(deadlineOptions).map(([value, label]) => {
                  const on = (draft.deadline ?? '') === value;
                  return <label key={value || 'any'} className={`relative flex-1 cursor-pointer rounded-[8px] px-2.5 py-1.5 text-center text-[12.5px] whitespace-nowrap transition-colors ${on ? 'bg-white font-semibold text-[#4e3b65] shadow-xs' : 'font-medium text-[#5e6e6a] hover:text-[#1f2124]'}`}>
                    <input type="radio" className="sr-only" name="goal-filter-deadline" checked={on} onChange={() => update({ deadline: (value || undefined) as Deadline | undefined })} />
                    <span>{label}</span>
                  </label>;
                })}
              </div>
              {range && <div className="grid grid-cols-2 max-sm:grid-cols-1 gap-3 pt-1">
                <label className="grid gap-1 text-[12.5px] font-medium text-[#3d4046]"><span>开始日期</span>
                  <DateField inline required ariaLabel="开始日期" value={from} max={to || undefined} invalid={invalidFrom} describedBy={invalidFrom ? 'goal-filter-date-error' : undefined} onChange={v => update({ deadlineFrom: v })} /></label>
                <label className="grid gap-1 text-[12.5px] font-medium text-[#3d4046]"><span>结束日期</span>
                  <DateField inline required ariaLabel="结束日期" value={to} min={from || undefined} invalid={invalidTo || reversedRange} describedBy={invalidTo || reversedRange ? 'goal-filter-date-error' : undefined} onChange={v => update({ deadlineTo: v })} /></label>
                {rangeError && <p id="goal-filter-date-error" className="col-span-full text-xs text-[#b42318]" role="alert">{rangeError}</p>}
              </div>}
            </fieldset>

            <fieldset className="m-0 grid gap-2.5 border-0 p-0">
              <legend className="mb-1.5 text-[13px] font-semibold text-[#1f2124]">状态与归档</legend>
              <div className="grid grid-cols-3 max-sm:grid-cols-2 gap-2">
                {statusOptions.map(({ value, label }) => {
                  const on = statuses.includes(value);
                  return <label className={pillCls(on)} key={value}>
                    <input type="checkbox" className="sr-only" checked={on} onChange={() => update({ status: toggleOpt(statusOptions, statuses, value) })} />
                    <span className={boxCls(on)} aria-hidden="true"><Check size={11} strokeWidth={2.5} /></span><span>{label}</span>
                  </label>;
                })}
                <label className={pillCls(Boolean(draft.includeArchived))}>
                  <input type="checkbox" className="sr-only" checked={Boolean(draft.includeArchived)} onChange={e => update({ includeArchived: e.target.checked || undefined })} />
                  <span className={boxCls(Boolean(draft.includeArchived))} aria-hidden="true"><Check size={11} strokeWidth={2.5} /></span><span>包含已归档</span>
                </label>
              </div>
            </fieldset>

            {disabledReason && <p className="text-xs text-[#b42318]" role="alert">{disabledReason}</p>}
            <div className="flex items-center justify-end gap-2 border-t border-[#e5e8e7] pt-3">
              <button type="button" className={`${ctrlBtn} me-auto`} onClick={() => setDraft(clearGoalFilters(search))}>恢复默认</button>
              <button type="button" className={ctrlBtn} onClick={() => setFilterOpen(false)}>取消</button>
              <button type="submit" className={`${ctrlBtn} border-[#6f5a8c] bg-[#6f5a8c] text-white hover:bg-[#5b4875] hover:text-white`} aria-label="应用筛选" disabled={!canApply || disabled}>应用</button>
            </div>
          </form>
        </Dialog>

        <DropdownMenu.Root modal={false} open={sortOpen} onOpenChange={setSortOpen}>
          <DropdownMenu.Trigger ref={sortTrigger} type="button" className={ctrlBtn} disabled={disabled} aria-label={`排序方式：${sorts[order]}`}>
            <span>{sorts[order]}</span><ChevronDown size={14} aria-hidden="true" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content className="ui-theme z-50 min-w-[160px] rounded-[12px] border border-[#e5e8e7] bg-white p-1.5 shadow-[0_10px_28px_rgba(31,33,36,0.12)]"
              sideOffset={6} align="end" collisionPadding={8} onPointerDownOutside={ignoreTriggerPointerOutside(sortTrigger)}
              onKeyDown={e => { if (e.key === 'Tab') { e.preventDefault(); nextSortFocus.current = e.shiftKey ? filterTrigger.current : directionBtn.current; setSortOpen(false); } }}
              onCloseAutoFocus={e => { if (nextSortFocus.current) { e.preventDefault(); nextSortFocus.current.focus({ preventScroll: true }); nextSortFocus.current = null; } }}>
              <DropdownMenu.RadioGroup value={order} onValueChange={v => { if (v !== order) change({ ...search, sort: v as GoalSort, direction: undefined }); }}>
                {Object.entries(sorts).map(([value, label]) => (
                  <DropdownMenu.RadioItem key={value} value={value} className="flex cursor-pointer items-center justify-between gap-2 rounded-[8px] px-2.5 py-1.5 text-[13px] text-[#1f2124] outline-none data-[highlighted]:bg-[#ece5fa] data-[highlighted]:text-[#4e3b65]">
                    <span>{label}</span><DropdownMenu.ItemIndicator><Check size={14} aria-hidden="true" /></DropdownMenu.ItemIndicator>
                  </DropdownMenu.RadioItem>
                ))}
              </DropdownMenu.RadioGroup>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>

        <button ref={directionBtn} type="button" className={ctrlBtn} disabled={disabled}
          aria-label={`排序方向：${goalSortDirections[order][direction]}，点击切换`}
          onClick={() => change({ ...search, direction: direction === 'asc' ? 'desc' : 'asc' })}>
          <DirectionIcon size={15} aria-hidden="true" /><span>{goalSortDirections[order][direction]}</span>
        </button>
      </div>
    </div>

    {chips.length > 0 && (
      <div className="flex flex-wrap items-center gap-2" aria-label="已应用筛选" role="group">
        {chips.map(chip => (
          <button key={chip.name} type="button" disabled={disabled}
            className="inline-flex h-7 items-center gap-1 rounded-full border border-[#d8cbec] bg-[#ece5fa] px-2.5 text-xs font-medium text-[#4e3b65] hover:bg-[#e1d5f6]"
            aria-label={`移除${chip.name}筛选：${chip.label}`}
            onClick={() => { filterTrigger.current?.focus({ preventScroll: true }); change({ ...search, ...chip.remove }); }}>
            <span>{chip.label}</span><X size={13} aria-hidden="true" />
          </button>
        ))}
        <button type="button" disabled={disabled} className="text-xs font-medium text-[#5e6e6a] hover:text-[#4e3b65]"
          onClick={() => { filterTrigger.current?.focus({ preventScroll: true }); change(clearGoalFilters(search)); }}>重置筛选</button>
      </div>
    )}
  </>;
}
