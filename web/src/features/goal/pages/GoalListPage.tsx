import { Link } from '@tanstack/react-router';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { useListGoals } from '../api/goals';
import { deadlines, goalStatuses, priorities, sorts, type Deadline, type GoalListItem, type GoalSearch, type GoalSort, type ProgressRatio } from '../types/goal';
import { dateLabel, deadlineHint, investment } from './goal-display';
import { readGoalListView, rememberGoalListView, sameGoalSearch } from './goal-list-state';
import './goal.css';

const defaultStates = ['active', 'paused'];

export function GoalListPage({ search, change }: { search: GoalSearch; change: (next: GoalSearch, replace?: boolean) => void }) {
  const goals = useListGoals(search);
  const previous = readGoalListView();
  const selection = previous && sameGoalSearch(previous.search, search) ? previous : undefined;
  const activeStates = search.status === 'all' ? [] : search.status?.split(',') ?? defaultStates;
  const activePriorities = search.priority?.split(',') ?? [];
  const order = search.sort ?? 'PRIORITY';
  const filtered = search.q || search.status !== 'all' || search.priority || search.deadline || search.includeArchived;
  const clear = () => change({ status: 'all', sort: search.sort });
  const noGoals = goals.data?.total === 0 && !search.q && !search.priority && !search.deadline
    && (!search.status || search.status === 'all');

  const restoredSelection = useRef<string | undefined>(undefined);
  const selectedId = selection?.selected;
  const selectedScroll = selection?.scroll;
  useLayoutEffect(() => {
    if (!selectedId || goals.isPlaceholderData || !goals.data?.items.some(item => item.goalId === selectedId)) {
      restoredSelection.current = undefined;
      return;
    }
    if (restoredSelection.current === selectedId) return;
    const frame = requestAnimationFrame(() => {
      restoredSelection.current = selectedId;
      document.getElementById('goal-' + selectedId)?.focus({ preventScroll: true });
      window.scrollTo(0, selectedScroll ?? 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [goals.data, goals.isPlaceholderData, selectedId, selectedScroll]);

  useEffect(() => {
    if (!selectedId) return;
    function saveScroll() {
      if (restoredSelection.current !== selectedId || location.pathname.replace(/\/$/, '') !== '/goals') return;
      const view = readGoalListView();
      if (view && sameGoalSearch(view.search, search)) rememberGoalListView({ ...view, scroll: window.scrollY });
    }
    window.addEventListener('scroll', saveScroll, { passive: true });
    return () => window.removeEventListener('scroll', saveScroll);
  }, [search, selectedId]);

  function showDetail(item: GoalListItem) {
    rememberGoalListView({ search, selected: item.goalId, scroll: window.scrollY });
  }

  return <main className="page-frame goal-page goal-list-page">
    <header className="goal-page-heading">
      <h1 className="page-title">目标</h1>
      <p className="muted">创建目标请前往 Goal Planning。</p>
    </header>
    {goals.error && <Feedback error={goals.error} retry={() => void goals.refetch()} />}
    <div className="goal-filters" aria-label="筛选目标">
      <div className="goal-filter-controls">
        <label className="goal-search">
          <Search size={16} aria-hidden="true" />
          <input type="search" aria-label="搜索名称" placeholder="搜索名称" maxLength={200} value={search.q ?? ''}
            disabled={goals.isError} onChange={event => change({ ...search, q: event.target.value || undefined }, true)} />
          {search.q && <button aria-label="清除搜索" className="goal-plain-button" disabled={goals.isError}
            onClick={() => change({ ...search, q: undefined }, true)}><X size={15} /></button>}
        </label>
        <MultiFilter label="状态" values={goalStatuses} selected={activeStates} disabled={goals.isError}
          onChange={statuses => change({ ...search, status: statuses.join(',') || 'all' })}
          clear={() => change({ ...search, status: 'all' })} />
        <MultiFilter label="优先级" values={priorities} selected={activePriorities} disabled={goals.isError}
          onChange={values => change({ ...search, priority: values.join(',') || undefined })}
          clear={() => change({ ...search, priority: undefined })} />
        <DeadlineFilter search={search} change={change} disabled={goals.isError} />
        <label className="goal-archived">
          <input type="checkbox" role="switch" checked={!!search.includeArchived} disabled={goals.isError}
            onChange={event => change({ ...search, includeArchived: event.target.checked || undefined })} />
          包含已归档
        </label>
        {filtered && <button className="goal-plain-button" disabled={goals.isError} onClick={clear}>清除筛选</button>}
      </div>
      <div className="goal-list-toolbar">
        <p className="muted" role="status">{goals.data ? `共 ${goals.data.total} 个` : '加载中…'}</p>
        <SelectMenu label={'排序：' + sorts[order]} values={sorts} current={order} disabled={goals.isError}
          onChange={value => change({ ...search, sort: value as GoalSort })} align="end" />
      </div>
    </div>
    {search.includeArchived && activeStates.length > 0 && !activeStates.some(state => ['completed', 'cancelled'].includes(state)) &&
      <p className="muted goal-filter-note">当前状态筛选只包含未归档的目标。</p>}
    <div className="goal-table" aria-label="目标列表">
      {!noGoals && <div className="goal-table-row goal-table-header">
        {['目标', '状态', '进度', '优先级', '截止', '累计投入'].map(label => <span key={label}>{label}</span>)}
      </div>}
      {goals.data?.items.map(item =>
        <Link key={item.goalId} id={'goal-' + item.goalId} className="goal-table-row goal-table-link" to="/goals/$goalId"
          params={{ goalId: item.goalId }} onClick={() => showDetail(item)}
          data-selected={selection?.selected === item.goalId || undefined}>
          <div className="goal-name-cell">
            <div><strong>{item.name}</strong> {item.hasPendingChange && <GoalStatusBadge status="PAUSED">有待确认变更</GoalStatusBadge>}
              {item.archived && <GoalStatusBadge status="CANCELLED">已归档</GoalStatusBadge>}</div>
            {item.description && <small className="muted">{item.description}</small>}
          </div>
          <div><GoalStatusBadge status={item.status}>{goalStatuses[item.status]}</GoalStatusBadge></div>
          <div><GoalProgressBar {...item.milestones} />
            {item.milestones.total > 0 && <div>里程碑 {item.milestones.done}/{item.milestones.total}</div>}
            <small className="muted">任务 {item.tasks.done}/{item.tasks.total} 已完成</small>
          </div>
          <div className={'goal-priority-' + item.priority.toLowerCase()}>{priorities[item.priority]}</div>
          <div>{item.deadlineDate ? dateLabel(item.deadlineDate) : <span className="muted">无截止</span>}
            {item.deadlineHint && <small className={item.deadlineHint.kind === 'OVERDUE' ? 'goal-overdue' : 'muted'}>
              {deadlineHint(item.deadlineHint)}</small>}
          </div>
          <div>{investment(item.totalInvestmentSeconds)}
            <small className="muted">{item.monthInvestmentSeconds === null ? '本月未记录' : '本月 ' + investment(item.monthInvestmentSeconds)}</small>
          </div>
        </Link>)}
      {goals.isPending && Array.from({ length: 6 }, (_, index) => <div className="goal-skeleton" aria-hidden="true" key={index} />)}
      {goals.data?.total === 0 && <div className="goal-empty">
        <p>{search.q ? '没有符合搜索与筛选条件的目标'
          : search.priority || search.deadline || search.status && search.status !== 'all' ? '没有符合筛选条件的目标' : '还没有目标'}</p>
        {noGoals && <small className="muted">目标由 Goal Planning 对话创建并维护；创建后会出现在这里。</small>}
        {!noGoals && filtered && <button className="button-secondary" onClick={clear}>清除筛选</button>}
      </div>}
    </div>
  </main>;
}

export function GoalStatusBadge({ status, children }: { status: string; children: ReactNode }) {
  return <span className={'goal-badge goal-status-' + status.toLowerCase()}>{children}</span>;
}

export function GoalProgressBar({ done, total }: ProgressRatio) {
  if (total <= 0) return null;
  return <span className="goal-progress-bar" aria-hidden="true" style={{
    gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))`,
    columnGap: Math.min(3, Math.floor(36 / total)),
  }}>
    {Array.from({ length: total }, (_, index) => <span key={index} data-achieved={index < done || undefined} />)}
  </span>;
}

function MultiFilter({ label, values, selected, disabled, onChange, clear }: {
  label: string;
  values: Record<string, string>;
  selected: string[];
  disabled: boolean;
  onChange: (next: string[]) => void;
  clear: () => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  return <div className="goal-filter-chip" data-applied={selected.length > 0}>
    <DropdownMenu.Root>
      <DropdownMenu.Trigger ref={trigger} className="goal-filter-trigger" disabled={disabled}>
        {label}{selected.length > 0 && '：' + selected.map(value => values[value.toUpperCase()]).join('、')}
        <ChevronDown size={14} aria-hidden="true" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="panel goal-menu" align="start" sideOffset={4}
          onCloseAutoFocus={event => {
            event.preventDefault();
            trigger.current?.focus({ preventScroll: true });
          }}>
          {Object.entries(values).map(([key, text]) => {
            const value = key.toLowerCase();
            return <DropdownMenu.CheckboxItem className="goal-menu-item" key={value} checked={selected.includes(value)}
              onSelect={event => event.preventDefault()}
              onCheckedChange={checked => onChange(checked ? [...selected, value] : selected.filter(item => item !== value))}>
              <DropdownMenu.ItemIndicator><Check size={14} /></DropdownMenu.ItemIndicator>{text}
            </DropdownMenu.CheckboxItem>;
          })}
          {label === '状态' && <DropdownMenu.Label className="muted goal-menu-note">已归档由「包含已归档」控制</DropdownMenu.Label>}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
    {selected.length > 0 && <button className="goal-plain-button goal-clear-chip" disabled={disabled}
      aria-label={'清除' + label} onClick={clear}><X size={14} /></button>}
  </div>;
}

function SelectMenu({ label, values, current, disabled, onChange, align }: {
  label: string;
  values: Record<string, string>;
  current: string;
  disabled: boolean;
  onChange: (next: string) => void;
  align: 'start' | 'end';
}) {
  return <DropdownMenu.Root>
    <DropdownMenu.Trigger className="goal-filter-trigger" disabled={disabled}>{label}<ChevronDown size={14} aria-hidden="true" /></DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content className="panel goal-menu" align={align} sideOffset={4}>
        <DropdownMenu.RadioGroup value={current} onValueChange={onChange}>
          {Object.entries(values).map(([key, text]) => <DropdownMenu.RadioItem className="goal-menu-item" key={key} value={key}>
            <DropdownMenu.ItemIndicator><Check size={14} /></DropdownMenu.ItemIndicator>{text}
          </DropdownMenu.RadioItem>)}
        </DropdownMenu.RadioGroup>
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>;
}

function DeadlineFilter({ search, change, disabled }: {
  search: GoalSearch;
  change: (next: GoalSearch) => void;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [range, setRange] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  function update(next: Deadline | undefined, nextFrom?: string, nextTo?: string) {
    change({ ...search, deadline: next, deadlineFrom: nextFrom, deadlineTo: nextTo });
  }

  return <div className="goal-filter-chip" data-applied={!!search.deadline}>
    <Popover open={open} onOpenChange={value => {
      if (value) {
        setRange(search.deadline === 'RANGE');
        setFrom(search.deadlineFrom ?? '');
        setTo(search.deadlineTo ?? '');
      }
      setOpen(value);
    }}>
      <PopoverTrigger className="goal-filter-trigger" disabled={disabled}>
        截止{search.deadline === 'RANGE' ? `：${search.deadlineFrom} 至 ${search.deadlineTo}`
          : search.deadline ? '：' + deadlines[search.deadline] : ''}<ChevronDown size={14} aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" className="goal-menu">
        <fieldset aria-label="截止日期">
          {Object.entries({ '': '不限', ...deadlines }).map(([value, label]) => <label className="goal-menu-item" key={value}>
            <input type="radio" name="goal-deadline" checked={(range ? 'RANGE' : search.deadline ?? '') === value}
              onChange={() => {
                if (value === 'RANGE') setRange(true);
                else { update(value as Deadline || undefined); setOpen(false); }
              }} />{label}
          </label>)}
        </fieldset>
        {range && <div className="goal-range">
          <label>开始日期<input type="date" value={from} max={to || undefined} onChange={event => {
            setFrom(event.target.value);
            if (event.target.value && to && event.target.value <= to) update('RANGE', event.target.value, to);
          }} /></label>
          <label>结束日期<input type="date" value={to} min={from || undefined} onChange={event => {
            setTo(event.target.value);
            if (from && event.target.value >= from) update('RANGE', from, event.target.value);
          }} /></label>
        </div>}
      </PopoverContent>
    </Popover>
    {search.deadline && <button className="goal-plain-button goal-clear-chip" disabled={disabled}
      aria-label="清除截止" onClick={() => update(undefined)}><X size={14} /></button>}
  </div>;
}
