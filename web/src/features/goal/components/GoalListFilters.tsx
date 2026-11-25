import { Check, Funnel, RotateCcw, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { SelectMenu } from '../../../components/common/ListFilters';
import { Segmented } from '../../../components/common/Segmented';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { deadlines, goalStatuses, priorities, sorts, type Deadline, type GoalSearch, type GoalSort } from '../types/goal';

const defaultStatuses = ['active', 'paused'];
const statusOptions = Object.entries(goalStatuses).map(([value, label]) => ({ value: value.toLowerCase(), label }));
const priorityOptions = Object.entries(priorities).map(([value, label]) => ({ value: value.toLowerCase(), label }));
const deadlineOptions = { '': '不限', ...deadlines };
const equivalentDefaultStatuses = (selected: string[]) => selected.length === defaultStatuses.length
  && defaultStatuses.every(status => selected.includes(status));

type FilterChip = { label: string; name: string; remove: Partial<GoalSearch> };

export function clearGoalFilters(search: GoalSearch): GoalSearch {
  return { status: 'all', sort: search.sort };
}

const goalStatusesIn = (status?: string) => status === 'all' ? statusOptions.map(option => option.value)
  : status === undefined ? defaultStatuses : status.split(',').filter(Boolean);

export function GoalListFilters({ search, disabled, change }: {
  search: GoalSearch;
  disabled: boolean;
  change: (next: GoalSearch, replace?: boolean) => void;
}) {
  const [draft, setDraft] = useState<GoalSearch>();
  const searchInput = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const appliedStatuses = goalStatusesIn(search.status);
  const order = search.sort ?? 'PRIORITY';

  function update(fields: Partial<GoalSearch>) {
    setDraft(previous => previous && { ...previous, ...fields });
  }

  function remove(fields: Partial<GoalSearch>) {
    change({ ...search, ...fields });
    update(fields);
  }

  function clear() {
    const next = clearGoalFilters(search);
    change(next);
    if (draft) setDraft(next);
  }

  const candidates: (FilterChip | false | '' | undefined)[] = [
    draft && search.q && { label: '名称 ' + search.q, name: '名称', remove: { q: undefined } },
    search.status && search.status !== 'all' && !equivalentDefaultStatuses(appliedStatuses) && {
      label: appliedStatuses.map(value => statusOptions.find(option => option.value === value)?.label).join('、'),
      name: '状态', remove: { status: 'all' },
    },
    search.includeArchived && { label: '包含已归档', name: '归档', remove: { includeArchived: undefined } },
    search.priority && {
      label: '优先级 ' + priorityOptions.filter(option => search.priority?.split(',').includes(option.value))
        .map(option => option.label).join('、'),
      name: '优先级', remove: { priority: undefined },
    },
    search.deadline && {
      label: search.deadline === 'RANGE' ? '截止 自定义区间' : '截止 ' + deadlines[search.deadline],
      name: '截止', remove: { deadline: undefined, deadlineFrom: undefined, deadlineTo: undefined },
    },
  ];
  const chips = candidates.filter((item): item is FilterChip => !!item);
  const applied = chips.length > 0 && <div className="goal-filter-chips" aria-label="已应用筛选" role="group">
    {chips.map(chip => <Button key={chip.name} type="button" variant="pill-neutral" size="sm"
      disabled={disabled} aria-label={`移除${chip.name}筛选，${chip.label}`} onClick={() => {
        (draft ? nameInput.current : trigger.current)?.focus({ preventScroll: true });
        remove(chip.remove);
      }}>{chip.label}<X size={14} aria-hidden="true" /></Button>)}
    <Button type="button" variant="outline" size="icon-sm" aria-label="清除筛选" title="清除筛选"
      disabled={disabled} onClick={() => { (draft ? nameInput.current : trigger.current)?.focus({ preventScroll: true }); clear(); }}>
      <RotateCcw size={17} aria-hidden="true" />
    </Button>
  </div>;

  const statuses = goalStatusesIn(draft?.status);
  const range = draft?.deadline === 'RANGE';
  const from = draft?.deadlineFrom ?? '';
  const to = draft?.deadlineTo ?? '';
  const rangeError = range && (from && to && from > to ? '结束日期不能早于开始日期' : '');
  const canApply = draft && statuses.length > 0 && (!range || (from && to && !rangeError));

  return <Popover modal open={!!draft} onOpenChange={open => setDraft(open ? { ...search } : undefined)}>
    <PopoverAnchor asChild>
      <div className="goal-list-toolbar">
        <div className="goal-list-tools">
          <div className="goal-list-search">
            <Input ref={searchInput} id="goal-search" type="search" aria-label="搜索名称" placeholder="搜索名称" maxLength={200}
              value={search.q ?? ''} disabled={disabled}
              onChange={event => change({ ...search, q: event.target.value || undefined }, true)} />
            {search.q && <Button type="button" variant="ghost" size="icon-sm" aria-label="清除搜索"
              disabled={disabled} onClick={() => {
                searchInput.current?.focus({ preventScroll: true });
                change({ ...search, q: undefined }, true);
              }}><X size={16} aria-hidden="true" /></Button>}
          </div>
          <PopoverTrigger asChild>
            <Button ref={trigger} type="button" variant="ghost" className="goal-filter-trigger" disabled={disabled}
              aria-label="筛选目标" title="筛选目标"><Funnel size={20} aria-hidden="true" /></Button>
          </PopoverTrigger>
          {!draft && applied}
        </div>
        <SelectMenu label={'排序 · ' + sorts[order]} values={sorts} current={order}
          disabled={disabled} onChange={sort => change({ ...search, sort: sort as GoalSort })} align="end" />
      </div>
    </PopoverAnchor>
    <PopoverContent className="ui-theme goal-filter-popover" align="start" sideOffset={9} aria-label="筛选目标">
      <div className="goal-filter-panel-toolbar">
        <Button type="button" variant="ghost" className="goal-filter-trigger" aria-label="关闭筛选" title="关闭筛选"
          onClick={() => setDraft(undefined)}><Funnel size={20} aria-hidden="true" /></Button>
        {applied}
      </div>
      {draft && <form className="goal-filter-form" onSubmit={event => {
        event.preventDefault();
        if (!canApply) return;
        change({
          ...draft,
          q: draft.q?.trim() || undefined,
          status: statuses.length === statusOptions.length ? 'all' : equivalentDefaultStatuses(statuses) ? undefined : statuses.join(','),
          deadlineFrom: range ? from : undefined,
          deadlineTo: range ? to : undefined,
        });
        setDraft(undefined);
      }}>
        <div className="goal-filter-fields">
          <label htmlFor="goal-filter-name">名称</label>
          <Input ref={nameInput} id="goal-filter-name" placeholder="搜索名称" value={draft.q ?? ''} maxLength={200}
            onChange={event => update({ q: event.target.value || undefined })} />
          <span>优先级</span>
          <div className="goal-filter-priority">
            <Segmented label="优先级" options={priorityOptions} value={draft.priority}
              onChange={priority => update({ priority })} />
            {draft.priority && <Button type="button" variant="ghost" size="sm" onClick={() => update({ priority: undefined })}>不限</Button>}
          </div>
          <span>截止</span>
          <div className="goal-filter-deadline">
            <SelectMenu label={'截止：' + deadlineOptions[draft.deadline ?? '']} values={deadlineOptions}
              current={draft.deadline ?? ''} disabled={disabled} align="start"
              onChange={deadline => update({ deadline: (deadline || undefined) as Deadline | undefined })} />
            {range && <div className="goal-filter-date-range">
              <label>开始日期<Input type="date" required value={from} max={to || undefined}
                onChange={event => update({ deadlineFrom: event.target.value })} /></label>
              <label>结束日期<Input type="date" required value={to} min={from || undefined} aria-invalid={rangeError ? true : undefined}
                aria-describedby={rangeError ? 'goal-filter-date-error' : undefined}
                onChange={event => update({ deadlineTo: event.target.value })} /></label>
              {rangeError && <p id="goal-filter-date-error" className="goal-filter-error" role="alert">{rangeError}</p>}
            </div>}
          </div>
          <span>状态</span>
          <div className="goal-filter-status">
            <fieldset aria-label="目标状态">
              {statusOptions.map(({ value, label }) => <label key={value}>
                <input type="checkbox" checked={statuses.includes(value)} onChange={() => update({
                  status: statusOptions.map(option => option.value).filter(option =>
                    option === value ? !statuses.includes(option) : statuses.includes(option)).join(','),
                })} />{label}
              </label>)}
            </fieldset>
            <label><input type="checkbox" checked={!!draft.includeArchived}
              onChange={event => update({ includeArchived: event.target.checked || undefined })} />包含已归档</label>
            {statuses.length === 0 && <p className="goal-filter-error" role="alert">请至少选择一个状态</p>}
          </div>
        </div>
        <div className="goal-filter-footer">
          <Button type="submit" aria-label="应用筛选" title="应用筛选" disabled={!canApply || disabled}>
            <Check size={20} aria-hidden="true" />
          </Button>
        </div>
      </form>}
    </PopoverContent>
  </Popover>;
}
