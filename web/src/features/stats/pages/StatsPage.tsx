import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { Calendar, ChartSpline, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Clock3, TriangleAlert } from 'lucide-react';
import { BusinessDatePicker } from '../../../components/common/BusinessDatePicker';
import { Feedback } from '../../../components/common/Feedback';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { useLayoutEffect, useRef, useState } from 'react';
import { useGetDayPlan } from '../../dayplan/api/dayplan';
import { displayTime } from '../../dayplan/components/DayFrame';
import { useListGoals } from '../../goal/api/goals';
import { useListActivityTags } from '../../schedule/api/schedule';
import { useServiceUnavailable } from '../../settings/api/health';
import { useStats } from '../api/stats';
import { statsDuration, shortStatsDate } from '../components/StatsDuration';
import { StatsBreakdown } from '../components/StatsBreakdown';
import { StatsTrend } from '../components/StatsTrend';
import { StatsMainChart } from '../components/StatsMainChart';
import type { StatsPeriod, StatsSearch, StatsVO } from '../types/stats';
import './stats.css';

const periods = [['DAY', '日'], ['WEEK', '周'], ['MONTH', '月']] as const;
const dimensions = [['GOAL', '按目标'], ['ACTIVITY_TAG', '按活动类别']] as const;

function nextAnchor(period: StatsPeriod, anchor: string, interval: number) {
  const value = new Date(anchor + 'T12:00:00Z');
  if (period === 'MONTH') value.setUTCMonth(value.getUTCMonth() + interval, 1);
  else if (period === 'WEEK') value.setUTCDate(value.getUTCDate() - (value.getUTCDay() + 6) % 7 + interval * 7);
  else value.setUTCDate(value.getUTCDate() + interval);
  return value.toISOString().slice(0, 10);
}

function periodLabel(data: StatsVO) {
  const [year, month] = data.range.startDate.split('-');
  if (data.period === 'MONTH') return `${year}年${Number(month)}月`;
  const local = (date: string) => shortStatsDate(date).replace('/', '月') + '日';
  if (data.period === 'WEEK') return `${local(data.range.startDate)}–${local(data.range.endDate)}`;
  const weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'short', timeZone: 'UTC' })
    .format(new Date(data.range.startDate + 'T12:00:00Z'));
  return `${local(data.range.startDate)} ${weekday}`;
}

export function StatsPage() {
  const search = useSearch({ from: '/stats' });
  const navigate = useNavigate({ from: '/stats' });
  const stats = useStats(search);
  const result = stats.data;
  const coordinateDate = result?.period === 'DAY' ? result.range.startDate : result?.runningSegment?.businessDate;
  const businessDay = useGetDayPlan(coordinateDate ?? '', { enabled: !!coordinateDate });
  const queriedZone = businessDay.data?.day.zoneId;
  const [previousRead, setPreviousRead] = useState<{ data: StatsVO; zone?: string; time: number }>();
  const currentRead = result && (!coordinateDate || queriedZone)
    ? { data: result, zone: queriedZone, time: stats.dataUpdatedAt } : undefined;
  // 统计事实和时区都齐备后一起替换视图，等待读回时主图保留原来的数据和位置。
  if (currentRead && (previousRead?.data !== currentRead.data || previousRead.zone !== queriedZone || previousRead.time !== currentRead.time)) {
    setPreviousRead(currentRead);
  }
  const displayed = currentRead ?? previousRead;
  const data = displayed?.data;
  const zone = displayed?.zone;
  const zoneError = coordinateDate && !queriedZone ? businessDay.error : undefined;
  const readError = stats.error ?? zoneError;
  const reading = !currentRead && !readError;
  const unavailable = useServiceUnavailable();
  const period = search.period ?? 'MONTH';
  const anchor = search.anchor ?? data?.currentBusinessDate;
  const following = anchor && nextAnchor(period, anchor, 1);
  const selectedPeriod = useRef<HTMLButtonElement>(null);
  const retryTrigger = useRef<Element | null>(null);

  useLayoutEffect(() => {
    const trigger = retryTrigger.current;
    if (!trigger || trigger.isConnected) return;
    retryTrigger.current = null;
    if (document.activeElement === document.body) selectedPeriod.current?.focus({ preventScroll: true });
  }, [stats.error, zoneError]);

  function retry(read: () => Promise<unknown>) {
    retryTrigger.current = document.activeElement;
    void read();
  }

  function move(interval: number) {
    if (!data || unavailable) return;
    void navigate({ search: previous => {
      const date = nextAnchor(previous.period ?? 'MONTH', previous.anchor ?? data.currentBusinessDate, interval);
      return date > data.currentBusinessDate ? previous : { ...previous, anchor: date };
    }, replace: true });
  }

  function change(patch: StatsSearch) {
    void navigate({ search: previous => ({ ...previous, ...patch }), replace: true });
  }

  return <main className="page-frame stats-page">
    <h1 className="page-title">统计</h1>
    <section className="panel stats-filters" aria-label="统计筛选">
      <div className="stats-segmented" aria-label="周期">{periods.map(([option, label]) => <button key={option}
        ref={period === option ? selectedPeriod : null} type="button" disabled={unavailable} aria-pressed={period === option}
        onClick={() => change({ period: option })}>{label}</button>)}</div>
      {data && anchor && <>
        <div className="stats-date-controls">
          <button type="button" className="stats-period-arrow" aria-label="上一个周期" disabled={unavailable}
            onClick={() => move(-1)}><ChevronLeft size={16} aria-hidden /></button>
          <BusinessDatePicker label="日期" value={anchor} iconOnly
            triggerText={periodLabel(data)} today={data.currentBusinessDate} latest={data.currentBusinessDate} disabled={unavailable}
            onChange={anchor => change({ anchor })} />
          <button type="button" className="stats-period-arrow" aria-label="下一个周期"
            disabled={unavailable} aria-disabled={!!following && following > data.currentBusinessDate}
            onClick={() => move(1)}><ChevronRight size={16} aria-hidden /></button>
          <button type="button" className="stats-today" disabled={unavailable}
            onClick={() => change({ anchor: undefined })}>今天</button>
          <small className="stats-period-state" role="status" data-complete={!reading && data.range.complete}>
            {reading ? <>读取中<span className="sr-only">，仍显示 {periodLabel(data)} 的统计</span></>
              : data.range.complete ? '已结束' : '不完整'}
          </small>
        </div>
        <div className="stats-filter-end">
          <div className="stats-segmented stats-dimension" aria-label="统计维度">{dimensions.map(([dimension, label]) =>
            <button type="button" key={dimension} aria-pressed={(search.dimension ?? 'GOAL') === dimension}
              disabled={unavailable} onClick={() => change({ dimension, filter: undefined })}>{label}</button>)}</div>
          <ScopePicker data={data} disabled={unavailable || data.dimension !== (search.dimension ?? 'GOAL')}
            change={filter => change({ filter })} />
        </div>
      </>}
    </section>
    <ConnectionReadStatus time={displayed?.time ?? 0} />
    {stats.error && <Feedback error={stats.error} retry={() => retry(() => stats.refetch({ cancelRefetch: false }))}>
      {data && '统计可能已过期，正在显示上次读取的数据。'}
    </Feedback>}
    {zoneError && <Feedback error={zoneError} retry={() => retry(() => businessDay.refetch({ cancelRefetch: false }))}>
      无法读取该业务日的时区。{data && '正在显示上次读取的统计。'}
    </Feedback>}
    {data ? <>
      <StatsKpis data={data} />
      {data.runningSegment && zone && <p className="stats-timer"><TriangleAlert size={16} aria-hidden />
        有尚未计入的执行时段：{shortStatsDate(data.runningSegment.businessDate).replace('/', '月')}日 {displayTime(data.runningSegment.startedAt, zone)}
        {' '}开始的计时仍在进行中，结束后按开始业务日期计入统计。
      </p>}
      <StatsMainChart data={data} zone={zone} />
      <div className="stats-analysis"><StatsBreakdown data={data} /><StatsTrend data={data} /></div>
    </> : !readError && <div className="panel stats-loading" role="status">正在读取统计…</div>}
  </main>;
}

function ScopePicker({ data, change, disabled }: { data: StatsVO; change: (filter?: string) => void; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  function choose(filter?: string) {
    change(filter);
    setOpen(false);
  }
  const goal = data.dimension === 'GOAL';
  const all = goal ? '全部目标' : '全部类别';
  const selected = data.filter.kind === 'OBJECT' ? data.filter.ref?.id ?? 'ALL' : data.filter.kind;
  const label = data.filter.ref?.name ?? (selected === 'UNASSIGNED' ? '未归属' : all);
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><button type="button" className="button-secondary stats-scope" aria-label="统计范围"
      aria-description={label} title={label} disabled={disabled}><span>{label}</span><ChevronDown size={14} aria-hidden /></button></PopoverTrigger>
    <PopoverContent align="end" className="stats-scope-options" aria-label="统计范围">
      <button type="button" aria-pressed={selected === 'ALL'} onClick={() => choose()}>{all}</button>
      {goal ? <>
        <button type="button" aria-pressed={selected === 'UNASSIGNED'} onClick={() => choose('UNASSIGNED')}>未归属</button>
        <GoalOptions breakdown={data.breakdown} change={choose} selected={selected} />
      </> : <TagOptions change={choose} selected={selected} />}
    </PopoverContent>
  </Popover>;
}

function ScopeOptions({ choices, selected, change }: {
  choices: { id: string; name: string }[]; selected: string; change: (id: string) => void;
}) {
  return <>{choices.map(choice => <button type="button" key={choice.id} aria-pressed={choice.id === selected}
    onClick={() => change(choice.id)}>{choice.name}</button>)}</>;
}

function GoalOptions({ breakdown, selected, change }: {
  breakdown: StatsVO['breakdown']; selected: string; change: (id: string) => void;
}) {
  const goals = useListGoals({ status: 'all', includeArchived: true });
  const historical = breakdown.items.flatMap(({ category: { ref } }) =>
    ref?.deleted && ref.name ? [{ id: ref.id, name: ref.name + '（已删除）' }] : []);
  const historicalIds = new Set(historical.map(goal => goal.id));
  const choices = goals.data?.items.filter(goal => !historicalIds.has(goal.goalId))
    .map(goal => ({ id: goal.goalId, name: goal.name })) ?? [];
  return <ScopeOptions choices={[...choices, ...historical]} selected={selected} change={change} />;
}

function TagOptions({ selected, change }: { selected: string; change: (id: string) => void }) {
  const tags = useListActivityTags({ includeDisabled: true });
  const choices = tags.data?.data.data.items.map(tag => ({ id: tag.activityTagId, name: tag.name })) ?? [];
  return <ScopeOptions choices={choices} selected={selected} change={change} />;
}

function StatsKpis({ data }: { data: StatsVO }) {
  const m = data.measures;
  const delta = m.plannedDeltaSeconds;
  const cards = [
    { label: '总实际投入', value: m.totalActualSeconds, Icon: Clock3 },
    { label: '计划预计时长', value: m.plannedMinutes == null ? null : m.plannedMinutes * 60, Icon: Calendar,
      note: m.plannedMinutes == null ? '没有正式计划' : undefined },
    { label: '计划内实际投入', value: m.plannedActualSeconds, Icon: CircleCheck,
      note: delta == null ? undefined : delta === 0 ? '与预计相同' : `比预计${delta < 0 ? '少' : '多'} ${statsDuration(Math.abs(delta))}` },
    { label: '计划外实际投入', value: m.unplannedActualSeconds, Icon: ChartSpline },
  ];
  return <dl className="panel stats-kpis" aria-label="统计口径">{cards.map(({ label, value, Icon, note }) =>
    <div key={label}><dt><Icon size={14} aria-hidden />{label}</dt><dd>{statsDuration(value)}</dd>{note && <small>{note}</small>}</div>
  )}</dl>;
}
