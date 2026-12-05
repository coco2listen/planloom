import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { Calendar, ChartSpline, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, ClipboardCheck, Clock3, Info } from 'lucide-react';
import { BusinessDatePicker } from '../../../components/common/BusinessDatePicker';
import { Feedback } from '../../../components/common/Feedback';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../../../components/ui/collapsible';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { ToggleGroup } from 'radix-ui';
import { useLayoutEffect, useRef, useState } from 'react';
import { useGetDayPlan } from '../../dayplan/api/dayplan';
import { displayBusinessTime } from '../../../lib/business-time';
import { useGoalDetail, useListGoals } from '../../goal/api/goals';
import { useListActivityTags } from '../../schedule/api/schedule';
import { useServiceUnavailable } from '../../../app/service-health';
import { useStats } from '../api/stats';
import { statsDuration, shortStatsDate } from '../components/StatsDuration';
import { StatsBreakdown } from '../components/StatsBreakdown';
import { StatsTrend } from '../components/StatsTrend';
import { StatsMainChart, statsBucketLabel } from '../components/StatsMainChart';
import { statsDimensions, type StatsDimension, type StatsPeriod, type StatsSearch, type StatsVO } from '../types/stats';
import './stats.css';

const periods = [['DAY', '日'], ['WEEK', '周'], ['MONTH', '月']] as const;
const dimensionLabels: Record<StatsDimension, string> = { GOAL: '目标', PHASE: '阶段', ACTIVITY_TAG: '活动类别' };
const allScopeLabels: Record<StatsDimension, string> = { GOAL: '全部目标', PHASE: '全部阶段', ACTIVITY_TAG: '全部类别' };

function nextAnchor(period: StatsPeriod, anchor: string, interval: number) {
  const value = new Date(anchor + 'T12:00:00Z');
  if (period === 'MONTH') value.setUTCMonth(value.getUTCMonth() + interval, 1);
  else if (period === 'WEEK') value.setUTCDate(value.getUTCDate() - (value.getUTCDay() + 6) % 7 + interval * 7);
  else value.setUTCDate(value.getUTCDate() + interval);
  return value.toISOString().slice(0, 10);
}

function periodLabel(data: StatsVO) {
  const suffix = data.range.complete ? '' : '至今';
  const [year, month] = data.range.startDate.split('-');
  if (data.period === 'MONTH') return `${year}年${Number(month)}月${suffix}`;
  const local = (date: string) => shortStatsDate(date).replace('/', '月') + '日';
  if (data.period === 'WEEK') return `${local(data.range.startDate)}${suffix || `–${local(data.range.endDate)}`}`;
  const weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'short', timeZone: 'UTC' })
    .format(new Date(data.range.startDate + 'T12:00:00Z'));
  return `${local(data.range.startDate)} ${weekday}${suffix ? ` · ${suffix}` : ''}`;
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
  const empty = !!data && !data.measures.recordedSegmentCount && data.measures.plannedMinutes == null;
  const showBreakdown = !!data?.breakdown.items.length;
  const showTrend = data?.trend.points.some(point => point.actualSeconds != null || point.plannedMinutes != null);
  const period = search.period ?? 'MONTH';
  const dimension = search.dimension ?? 'GOAL';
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
    <h1 className="sr-only">统计</h1>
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
          <span className="stats-period-state" role="status">
            {reading ? <>读取中<span className="sr-only">，仍显示 {periodLabel(data)} 的统计</span></>
              : null}
          </span>
        </div>
        <div className="stats-filter-end">
          <ToggleGroup.Root type="single" role="radiogroup" className="stats-segmented stats-dimension"
            aria-label="统计维度" value={dimension} disabled={unavailable}
            onValueChange={value => {
              const next = statsDimensions.find(option => option === value);
              if (next) change({ dimension: next, filter: undefined });
            }}>
            {statsDimensions.map(option => <ToggleGroup.Item key={option} value={option}>
              按{dimensionLabels[option]}
            </ToggleGroup.Item>)}
          </ToggleGroup.Root>
          <ScopePicker data={data} disabled={unavailable || data.dimension !== dimension}
            change={filter => change({ filter })} />
          <StatsMethod data={data} zone={zone} />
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
      <StatsKpis data={data} showTime={!empty} />
      {empty ? <p className="panel stats-empty">所选范围本期没有正式计划或执行记录。</p>
        : <StatsMainChart data={data} zone={zone} />}
      {(showBreakdown || showTrend) && <div className="stats-analysis">
        {showBreakdown && <StatsBreakdown data={data} />}
        {showTrend && <StatsTrend data={data} />}
      </div>}
    </> : !readError && <div className="panel stats-loading" role="status">正在读取统计…</div>}
  </main>;
}

function StatsMethod({ data, zone }: { data: StatsVO; zone?: string }) {
  const byActivity = data.dimension === 'ACTIVITY_TAG';
  const dimensionLabel = dimensionLabels[data.dimension];
  const span = { DAY: '业务日', WEEK: '周', MONTH: '月' }[data.period];
  const hasFilter = data.filter.kind !== 'ALL';
  const { measures, peakBucket, trend } = data;
  const day = data.period === 'DAY';
  const peakDayBucket = day && zone && data.buckets.find(bucket => bucket.startAt === peakBucket?.startAt);
  const peakLabel = peakBucket && (peakDayBucket && zone
    ? statsBucketLabel(peakDayBucket, zone)
    : shortStatsDate(peakBucket.startDate));
  const trendPeakLabel = trend.peak && (data.period === 'MONTH'
    ? `${Number(trend.peak.startDate.slice(5, 7))}月`
    : shortStatsDate(trend.peak.startDate));
  return <Popover>
    <PopoverTrigger asChild><button type="button" className="stats-method-trigger"
      aria-label="统计口径" title="统计口径"><Info size={17} aria-hidden /></button></PopoverTrigger>
    <PopoverContent className="stats-method" aria-labelledby="stats-method-title" align="end">
      <h2 id="stats-method-title">统计口径</h2>
      <dl>
        {data.runningSegment && zone && <div>
          <dt>尚未计入的执行时段</dt>
          <dd>{displayBusinessTime(data.runningSegment.startedAt, zone)} 开始的计时仍在进行中，结束后按开始业务日期计入统计。</dd>
        </div>}
        <div><dt>预计时长</dt><dd>取各业务日最后有效正式版本，仅与计划内投入比较。</dd></div>
        <div><dt>确认完成任务</dt><dd>按正式任务的有效完成确认日期统计，撤销后扣除。
          {byActivity ? '活动类别按任务的当前活动标签筛选。' : `按任务当前所属的${dimensionLabel}筛选。`}</dd></div>
        <div><dt>平均时长</dt><dd>{data.period !== 'DAY' && '记录日均只计有投入记录的日期。'}
          跨周期均值只计已结束且有记录的{span}。{data.period === 'WEEK' && '每周从周一开始。'}</dd></div>
        <div><dt>分类投入</dt><dd>{byActivity
          ? '按计划项与计划外活动的活动标签统计。'
          : `按任务当前所属的${dimensionLabel}统计。`}
          {hasFilter && `指标和投入与预计按所选范围统计。分类投入仍显示全部${dimensionLabel}。`}</dd></div>
        {measures.recordedSegmentCount > 0 && <div><dt>当前范围</dt><dd>
          {day ? `有记录 ${data.recordedBucketCount} 个时段` : `有记录 ${measures.recordedDateCount} 天`}
          {peakBucket && `，最高 ${peakLabel} ${statsDuration(peakBucket.actualSeconds)}`}
          {measures.plannedActualShareBasisPoints != null
            && `，计划内占比 ${Math.round(measures.plannedActualShareBasisPoints / 100)}%`}。
        </dd></div>}
        {trend.peak && <div><dt>跨周期最高投入</dt>
          <dd>{trendPeakLabel} · {statsDuration(trend.peak.actualSeconds)}</dd></div>}
      </dl>
    </PopoverContent>
  </Popover>;
}

function ScopePicker({ data, change, disabled }: { data: StatsVO; change: (filter?: string) => void; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  function choose(filter?: string) {
    change(filter);
    setOpen(false);
  }
  const { dimension } = data;
  const all = allScopeLabels[dimension];
  const selected = data.filter.kind === 'OBJECT' ? data.filter.ref?.id ?? 'ALL' : data.filter.kind;
  const label = data.filter.ref?.name ?? (selected === 'UNASSIGNED' ? '未归属' : all);
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><button type="button" className="button-secondary stats-scope" aria-label="统计范围"
      aria-description={label} title={label} disabled={disabled}><span>{label}</span><ChevronDown size={14} aria-hidden /></button></PopoverTrigger>
    <PopoverContent align="end" className="stats-scope-options" aria-label="统计范围">
      <button type="button" aria-pressed={selected === 'ALL'} onClick={() => choose()}>{all}</button>
      {dimension !== 'ACTIVITY_TAG' && <button type="button" aria-pressed={selected === 'UNASSIGNED'}
        onClick={() => choose('UNASSIGNED')}>未归属</button>}
      {dimension === 'GOAL' && <GoalOptions change={choose} selected={selected} />}
      {open && dimension === 'PHASE' && <GoalOptions phases change={choose} selected={selected} />}
      {dimension === 'ACTIVITY_TAG' && <TagOptions change={choose} selected={selected} />}
    </PopoverContent>
  </Popover>;
}

function ScopeOptions({ choices, selected, change }: {
  choices: { id: string; name: string }[]; selected: string; change: (id: string) => void;
}) {
  return <>{choices.map(choice => <button type="button" key={choice.id} aria-pressed={choice.id === selected}
    onClick={() => change(choice.id)}>{choice.name}</button>)}</>;
}

function GoalOptions({ phases, selected, change }: {
  phases?: boolean; selected: string; change: (id: string) => void;
}) {
  const goals = useListGoals({ status: 'all', includeArchived: true });
  if (goals.error) return <Feedback error={goals.error} retry={() => void goals.refetch()} />;
  if (!goals.data) return <p className="stats-scope-status" role="status">正在读取目标…</p>;
  if (phases) return <>{goals.data.items.filter(goal => goal.phases.total > 0).map(goal =>
    <Collapsible key={goal.goalId}>
      <CollapsibleTrigger className="stats-phase-goal">
        {goal.name}<ChevronDown size={14} aria-hidden />
      </CollapsibleTrigger>
      <CollapsibleContent className="stats-phase-options">
        <PhaseOptions goalId={goal.goalId} selected={selected} change={change} />
      </CollapsibleContent>
    </Collapsible>)}</>;
  const choices = goals.data.items.map(goal => ({ id: goal.goalId, name: goal.name }));
  return <ScopeOptions choices={choices} selected={selected} change={change} />;
}

function PhaseOptions({ goalId, selected, change }: {
  goalId: string; selected: string; change: (id: string) => void;
}) {
  const goal = useGoalDetail(goalId);
  if (goal.error) return <Feedback error={goal.error} retry={() => void goal.refetch()} />;
  if (!goal.data) return <p className="stats-scope-status" role="status">正在读取阶段…</p>;
  const choices = goal.data.phases.map(phase => ({ id: phase.phaseId, name: phase.name }));
  return <ScopeOptions choices={choices} selected={selected} change={change} />;
}

function TagOptions({ selected, change }: { selected: string; change: (id: string) => void }) {
  const tags = useListActivityTags({ includeDisabled: true });
  const choices = tags.data?.data.data.items.map(tag => ({ id: tag.activityTagId, name: tag.name })) ?? [];
  return <ScopeOptions choices={choices} selected={selected} change={change} />;
}

function StatsKpis({ data, showTime }: { data: StatsVO; showTime: boolean }) {
  const m = data.measures;
  const recorded = m.recordedSegmentCount > 0;
  const delta = recorded ? m.plannedDeltaSeconds : null;
  const timeCards = [
    { label: '总实际投入', value: statsDuration(recorded ? m.totalActualSeconds : null), Icon: Clock3 },
    { label: '计划预计时长', value: statsDuration(m.plannedMinutes == null ? null : m.plannedMinutes * 60), Icon: Calendar,
      note: m.plannedMinutes == null ? '没有正式计划' : undefined },
    { label: '计划内实际投入', value: statsDuration(recorded ? m.plannedActualSeconds : null), Icon: CircleCheck,
      note: delta == null ? undefined : delta === 0 ? '与预计相同' : `比预计${delta < 0 ? '少' : '多'} ${statsDuration(Math.abs(delta))}` },
    { label: '计划外实际投入', value: statsDuration(recorded ? m.unplannedActualSeconds : null), Icon: ChartSpline },
  ];
  const cards = [...(showTime ? timeCards : []), {
    label: '确认完成任务', value: m.confirmedTaskCount == null ? '—' : `${m.confirmedTaskCount} 项`, Icon: ClipboardCheck,
  }];
  return <dl className="panel stats-kpis" aria-label={showTime ? '投入指标' : '完成指标'}>{cards.map(({ label, value, Icon, note }) =>
    <div key={label}><dt><Icon size={14} aria-hidden />{label}</dt><dd>{value}</dd>{note && <small>{note}</small>}</div>
  )}</dl>;
}
