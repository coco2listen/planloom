import { ArrowDown, ArrowUp, Check, ChevronDown, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useRef, useState } from 'react';
import { ignoreTriggerPointerOutside } from '../../../components/common/keep-trigger-pointer';
import { Input } from '../../../components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { deadlines, defaultGoalSort, goalSortDirections, goalStatuses, priorities, sorts, type Deadline, type GoalSearch, type GoalSort } from '../types/goal';
import './goal-list-controls.css';

const defaultStatuses = ['active', 'paused'];
const statusOptions = Object.entries(goalStatuses).map(([value, label]) => ({ value: value.toLowerCase(), label }));
const priorityOptions = Object.entries(priorities).map(([value, label]) => ({ value: value.toLowerCase(), label }));
const deadlineOptions = { '': '不限', ...deadlines };

const equivalentDefaultStatuses = (selected: string[]) => selected.length === defaultStatuses.length
  && defaultStatuses.every(status => selected.includes(status));
const goalStatusesIn = (status?: string) => status === 'all' ? statusOptions.map(option => option.value)
  : status === undefined ? defaultStatuses : status.split(',').filter(Boolean);

function toggleOption(options: { value: string }[], selected: string[], value: string) {
  return options.map(option => option.value).filter(option =>
    option === value ? !selected.includes(option) : selected.includes(option)).join(',');
}

export function clearGoalFilters(search: GoalSearch): GoalSearch {
  return { status: 'all', sort: search.sort, direction: search.direction };
}

type FilterChip = { label: string; name: string; remove: Partial<GoalSearch> };

export function GoalListFilters({ search, disabled, change }: {
  search: GoalSearch;
  disabled: boolean;
  change: (next: GoalSearch, replace?: boolean) => void;
}) {
  const [draft, setDraft] = useState<GoalSearch>(search);
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const filterTrigger = useRef<HTMLButtonElement>(null);
  const sortTrigger = useRef<HTMLButtonElement>(null);
  const directionButton = useRef<HTMLButtonElement>(null);
  const nextSortFocus = useRef<HTMLButtonElement | null>(null);
  const appliedStatuses = goalStatusesIn(search.status);
  const order = search.sort ?? defaultGoalSort;
  const direction = search.direction ?? goalSortDirections[order].default;
  const DirectionIcon = direction === 'asc' ? ArrowUp : ArrowDown;

  function update(fields: Partial<GoalSearch>) {
    setDraft(previous => ({ ...previous, ...fields }));
  }

  const chips: FilterChip[] = [];
  if (search.status && search.status !== 'all' && !equivalentDefaultStatuses(appliedStatuses)) {
    chips.push({
      label: statusOptions.filter(option => appliedStatuses.includes(option.value)).map(option => option.label).join('、'),
      name: '状态', remove: { status: 'all' },
    });
  }
  if (search.includeArchived) chips.push({ label: '包含已归档', name: '归档', remove: { includeArchived: undefined } });
  if (search.priority) {
    chips.push({
      label: '优先级 ' + priorityOptions.filter(option => search.priority?.split(',').includes(option.value))
        .map(option => option.label).join('、'),
      name: '优先级', remove: { priority: undefined },
    });
  }
  if (search.deadline) {
    chips.push({
      label: '截止 ' + deadlines[search.deadline], name: '截止',
      remove: { deadline: undefined, deadlineFrom: undefined, deadlineTo: undefined },
    });
  }

  const statuses = goalStatusesIn(draft.status);
  const selectedPriorities = draft.priority?.split(',') ?? [];
  const range = draft.deadline === 'RANGE';
  const from = draft.deadlineFrom ?? '';
  const to = draft.deadlineTo ?? '';
  const rangeError = range && from && to && from > to ? '结束日期不能早于开始日期' : '';
  const canApply = statuses.length > 0 && (!range || (from && to && !rangeError));

  return <>
    <div className="goal-list-toolbar" role="group" aria-label="目标列表工具栏">
      <div className="goal-list-search">
        <Search size={16} aria-hidden="true" />
        <Input ref={searchInput} id="goal-search" type="search" aria-label="搜索名称" placeholder="搜索名称" maxLength={200}
          value={search.q ?? ''} disabled={disabled}
          onChange={event => change({ ...search, q: event.target.value || undefined }, true)} />
        {search.q && <button type="button" aria-label="清除搜索" disabled={disabled} onClick={() => {
          searchInput.current?.focus({ preventScroll: true });
          change({ ...search, q: undefined }, true);
        }}><X size={16} aria-hidden="true" /></button>}
      </div>

      <div className="goal-list-controls">
        <Popover modal open={filterOpen} onOpenChange={open => {
          if (open) setDraft({ ...search });
          setFilterOpen(open);
        }}>
          <PopoverTrigger ref={filterTrigger} type="button" className="goal-list-control goal-filter-trigger" disabled={disabled}
            data-active={chips.length > 0 || undefined} aria-label="筛选目标">
            <SlidersHorizontal size={17} aria-hidden="true" />筛选
          </PopoverTrigger>
          <PopoverContent className="ui-theme goal-filter-popover" align="start" sideOffset={6} collisionPadding={8}
            aria-labelledby="goal-filter-title" inert={!filterOpen}
            onPointerDownOutside={ignoreTriggerPointerOutside(filterTrigger)}>
            <header>
              <h2 id="goal-filter-title">筛选目标</h2>
              <button type="button" className="goal-list-control goal-filter-close" aria-label="关闭筛选"
                onClick={() => setFilterOpen(false)}><X size={17} aria-hidden="true" /></button>
            </header>
            <form className="goal-filter-form" onSubmit={event => {
              event.preventDefault();
              if (!canApply) return;
              change({
                ...draft, q: draft.q?.trim() || undefined,
                status: statuses.length === statusOptions.length ? 'all' : equivalentDefaultStatuses(statuses) ? undefined : statuses.join(','),
                deadlineFrom: range ? from : undefined, deadlineTo: range ? to : undefined,
              });
              setFilterOpen(false);
            }}>
              <label className="goal-filter-name">
                名称<Input placeholder="搜索名称" value={draft.q ?? ''} maxLength={200}
                  onChange={event => update({ q: event.target.value || undefined })} />
              </label>
              <fieldset>
                <legend>优先级</legend>
                <div className="goal-filter-options goal-filter-priorities">
                  <button type="button" className="goal-filter-option" aria-pressed={selectedPriorities.length === 0}
                    onClick={() => update({ priority: undefined })}>不限<Check size={13} aria-hidden="true" /></button>
                  {priorityOptions.map(({ value, label }) => <button key={value} type="button" className="goal-filter-option"
                    aria-pressed={selectedPriorities.includes(value)}
                    onClick={() => update({ priority: toggleOption(priorityOptions, selectedPriorities, value) || undefined })}>
                    {label}<Check size={13} aria-hidden="true" />
                  </button>)}
                </div>
              </fieldset>
              <fieldset>
                <legend>截止日期</legend>
                <div className="goal-filter-options">
                  {Object.entries(deadlineOptions).map(([value, label]) => <label className="goal-filter-choice" key={value}>
                    <input type="radio" name="goal-filter-deadline" checked={(draft.deadline ?? '') === value}
                      onChange={() => update({ deadline: (value || undefined) as Deadline | undefined })} />
                    <span className="goal-filter-option">{label}<Check size={13} aria-hidden="true" /></span>
                  </label>)}
                </div>
                {range && <div className="goal-filter-date-range">
                  <label>开始日期<Input type="date" required value={from} max={to || undefined}
                    onChange={event => update({ deadlineFrom: event.target.value })} /></label>
                  <label>结束日期<Input type="date" required value={to} min={from || undefined}
                    aria-invalid={rangeError ? true : undefined} aria-describedby={rangeError ? 'goal-filter-date-error' : undefined}
                    onChange={event => update({ deadlineTo: event.target.value })} /></label>
                  {rangeError && <p id="goal-filter-date-error" className="goal-filter-error" role="alert">{rangeError}</p>}
                </div>}
              </fieldset>
              <fieldset>
                <legend>状态</legend>
                <div className="goal-filter-options goal-filter-states">
                  {statusOptions.map(({ value, label }) => <label className="goal-filter-choice" key={value}>
                    <input type="checkbox" checked={statuses.includes(value)}
                      onChange={() => update({ status: toggleOption(statusOptions, statuses, value) })} />
                    <span className="goal-filter-option">{label}<Check size={13} aria-hidden="true" /></span>
                  </label>)}
                </div>
                <label className="goal-filter-archived"><input type="checkbox" checked={!!draft.includeArchived}
                  onChange={event => update({ includeArchived: event.target.checked || undefined })} />包含已归档</label>
                {statuses.length === 0 && <p className="goal-filter-error" role="alert">请至少选择一个状态</p>}
              </fieldset>
              <div className="goal-filter-footer">
                <button type="button" className="goal-list-control" onClick={() => setDraft(clearGoalFilters(search))}>清除</button>
                <button type="submit" className="goal-list-control goal-filter-apply" aria-label="应用筛选"
                  disabled={!canApply || disabled}>应用</button>
              </div>
            </form>
          </PopoverContent>
        </Popover>

        <DropdownMenu.Root modal={false} open={sortOpen} onOpenChange={setSortOpen}>
          <DropdownMenu.Trigger ref={sortTrigger} type="button" className="goal-list-control goal-sort-field" disabled={disabled}
            aria-label={'排序字段：' + sorts[order]}>
            {sorts[order]}<ChevronDown size={14} aria-hidden="true" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content className="ui-theme goal-sort-menu" sideOffset={6} align="start" collisionPadding={8}
              onPointerDownOutside={ignoreTriggerPointerOutside(sortTrigger)}
              onKeyDown={event => {
                if (event.key !== 'Tab') return;
                event.preventDefault();
                nextSortFocus.current = event.shiftKey ? filterTrigger.current : directionButton.current;
                setSortOpen(false);
              }}
              onCloseAutoFocus={event => {
                if (!nextSortFocus.current) return;
                event.preventDefault();
                nextSortFocus.current.focus({ preventScroll: true });
                nextSortFocus.current = null;
              }}>
              <DropdownMenu.RadioGroup value={order} onValueChange={value => {
                const next = value as GoalSort;
                if (next !== order) change({ ...search, sort: next, direction: undefined });
              }}>
                {Object.entries(sorts).map(([value, label]) => <DropdownMenu.RadioItem className="goal-sort-option" key={value} value={value}>
                  <span>{label}</span><DropdownMenu.ItemIndicator><Check size={15} aria-hidden="true" /></DropdownMenu.ItemIndicator>
                </DropdownMenu.RadioItem>)}
              </DropdownMenu.RadioGroup>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
        <button ref={directionButton} type="button" className="goal-list-control" disabled={disabled} title="排序方向"
          onClick={() => change({ ...search, direction: direction === 'asc' ? 'desc' : 'asc' })}>
          <DirectionIcon size={16} aria-hidden="true" />{goalSortDirections[order][direction]}
        </button>
      </div>
    </div>

    {chips.length > 0 && <div className="goal-filter-chips" aria-label="已应用筛选" role="group">
      {chips.map(chip => <button key={chip.name} type="button" className="goal-list-control" disabled={disabled}
        aria-label={`移除${chip.name}筛选，${chip.label}`} onClick={() => {
          filterTrigger.current?.focus({ preventScroll: true });
          change({ ...search, ...chip.remove });
        }}>{chip.label}<X size={14} aria-hidden="true" /></button>)}
      <button type="button" className="goal-list-control" aria-label="清除筛选" title="清除筛选" disabled={disabled}
        onClick={() => {
          filterTrigger.current?.focus({ preventScroll: true });
          change(clearGoalFilters(search));
        }}><RotateCcw size={16} aria-hidden="true" /></button>
    </div>}
  </>;
}
