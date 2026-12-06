import { ArrowDown, ArrowUp, CalendarDays, Check, ChevronDown, Search, SlidersHorizontal, X } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useRef, useState } from 'react';
import { TZDate } from '@date-fns/tz';
import { formatISO } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { Calendar } from '../../../components/ui/calendar';
import { ignoreTriggerPointerOutside } from '../../../components/common/keep-trigger-pointer';
import { calendarDate } from '../../../components/common/DateField';
import { useCurrentBusinessDate } from '../../settings/api/app-shell';
import { Input } from '../../../components/ui/input';
import { Dialog } from '../../../components/common/Dialog';
import { deadlines, defaultGoalSort, goalSortDirections, goalStatuses, priorities, sorts, type Deadline, type GoalSearch, type GoalSort } from '../types/goal';
import './goal-list-controls.css';

const defaultStatuses = ['active', 'paused'];
const statusOptions = Object.entries(goalStatuses).map(([value, label]) => ({ value: value.toLowerCase(), label }));
const priorityOptions = Object.entries(priorities).map(([value, label]) => ({ value: value.toLowerCase(), label }));
const deadlineOptions = { '': '不限', ...deadlines };

const equivalentDefaultStatuses = (selected: string[]) =>
  selected.length === defaultStatuses.length && defaultStatuses.every(status => selected.includes(status));

const goalStatusesIn = (status?: string) =>
  status === 'all'
    ? statusOptions.map(option => option.value)
    : status === undefined
      ? defaultStatuses
      : status.split(',').filter(Boolean);

function toggleOption(options: { value: string }[], selected: string[], value: string) {
  return options
    .map(option => option.value)
    .filter(option => (option === value ? !selected.includes(option) : selected.includes(option)))
    .join(',');
}

export function clearGoalFilters(search: GoalSearch): GoalSearch {
  return { sort: search.sort, direction: search.direction };
}

type FilterChip = { label: string; name: string; remove: Partial<GoalSearch> };

export function GoalListFilters({
  search,
  disabled,
  total,
  change,
}: {
  search: GoalSearch;
  disabled: boolean;
  total?: number;
  change: (next: GoalSearch, replace?: boolean) => void;
}) {
  const [draft, setDraft] = useState<GoalSearch>(search);
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [activeRangeCal, setActiveRangeCal] = useState<'from' | 'to' | null>(null);
  const today = useCurrentBusinessDate() ?? formatISO(new Date(), { representation: 'date' });
  const [rangeCalMonth, setRangeCalMonth] = useState<Date>(() => new TZDate(today + 'T00:00:00Z', 'UTC'));
  const searchInput = useRef<HTMLInputElement>(null);
  const filterTrigger = useRef<HTMLButtonElement>(null);
  const firstPriorityBtn = useRef<HTMLButtonElement>(null);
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
  if (search.status && !equivalentDefaultStatuses(appliedStatuses)) {
    const label =
      search.status === 'all'
        ? '全部状态'
        : statusOptions
            .filter(option => appliedStatuses.includes(option.value))
            .map(option => option.label)
            .join('、');
    chips.push({ label, name: '状态', remove: { status: undefined } });
  }
  if (search.includeArchived) chips.push({ label: '含已归档', name: '归档', remove: { includeArchived: undefined } });
  if (search.priority) {
    chips.push({
      label:
        '优先级 ' +
        priorityOptions
          .filter(option => search.priority?.split(',').includes(option.value))
          .map(option => option.label)
          .join('、'),
      name: '优先级',
      remove: { priority: undefined },
    });
  }
  if (search.deadline) {
    chips.push({
      label: '截止 ' + deadlines[search.deadline],
      name: '截止',
      remove: { deadline: undefined, deadlineFrom: undefined, deadlineTo: undefined },
    });
  }

  const isDefaultView = chips.length === 0 && !search.q;
  const scopeSummary =
    total !== undefined ? `${isDefaultView ? '进行中与暂停' : '当前结果'} · ${total}` : '';

  const statuses = goalStatusesIn(draft.status);
  const selectedPriorities = draft.priority?.split(',').filter(Boolean) ?? [];
  const range = draft.deadline === 'RANGE';
  const from = draft.deadlineFrom ?? '';
  const to = draft.deadlineTo ?? '';
  const fromDate = calendarDate(from);
  const toDate = calendarDate(to);
  const invalidFrom = range && Boolean(from) && !fromDate;
  const invalidTo = range && Boolean(to) && !toDate;
  const reversedRange = range && Boolean(fromDate && toDate && from > to);
  const rangeMissing = range && (!from || !to);
  const rangeError = invalidFrom || invalidTo
    ? '请输入有效的日期（YYYY-MM-DD）'
    : reversedRange ? '结束日期不能早于开始日期' : '';
  const selectedDate = activeRangeCal === 'from' ? fromDate : toDate;
  const year = Number(today.slice(0, 4));
  const disabledDays = [
    ...(activeRangeCal === 'from' && toDate ? [{ after: toDate }] : []),
    ...(activeRangeCal === 'to' && fromDate ? [{ before: fromDate }] : []),
  ];

  function toggleCalendar(field: 'from' | 'to', selected: Date | undefined) {
    if (activeRangeCal === field) {
      setActiveRangeCal(null);
      return;
    }
    setRangeCalMonth(selected ?? new TZDate(today + 'T00:00:00Z', 'UTC'));
    setActiveRangeCal(field);
  }

  function selectDate(date: string) {
    update(activeRangeCal === 'from' ? { deadlineFrom: date } : { deadlineTo: date });
    setActiveRangeCal(null);
  }
  const canApply = statuses.length > 0 && !rangeMissing && !rangeError;
  const disabledReason =
    statuses.length === 0
      ? '请至少选择一个状态'
      : rangeMissing ? '请填写完整的起止日期' : '';

  return (
    <>
      <div className="goal-list-toolbar" role="group" aria-label="目标列表工具栏">
        <div className="goal-list-toolbar-left">
          <div className="goal-list-search">
            <Search size={15} aria-hidden="true" />
            <Input
              ref={searchInput}
              id="goal-search"
              type="search"
              aria-label="搜索目标名称"
              placeholder="搜索目标名称"
              maxLength={200}
              value={search.q ?? ''}
              disabled={disabled}
              onChange={event => change({ ...search, q: event.target.value || undefined }, true)}
            />
            {search.q && (
              <button
                type="button"
                className="goal-search-clear"
                aria-label="清除搜索"
                disabled={disabled}
                onClick={() => {
                  searchInput.current?.focus({ preventScroll: true });
                  change({ ...search, q: undefined }, true);
                }}
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
          {scopeSummary && (
            <span className="goal-list-scope-count" aria-live="polite">
              {scopeSummary}
            </span>
          )}
        </div>

        <div className="goal-list-controls">
          <button
            ref={filterTrigger}
            type="button"
            className="goal-list-control goal-filter-trigger"
            disabled={disabled}
            data-active={chips.length > 0 || undefined}
            aria-haspopup="dialog"
            aria-expanded={filterOpen}
            aria-label={chips.length > 0 ? `筛选目标，已启用 ${chips.length} 项` : '筛选目标'}
            onClick={() => {
              setDraft({ ...search });
              setFilterOpen(true);
            }}
          >
            <SlidersHorizontal size={15} aria-hidden="true" />
            <span>筛选</span>
            {chips.length > 0 && <span className="goal-filter-badge">{chips.length}</span>}
          </button>

          <Dialog
            open={filterOpen}
            title="筛选目标"
            design
            className="goal-filter-dialog"
            close={() => setFilterOpen(false)}
            dismissOutside
            initialFocus={() => firstPriorityBtn.current}
            restoreFocus={() => {
              filterTrigger.current?.focus({ preventScroll: true });
              return false;
            }}
          >
            <form
              className="goal-filter-form"
              onSubmit={event => {
                event.preventDefault();
                if (!canApply) return;
                change({
                  ...draft,
                  q: search.q,
                  status:
                    statuses.length === statusOptions.length
                      ? 'all'
                      : equivalentDefaultStatuses(statuses)
                        ? undefined
                        : statuses.join(','),
                  deadlineFrom: range ? from : undefined,
                  deadlineTo: range ? to : undefined,
                });
                setFilterOpen(false);
              }}
            >
              <fieldset className="gfc-section">
                <legend>优先级</legend>
                <div className="gfc-check-grid gfc-priorities">
                  <button
                    ref={firstPriorityBtn}
                    type="button"
                    className="gfc-check-pill"
                    aria-pressed={selectedPriorities.length === 0}
                    onClick={() => update({ priority: undefined })}
                  >
                    <span className="gfc-check-box" aria-hidden="true">
                      <Check size={11} strokeWidth={2.5} />
                    </span>
                    <span>不限</span>
                  </button>
                  {priorityOptions.map(({ value, label }) => {
                    const checked = selectedPriorities.includes(value);
                    return (
                      <button
                        key={value}
                        type="button"
                        className="gfc-check-pill"
                        aria-pressed={checked}
                        onClick={() => update({ priority: toggleOption(priorityOptions, selectedPriorities, value) || undefined })}
                      >
                        <span className="gfc-check-box" aria-hidden="true">
                          <Check size={11} strokeWidth={2.5} />
                        </span>
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="gfc-section">
                <legend>截止日期</legend>
                <div className="gfc-segmented" role="radiogroup" aria-label="截止日期">
                  {Object.entries(deadlineOptions).map(([value, label]) => {
                    const checked = (draft.deadline ?? '') === value;
                    return (
                      <label className="gfc-seg-item" key={value || 'any'} data-checked={checked || undefined}>
                        <input
                          type="radio"
                          name="goal-filter-deadline"
                          checked={checked}
                          onChange={() => update({ deadline: (value || undefined) as Deadline | undefined })}
                        />
                        <span>{label}</span>
                      </label>
                    );
                  })}
                </div>

                <div className="md1-disclosure gfc-range-disclosure" data-open={range ? 'true' : 'false'}>
                  <div className="md1-disclosure-inner">
                    {range && (
                      <div className="goal-filter-date-range">
                        <label className="gfc-date-col">
                          <span>开始日期</span>
                          <span className="date-field">
                            <input
                              type="text"
                              inputMode="numeric"
                              autoComplete="off"
                              placeholder="YYYY-MM-DD"
                              pattern="\d{4}-\d{2}-\d{2}"
                              minLength={10}
                              maxLength={10}
                              required
                              aria-label="开始日期"
                              aria-invalid={invalidFrom || undefined}
                              aria-describedby={invalidFrom ? 'goal-filter-date-error' : undefined}
                              value={from}
                              onChange={event => update({ deadlineFrom: event.target.value })}
                            />
                            <button
                              type="button"
                              className="date-field-trigger"
                              aria-label={activeRangeCal === 'from' ? '收起开始日期日历' : '选择开始日期'}
                              aria-expanded={activeRangeCal === 'from'}
                              onClick={() => toggleCalendar('from', fromDate)}
                            >
                              <CalendarDays size={15} aria-hidden="true" />
                            </button>
                          </span>
                        </label>
                        <label className="gfc-date-col">
                          <span>结束日期</span>
                          <span className="date-field">
                            <input
                              type="text"
                              inputMode="numeric"
                              autoComplete="off"
                              placeholder="YYYY-MM-DD"
                              pattern="\d{4}-\d{2}-\d{2}"
                              minLength={10}
                              maxLength={10}
                              required
                              aria-label="结束日期"
                              aria-invalid={invalidTo || reversedRange || undefined}
                              aria-describedby={invalidTo || reversedRange ? 'goal-filter-date-error' : undefined}
                              value={to}
                              onChange={event => update({ deadlineTo: event.target.value })}
                            />
                            <button
                              type="button"
                              className="date-field-trigger"
                              aria-label={activeRangeCal === 'to' ? '收起结束日期日历' : '选择结束日期'}
                              aria-expanded={activeRangeCal === 'to'}
                              onClick={() => toggleCalendar('to', toDate)}
                            >
                              <CalendarDays size={15} aria-hidden="true" />
                            </button>
                          </span>
                        </label>

                        <div className="md1-disclosure gfc-full-cal-disclosure" data-open={activeRangeCal ? 'true' : 'false'}>
                          <div className="md1-disclosure-inner">
                            {activeRangeCal && (
                              <div className="date-field-inline-panel gfc-inline-cal-panel">
                                <div className="date-field-cal-bar">
                                  <span className="date-field-cal-hint">
                                    选择{activeRangeCal === 'from' ? '开始日期' : '结束日期'}
                                  </span>
                                  <button
                                    type="button"
                                    className="date-field-today-btn"
                                    disabled={activeRangeCal === 'from'
                                      ? Boolean(toDate && today > to)
                                      : Boolean(fromDate && today < from)}
                                    onClick={() => selectDate(today)}
                                  >
                                    今天
                                  </button>
                                </div>
                                <Calendar
                                  mode="single"
                                  captionLayout="dropdown"
                                  month={rangeCalMonth}
                                  onMonthChange={setRangeCalMonth}
                                  selected={selectedDate}
                                  startMonth={new TZDate(Math.min(year - 100, selectedDate?.getFullYear() ?? year), 0, 1, 'UTC')}
                                  endMonth={new TZDate(Math.max(year + 100, selectedDate?.getFullYear() ?? year), 11, 31, 'UTC')}
                                  disabled={disabledDays}
                                  timeZone="UTC"
                                  locale={zhCN}
                                  weekStartsOn={1}
                                  labels={{
                                    labelPrevious: () => '上个月',
                                    labelNext: () => '下个月',
                                    labelMonthDropdown: () => '选择月份',
                                    labelYearDropdown: () => '选择年份',
                                  }}
                                  onSelect={day => {
                                    if (day) selectDate(formatISO(day, { representation: 'date' }));
                                  }}
                                />
                              </div>
                            )}
                          </div>
                        </div>

                        {rangeError && (
                          <p id="goal-filter-date-error" className="goal-filter-error" role="alert">
                            {rangeError}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </fieldset>

              <fieldset className="gfc-section">
                <legend>状态与归档</legend>
                <div className="gfc-check-grid gfc-states">
                  {statusOptions.map(({ value, label }) => {
                    const checked = statuses.includes(value);
                    return (
                      <label className="gfc-check-pill" key={value} data-checked={checked || undefined}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => update({ status: toggleOption(statusOptions, statuses, value) })}
                        />
                        <span className="gfc-check-box" aria-hidden="true">
                          <Check size={11} strokeWidth={2.5} />
                        </span>
                        <span>{label}</span>
                      </label>
                    );
                  })}
                  <label className="gfc-check-pill gfc-check-archived" data-checked={Boolean(draft.includeArchived) || undefined}>
                    <input
                      type="checkbox"
                      checked={Boolean(draft.includeArchived)}
                      onChange={event => update({ includeArchived: event.target.checked || undefined })}
                    />
                    <span className="gfc-check-box" aria-hidden="true">
                      <Check size={11} strokeWidth={2.5} />
                    </span>
                    <span>包含已归档</span>
                  </label>
                </div>
              </fieldset>

              {disabledReason && (
                <p className="goal-filter-error" role="alert">
                  {disabledReason}
                </p>
              )}

              <div className="goal-filter-footer">
                <button
                  type="button"
                  className="goal-list-control goal-filter-reset"
                  onClick={() => setDraft(clearGoalFilters(search))}
                >
                  恢复默认
                </button>
                <button type="button" className="goal-list-control" onClick={() => setFilterOpen(false)}>
                  取消
                </button>
                <button
                  type="submit"
                  className="goal-list-control goal-filter-apply"
                  aria-label="应用筛选"
                  disabled={!canApply || disabled}
                >
                  应用
                </button>
              </div>
            </form>
          </Dialog>

          <DropdownMenu.Root modal={false} open={sortOpen} onOpenChange={setSortOpen}>
            <DropdownMenu.Trigger
              ref={sortTrigger}
              type="button"
              className="goal-list-control goal-sort-field"
              disabled={disabled}
              aria-label={'排序方式：' + sorts[order]}
            >
              <span>{sorts[order]}</span>
              <ChevronDown size={14} className="goal-sort-chevron" aria-hidden="true" />
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                className="ui-theme goal-sort-menu"
                sideOffset={6}
                align="end"
                collisionPadding={8}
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
                }}
              >
                <DropdownMenu.RadioGroup
                  value={order}
                  onValueChange={value => {
                    const next = value as GoalSort;
                    if (next !== order) change({ ...search, sort: next, direction: undefined });
                  }}
                >
                  {Object.entries(sorts).map(([value, label]) => (
                    <DropdownMenu.RadioItem className="goal-sort-option" key={value} value={value}>
                      <span>{label}</span>
                      <DropdownMenu.ItemIndicator>
                        <Check size={14} aria-hidden="true" />
                      </DropdownMenu.ItemIndicator>
                    </DropdownMenu.RadioItem>
                  ))}
                </DropdownMenu.RadioGroup>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          <button
            ref={directionButton}
            type="button"
            className="goal-list-control goal-sort-dir"
            disabled={disabled}
            aria-label={`排序方向：${goalSortDirections[order][direction]}，点击切换`}
            onClick={() => change({ ...search, direction: direction === 'asc' ? 'desc' : 'asc' })}
          >
            <DirectionIcon size={15} aria-hidden="true" />
            <span>{goalSortDirections[order][direction]}</span>
          </button>
        </div>
      </div>

      {chips.length > 0 && (
        <div className="goal-filter-chips" aria-label="已应用筛选" role="group">
          {chips.map(chip => (
            <button
              key={chip.name}
              type="button"
              className="goal-filter-chip"
              disabled={disabled}
              aria-label={`移除${chip.name}筛选：${chip.label}`}
              onClick={() => {
                filterTrigger.current?.focus({ preventScroll: true });
                change({ ...search, ...chip.remove });
              }}
            >
              <span>{chip.label}</span>
              <X size={13} aria-hidden="true" />
            </button>
          ))}
          <button
            type="button"
            className="goal-filter-clear-all"
            disabled={disabled}
            onClick={() => {
              filterTrigger.current?.focus({ preventScroll: true });
              change(clearGoalFilters(search));
            }}
          >
            重置筛选
          </button>
        </div>
      )}
    </>
  );
}
