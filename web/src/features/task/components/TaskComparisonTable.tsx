import { Link, linkOptions, useNavigate } from '@tanstack/react-router';
import { ArrowDown, ArrowUp, Check, Circle, CircleCheck, Hourglass, LockKeyhole, Pause, Play, Search, SlidersHorizontal } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type FocusEvent, type MouseEvent, type ReactNode, type RefObject } from 'react';
import { DateField } from '../../../components/common/DateField';
import { Dialog } from '../../../components/common/Dialog';
import { SelectMenu } from '../../../components/common/ListFilters';
import { PriorityGlyph } from '../../goal/components/GoalCardIndicators';
import { useRemovedListFocus } from '../../../hooks/useRemovedListFocus';
import { distinctGoalLabels, priorities } from '../../goal/types/goal';
import { startedOptions, taskDeadlines, taskStatuses, type TaskListItem, type TaskListSearch, type TaskSort } from '../types/task';
import './task-comparison.css';

const fields = { DUE_DATE: '截止日期', PRIORITY: '优先级', LAST_EXECUTED: '最近执行', UPDATED_AT: '最近更新', NAME: '名称' };
const directionLabels = {
  DUE_DATE: { asc: '近到远', desc: '远到近' },
  PRIORITY: { asc: '低到高', desc: '高到低' },
  LAST_EXECUTED: { asc: '旧到新', desc: '新到旧' },
  UPDATED_AT: { asc: '旧到新', desc: '新到旧' },
  NAME: { asc: '正序', desc: '逆序' },
};
const rank = { HIGH: 3, MEDIUM: 2, LOW: 1 };
const values = {
  DUE_DATE: (item: TaskListItem) => item.dueDate, PRIORITY: (item: TaskListItem) => rank[item.priority],
  LAST_EXECUTED: (item: TaskListItem) => item.lastExecutedAt, UPDATED_AT: (item: TaskListItem) => item.updatedAt,
  NAME: (item: TaskListItem) => item.name,
};
const collator = new Intl.Collator('zh-CN', { numeric: true });
const number = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });
const independentLabel = '独立任务';
const untagged = 'untagged';
const earliestDate = '0001-01-01';
const latestDate = '9999-12-31';

type Group = { ids: string[]; items: TaskListItem[] };

export function comparisonGoalLabels(items: TaskListItem[], available: Record<string, string>) {
  const names = new Map(items.flatMap(item => item.attributions.map(({ goal }) => [goal.id, goal.name])));
  for (const [id, name] of Object.entries(available)) if (!names.has(id)) names.set(id, name);
  return distinctGoalLabels(names, [independentLabel]);
}

export function groupComparison(items: TaskListItem[], goals: Map<string, string>, search: TaskListSearch) {
  const order = new Map(Array.from(goals.keys(), (id, index) => [id, index]));
  const position = (id: string) => order.get(id) ?? order.size;
  const grouped = new Map<string, Group>();
  const read = values[search.sort ?? 'DUE_DATE'];
  const sorted = [...items].sort((left, right) => {
    const a = read(left);
    const b = read(right);
    if (a === null || b === null) return Number(a === null) - Number(b === null);
    const delta = typeof a === 'number' ? a - Number(b) : collator.compare(a, String(b));
    return search.direction === 'desc' ? -delta : delta;
  });
  for (const item of sorted) {
    const ids = [...new Set(item.attributions.map(({ goal }) => goal.id))].sort((a, b) => position(a) - position(b));
    const key = JSON.stringify(ids);
    const existing = grouped.get(key);
    if (existing) existing.items.push(item);
    else grouped.set(key, { ids, items: [item] });
  }
  const kind = (group: Group) => group.ids.length === 1 ? 0 : group.ids.length > 1 ? 1 : 2;
  return [...grouped.values()].sort((a, b) => {
    if (kind(a) !== kind(b)) return kind(a) - kind(b);
    for (let index = 0; index < Math.min(a.ids.length, b.ids.length); index++) {
      const delta = position(a.ids[index]) - position(b.ids[index]);
      if (delta) return delta;
    }
    return a.ids.length - b.ids.length;
  });
}

function usedMinutes(item: TaskListItem) {
  const seconds = item.liveActualSeconds ?? item.ownActualSeconds;
  return seconds === null ? null : seconds / 60;
}

function TimeReading({ item, maximum }: { item: TaskListItem; maximum: number }) {
  const readings = [['estimate', '预计', item.estimatedMinutes], ['actual', '已用', usedMinutes(item)]] as const;
  return <span className="comparison-time">
    <span className="comparison-time-states">
      {!!item.unmetPredecessors?.length && <span role="img" aria-label="依赖阻塞" title="依赖阻塞"><LockKeyhole aria-hidden="true" /></span>}
    </span>
    <span className="comparison-time-axis" aria-hidden="true">
      {readings.map(([kind, , value]) => value === null ? null : <i key={kind} data-series={kind} style={{ insetInlineStart: `${value / maximum * 100}%` }} />)}
    </span>
    <span className="comparison-time-values">
      {readings.map(([kind, label, value]) => <span key={kind} data-series={kind} data-missing={value === null || undefined} role="img"
        aria-label={value === null ? `${label}未记录` : `${label} ${number.format(value)} 分钟`}>
        {value === null ? (kind === 'actual' ? '未记录' : '—') : number.format(value)}
      </span>)}
    </span>
  </span>;
}

function TimingBadges({ item }: { item: TaskListItem }) {
  const running = item.liveActualSeconds != null;
  const paused = !running && item.timerPaused;
  const actualSeconds = item.liveActualSeconds ?? item.ownActualSeconds;
  const timeUsed = actualSeconds != null && item.estimatedMinutes != null && actualSeconds >= item.estimatedMinutes * 60;
  if (!running && !paused && !timeUsed) return null;
  return <span className="comparison-live-badges">
    {running && <span><Play aria-hidden />计时中</span>}
    {paused && <span><Pause aria-hidden />计时已暂停</span>}
    {timeUsed && <span><Hourglass aria-hidden />任务预计时长已用完</span>}
  </span>;
}

function deadline(date: string, today?: string) {
  if (date.slice(0, 4) !== today?.slice(0, 4)) return date;
  const [, month, day] = date.split('-');
  return `${Number(month)}月${Number(day)}日`;
}

type ComparisonProps = {
  search: TaskListSearch;
  change: (next: TaskListSearch, replace?: boolean) => void;
  groups: Group[];
  goals: Map<string, string>;
  tags: Record<string, string>;
  items: TaskListItem[];
  total: number | undefined;
  libraryEmpty: boolean;
  archivedOnly: boolean;
  unavailable: boolean;
  today?: string;
  scroller: RefObject<HTMLDivElement | null>;
  fullComparison: boolean;
  onComparisonChange: (full: boolean) => void;
  highlighted?: string;
  createAction: ReactNode;
  onOpen: (event: MouseEvent, id: string) => void;
  onComplete: (item: TaskListItem, trigger: HTMLButtonElement) => void;
  onFocus: (event: FocusEvent<HTMLElement>, id: string) => void;
};

export function TaskComparisonTable({ search, change, groups, goals, tags, items, total, libraryEmpty, archivedOnly,
  unavailable, today, scroller, fullComparison, onComparisonChange, highlighted, createAction, onOpen, onComplete, onFocus }: ComparisonProps) {
  const navigate = useNavigate();
  const [filter, setFilter] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const compact = narrow && !fullComparison;
  const showPriority = !compact;
  const showDue = !compact || items.some(item => item.dueDate);
  const columnCount = 1 + Number(showPriority) + Number(showDue) + 1;
  const [filterSearch, setFilterSearch] = useState<TaskListSearch>();
  const searchBox = useRef<HTMLInputElement>(null);
  const filterTrigger = useRef<HTMLButtonElement>(null);
  const section = useRef<HTMLElement>(null);
  const maximum = items.reduce((max, item) => Math.max(max, item.estimatedMinutes ?? 0, usedMinutes(item) ?? 0), 1);
  const sort = search.sort ?? 'DUE_DATE';
  const direction = directionLabels[sort][search.direction ?? 'asc'];
  const DirectionIcon = search.direction === 'desc' ? ArrowDown : ArrowUp;
  const clear = () => { change({ sort: search.sort, direction: search.direction }); searchBox.current?.focus(); };
  const criteria = comparisonCriteria(search, goals, tags);

  useLayoutEffect(() => {
    const box = scroller.current;
    const container = section.current;
    if (!box || !container) return;
    const update = () => {
      setNarrow(container.clientWidth <= 640);
      container.toggleAttribute('data-scroll-start', box.scrollLeft > 1);
      container.toggleAttribute('data-scroll-end', box.scrollWidth - box.clientWidth - box.scrollLeft > 1);
    };
    const resize = new ResizeObserver(update);
    resize.observe(box);
    update();
    box.addEventListener('scroll', update, { passive: true });
    return () => { resize.disconnect(); box.removeEventListener('scroll', update); };
  }, [scroller, groups.length, fullComparison]);

  return <section ref={section} className="task-comparison" data-compact={compact || undefined} aria-label="任务表格">
    <div className="comparison-tools">
      {!libraryEmpty && <>
        <label className="comparison-search"><Search size={16} aria-hidden="true" />
          <input ref={searchBox} type="search" aria-label="搜索名称" maxLength={200} placeholder="搜索名称" value={search.q ?? ''}
            disabled={unavailable} onChange={event => change({ ...search, q: event.target.value || undefined }, true)} />
        </label>
        <div className="comparison-actions">
          <button ref={filterTrigger} type="button" className="comparison-control comparison-filter-trigger" aria-haspopup="dialog" data-active={criteria.length > 0 || undefined} disabled={unavailable} onClick={() => {
            setFilterSearch(search);
            setFilter(true);
          }}><SlidersHorizontal size={16} aria-hidden="true" />筛选</button>
          <SelectMenu label={fields[sort]} accessibleLabel={'排序字段：' + fields[sort]} values={fields} current={sort} disabled={unavailable}
            onChange={value => change({ ...search, sort: value as TaskSort })} align="end" />
          <button type="button" className="comparison-control comparison-direction" aria-label={'排序方向：' + direction} disabled={unavailable}
            onClick={() => change({ ...search, direction: search.direction === 'desc' ? undefined : 'desc' })}>
            <DirectionIcon size={16} aria-hidden="true" />{direction}
          </button>
        </div>
      </>}
      {createAction}
    </div>
    {!libraryEmpty && criteria.length > 0 && <div className="comparison-criteria">
      {criteria.map(({ label, patch }) => <button key={label} type="button" aria-label={'移除' + label} disabled={unavailable}
        onClick={() => { filterTrigger.current?.focus(); change({ ...search, ...patch }); }}>
        {label} ×
      </button>)}
    </div>}
    {groups.length > 0 && <button type="button" className="comparison-control comparison-mode" aria-controls="task-comparison-table"
      onClick={() => onComparisonChange(!fullComparison)}>{fullComparison ? '紧凑列表' : '完整对比'}</button>}
    {groups.length > 0 ? <div className="comparison-scroll-frame">
      <div ref={scroller} className="comparison-scroll table-scroll" role="region" aria-label="任务比较表" tabIndex={0}>
        <table className="comparison-table" id="task-comparison-table">
          <caption className="sr-only">按目标分组的任务比较表</caption>
          <colgroup><col className="comparison-name-col" />{showPriority && <col className="comparison-priority-col" />}{showDue && <col className="comparison-due-col" />}<col className="comparison-time-col" /></colgroup>
          <thead><tr><th scope="col">任务名</th>{showPriority && <th scope="col">优先级</th>}{showDue && <th scope="col">截止日期</th>}<th scope="col">
            <span className="comparison-time-heading"><span><i data-series="estimate">预计</i><i data-series="actual">已用</i></span>
              <span className="comparison-time-unit" aria-hidden="true">分</span><span className="sr-only">分钟</span>
            </span>
          </th></tr></thead>
          {groups.map(group => <tbody key={JSON.stringify(group.ids)}>
            <tr><th scope="rowgroup" colSpan={columnCount}><span>
              {group.ids.length === 0 ? independentLabel : group.ids.map((goalId, index) => <span key={goalId}>
                {index > 0 && '、'}<Link to="/goals/$goalId" params={{ goalId }}>{goals.get(goalId)}</Link>
              </span>)}
            </span></th></tr>
            {group.items.map(item => {
              const detail = linkOptions({ to: '/tasks/$taskId', params: { taskId: item.taskId },
                search: { from: 'task-table' }, state: { fromTaskList: search } });
              return <tr key={item.taskId} data-id={item.taskId} data-highlighted={item.taskId === highlighted || undefined}
                onClick={event => {
                  if (event.defaultPrevented || event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
                    || (event.target instanceof Element && event.target.closest('a, button'))) return;
                  onOpen(event, item.taskId);
                  void navigate(detail);
                }}>
                <th scope="row">
                  <div className="comparison-task-name">
                    {item.status === 'COMPLETED' ? <span className="comparison-completion" role="img" aria-label="已完成" title="已完成">
                      <CircleCheck aria-hidden="true" />
                    </span> : !item.archived && (item.status === 'TODO' || item.status === 'PAUSED')
                      ? <button type="button" className="comparison-completion" aria-label={`确认完成「${item.name}」`} title={`确认完成「${item.name}」`}
                        onClick={event => onComplete(item, event.currentTarget)}><Circle aria-hidden="true" /></button>
                      : <span className="comparison-completion" role="img" aria-label="未完成" title="未完成"><Circle aria-hidden="true" /></span>}
                    <Link {...detail} id={'task-' + item.taskId} className="task-link" onClick={event => onOpen(event, item.taskId)}
                      onFocus={event => onFocus(event, item.taskId)}>{item.name}</Link>
                  </div>
                  {search.includeScope && item.scope && <TaskScope scope={item.scope} />}
                  <div className="comparison-badges">
                    <span className="comparison-compact-state" role="img" aria-label={`优先级：${priorities[item.priority]}`}>
                      <PriorityGlyph priority={item.priority} />
                    </span>
                    {item.status !== 'TODO' && item.status !== 'COMPLETED' && <span>{taskStatuses[item.status]}</span>}
                    {!!item.unmetPredecessors?.length && <span className="comparison-compact-state" role="img" aria-label="依赖阻塞" title="依赖阻塞"><LockKeyhole aria-hidden="true" /></span>}
                    {item.archived && <span>已归档</span>}{item.hasPendingChange && <span>待确认</span>}
                    <TimingBadges item={item} />
                  </div>
                </th>
                {showPriority && <td className="comparison-col-priority"><span className="comparison-priority" role="img" aria-label={`优先级：${priorities[item.priority]}`}>
                  <PriorityGlyph priority={item.priority} />
                </span></td>}
                {showDue && <td className="comparison-col-due">{item.dueDate ? <time dateTime={item.dueDate}>{deadline(item.dueDate, today)}</time> : <span className="comparison-missing-date">无期限</span>}</td>}
                <td className="comparison-col-time"><TimeReading item={item} maximum={maximum} /></td>
              </tr>;
            })}
          </tbody>)}
        </table>
      </div>
    </div> : !unavailable && total === 0 && <div className="comparison-empty">
      <p>{libraryEmpty ? '还没有任务' : '没有符合条件的任务'}</p>
      {libraryEmpty ? <p>新建任务，或在 Goal Planning 中规划目标任务。</p>
        : archivedOnly ? <button type="button" className="comparison-control" data-task-focus-fallback onClick={() => {
          change({ ...search, includeArchived: true }); filterTrigger.current?.focus();
        }}>显示已归档任务</button>
          : <button type="button" className="comparison-control" data-task-focus-fallback onClick={clear}>清除搜索与筛选</button>}
    </div>}
    {!libraryEmpty && !unavailable && <p className="comparison-count" role="status">{total === undefined ? '正在读取任务…' : `共 ${total} 项`}</p>}
    {filterSearch && <ComparisonFilter search={filterSearch} open={filter} goals={goals} tags={tags}
      close={() => setFilter(false)} apply={next => { change(next); setFilter(false); }}
      onClosed={() => setFilterSearch(undefined)}
      restoreFocus={() => {
        if (!filter) filterTrigger.current?.focus({ preventScroll: true });
        return false;
      }} />}
  </section>;
}

const goalOptions = (goals: Map<string, string>) => Object.fromEntries([...goals, ['independent', independentLabel]]);
const tagOptions = (tags: Record<string, string>) => ({ ...tags, [untagged]: '未设置' });
const listLabels = (value: string, options: Record<string, string>) => value.split(',').map(key => options[key] ?? key).join('、');

function comparisonCriteria(search: TaskListSearch, goals: Map<string, string>, tags: Record<string, string>) {
  const goal = [search.goalIds, search.includeIndependent && 'independent'].filter(Boolean).join(',');
  const tag = [search.activityTagIds, search.includeUntagged && untagged].filter(Boolean).join(',');
  const range = `${search.deadlineFrom === earliestDate ? '不限' : search.deadlineFrom} 至 ${search.deadlineTo === latestDate ? '不限' : search.deadlineTo}`;
  return [
    { label: goal && `目标 · ${listLabels(goal, goalOptions(goals))}`, patch: { goalIds: undefined, includeIndependent: undefined } },
    { label: search.priority && `优先级 · ${listLabels(search.priority, priorities)}`, patch: { priority: undefined } },
    { label: search.status && search.status !== 'all' && `状态 · ${listLabels(search.status, taskStatuses)}`, patch: { status: undefined } },
    { label: tag && `类型 · ${listLabels(tag, tagOptions(tags))}`, patch: { activityTagIds: undefined, includeUntagged: undefined } },
    { label: search.started && `开始情况 · ${startedOptions[search.started]}`, patch: { started: undefined } },
    { label: search.deadline && `截止日期 · ${search.deadline === 'RANGE' ? range : taskDeadlines[search.deadline]}`,
      patch: { deadline: undefined, deadlineFrom: undefined, deadlineTo: undefined } },
    { label: search.includeArchived && '包含已归档', patch: { includeArchived: undefined } },
    { label: search.includeScope && '显示任务范围', patch: { includeScope: undefined } },
  ].flatMap(({ label, patch }) => label ? [{ label, patch }] : []);
}

function ComparisonFilter({ search, open, goals, tags, close, onClosed, apply, restoreFocus }: {
  search: TaskListSearch; open: boolean; goals: Map<string, string>; tags: Record<string, string>; close: () => void;
  onClosed: () => void; apply: (next: TaskListSearch) => void; restoreFocus: () => boolean;
}) {
  const [draft, setDraft] = useState<TaskListSearch>(() => ({ ...search,
    deadlineFrom: search.deadlineFrom === earliestDate ? undefined : search.deadlineFrom,
    deadlineTo: search.deadlineTo === latestDate ? undefined : search.deadlineTo,
  }));
  const selectedGoals = draft.goalIds?.split(',') ?? [];
  const [firstGoal, ...relatedGoals] = selectedGoals;
  const otherGoals = Object.fromEntries([...goals].filter(([id]) => !selectedGoals.includes(id)));
  const primaryGoal = useRef<HTMLSelectElement>(null);
  const addGoal = useRef<HTMLSelectElement>(null);
  const lastRelatedGoal = useRef<HTMLButtonElement>(null);
  const focused = useRemovedListFocus<undefined>(open, () => {
    (addGoal.current ?? lastRelatedGoal.current ?? primaryGoal.current)?.focus({ preventScroll: true });
  });
  const tag = [draft.activityTagIds, draft.includeUntagged && untagged].filter(Boolean).join(',');
  const update = (patch: Partial<TaskListSearch>) => setDraft(current => ({ ...current, ...patch }));
  const clear = () => setDraft({ q: search.q, sort: search.sort, direction: search.direction });
  return <Dialog open={open} title="筛选任务" className="comparison-dialog comparison-filter"
    close={close} onClosed={onClosed} restoreFocus={restoreFocus} dismissOutside>
    <form onSubmit={event => {
      event.preventDefault();
      apply(draft.deadline === 'RANGE'
        ? { ...draft, deadlineFrom: draft.deadlineFrom || earliestDate, deadlineTo: draft.deadlineTo || latestDate }
        : draft);
    }}>
      <div className="comparison-filter-fields">
        <FilterField wide label="目标" selectRef={primaryGoal} current={firstGoal ?? (draft.includeIndependent ? 'independent' : '')}
          options={goalOptions(goals)} change={value => update({
            goalIds: value && value !== 'independent' ? [...new Set([value, ...relatedGoals])].join(',') : undefined,
            includeIndependent: value === 'independent' || undefined,
          })} />
        {firstGoal && Object.keys(otherGoals).length > 0 && <FilterField wide label="加入相关目标"
          selectRef={addGoal} current="" emptyLabel="选择目标" options={otherGoals} change={value => {
            if (!value) return;
            if (addGoal.current && document.activeElement === addGoal.current) {
              focused.current = { element: addGoal.current, view: undefined };
            }
            update({ goalIds: [...selectedGoals, value].join(',') });
          }} />}
        {relatedGoals.length > 0 && <ul className="comparison-related-goals" aria-label="已选相关目标">
          {relatedGoals.map(id => <li key={id}><button type="button" className="comparison-control"
            aria-label={`移除相关目标 ${goals.get(id) ?? id}`}
            ref={id === relatedGoals.at(-1) ? lastRelatedGoal : undefined}
            onClick={event => {
              if (document.activeElement === event.currentTarget) {
                focused.current = { element: event.currentTarget, view: undefined };
              }
              update({ goalIds: selectedGoals.filter(value => value !== id).join(',') });
            }}>
            {goals.get(id) ?? id} ×
          </button></li>)}
        </ul>}
        <ChoiceGroup label="优先级" current={draft.priority} options={priorities} change={value => update({ priority: value as TaskListSearch['priority'] || undefined })} />
        <ChoiceGroup label="截止日期" current={draft.deadline} options={taskDeadlines} change={value => update({
          deadline: value as TaskListSearch['deadline'] || undefined, deadlineFrom: undefined, deadlineTo: undefined,
        })} />
        {draft.deadline === 'RANGE' && <>
          <label>开始日期<DateField value={draft.deadlineFrom ?? ''} max={draft.deadlineTo} onChange={value => update({ deadlineFrom: value })} /></label>
          <label>结束日期<DateField value={draft.deadlineTo ?? ''} min={draft.deadlineFrom} onChange={value => update({ deadlineTo: value })} /></label>
        </>}
        <ChoiceGroup label="状态" current={draft.status === 'all' ? '' : draft.status} options={taskStatuses} change={value => update({ status: value || undefined })} />
        <ChoiceGroup label="开始情况" current={draft.started} options={startedOptions} change={value => update({ started: value as TaskListSearch['started'] || undefined })} />
        <FilterField label="类型" current={tag} options={tagOptions(tags)} change={value => update({
          activityTagIds: value === untagged ? undefined : value || undefined, includeUntagged: value === untagged || undefined,
        })} />
        <label className="comparison-archived"><input type="checkbox" checked={!!draft.includeArchived}
          onChange={event => update({ includeArchived: event.target.checked || undefined })} />包含已归档</label>
        <label className="comparison-archived"><input type="checkbox" checked={!!draft.includeScope}
          onChange={event => update({ includeScope: event.target.checked || undefined })} />显示任务范围</label>
      </div>
      <footer><button type="button" className="comparison-control" onClick={clear}>重置</button>
        <button type="button" className="comparison-control" onClick={close}>取消</button>
        <button type="submit" className="comparison-control comparison-filter-apply">应用</button>
      </footer>
    </form>
  </Dialog>;
}

function ChoiceGroup({ label, options, current = '', change }: {
  label: string; options: Record<string, string>; current?: string; change: (value: string) => void;
}) {
  const entries = [['', '不限'], ...Object.entries(options)];
  return <fieldset className="comparison-choice-group">
    <legend>{label}</legend>
    <div className="comparison-choices">
      {entries.map(([value, text]) => <label className="comparison-choice" key={value}>
        <input type="radio" name={'task-filter-' + label} checked={(current ?? '') === value} onChange={() => change(value)} />
        <span>{text}<Check size={13} aria-hidden="true" /></span>
      </label>)}
    </div>
  </fieldset>;
}

function FilterField({ label, options, current = '', change, wide, emptyLabel = '不限', selectRef }: {
  label: string; options: Record<string, string>; current?: string; change: (value: string) => void;
  wide?: boolean; emptyLabel?: string; selectRef?: RefObject<HTMLSelectElement | null>;
}) {
  return <label data-wide={wide || undefined}>{label}<select ref={selectRef} value={current} onChange={event => change(event.target.value)}>
    <option value="">{emptyLabel}</option>
    {current && !Object.hasOwn(options, current) && <option value={current}>{listLabels(current, options)}</option>}
    {Object.entries(options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
  </select></label>;
}

function TaskScope({ scope }: { scope: NonNullable<TaskListItem['scope']> }) {
  const rows = [['说明', scope.description], ['范围', scope.executionScope], ['完成标准', scope.completionCriteria]];
  return <dl className="comparison-task-scope">
    {rows.filter(([, value]) => value?.trim()).map(([label, value]) => <div key={label}>
      <dt>{label}</dt><dd>{value}</dd>
    </div>)}
  </dl>;
}
