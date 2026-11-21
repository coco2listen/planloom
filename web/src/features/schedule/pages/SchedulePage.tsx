import { CircleCheck, CircleX, Clock, Ellipsis, TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '../../../components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { useMutation } from '@tanstack/react-query';
import {
  schedulePageQueryKey, scheduleVersionsQueryKey, updateScheduleSettings,
  useGetSchedulePage, useGetScheduleVersion, useListScheduleVersions,
} from '../api/schedule';
import type { ActivityTagVO, EffectiveScheduleDayVO, ScheduleExceptionSummaryVO, ScheduleSettingsVO, UpdateScheduleSettingsDTO, WeekTemplateVO } from '../types/schedule';
import { queryClient } from '../../../app/providers';
import { BusinessDatePicker } from '../../../components/common/BusinessDatePicker';
import { Dialog } from '../../../components/common/Dialog';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { Feedback } from '../../../components/common/Feedback';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { Route } from '../../../routes/schedule';
import { useGetHealth } from '../../settings/api/health';
import { useGetBusinessDaySettings } from '../../settings/api/settings';
import { RepetitionFields, useRepetitionFields } from '../../repetition/components/RepetitionFields';
import { ExceptionEditor } from '../components/ExceptionEditor';
import { TagManager } from '../components/TagManager';
import { WeekEditor } from '../components/WeekEditor';
import { PreferenceFields, usePreferenceFields } from '../components/PreferenceFields';
import { duration, shiftDate, tagColor, weekdayOf, weekdays } from '../components/schedulePresentation';
import './SchedulePage.css';

type Panel = 'repetition' | 'week' | 'tags' | 'history' | 'preferences' | 'exception-date';

type PartialSave = { weekEffectiveFrom?: string; preferences: boolean };

export function SchedulePage() {
  const { date, editException } = Route.useSearch();
  const navigate = Route.useNavigate();
  const schedule = useGetSchedulePage(date ? { date } : undefined, 15000);
  const clock = useGetBusinessDaySettings({ refetchInterval: 5000 });
  const health = useGetHealth();
  const [panel, setPanel] = useState<Panel>();
  const [saved, setSaved] = useState(false);
  const [partial, setPartial] = useState<PartialSave>();
  const [savingRepetition, setSavingRepetition] = useState(false);
  const repetition = useRepetitionFields(readLatest);
  const data = schedule.data?.data.data;
  const suspended = health.isError || schedule.isError;
  const boundaries = clock.data?.data.data;
  const selected = data?.selectedDay;
  const current = boundaries?.currentBusinessDay.businessDate;
  const next = boundaries?.nextBusinessDay.businessDate;
  const upcoming = data?.exceptions.upcoming.find((entry) => entry.businessDate === selected?.businessDate);
  const eligible = Boolean(selected && current && selected.businessDate >= current);
  const isException = selected?.source === 'EXCEPTION';
  const createAllowed = data?.allowedActions.includes('CREATE_EXCEPTION');
  const editAllowed = Boolean(eligible && (upcoming?.editable || (!isException && createAllowed)));
  const canOpenWeek = data?.allowedActions.includes('SAVE_WEEK_TEMPLATE');
  const canOpenExample = Boolean(data && !data.configured && data.exampleTemplate);
  const savedWeek = partial?.weekEffectiveFrom
    && (data?.pendingVersion ?? data?.currentVersion)?.effectiveFromDate === partial.weekEffectiveFrom
    ? data?.template ?? undefined : undefined;
  const effectiveVersionId = savedWeek && selected?.source === 'WEEK_TEMPLATE' ? selected.templateVersionId : null;
  const effectiveVersion = useGetScheduleVersion(effectiveVersionId ?? '', !!effectiveVersionId && effectiveVersionId !== savedWeek?.versionId);
  const effectiveWeek = effectiveVersionId === savedWeek?.versionId ? savedWeek : effectiveVersion.data?.data.data;
  const weekBlocked = data?.blockedActions.find((entry) => entry.action === 'SAVE_WEEK_TEMPLATE');
  const exceptionBlocked = data?.blockedActions.find((entry) => entry.action === 'CREATE_EXCEPTION');

  function selectDate(nextDate?: string, exception?: boolean) {
    setSaved(false);
    void navigate({ search: { date: nextDate, editException: exception || undefined } });
  }
  function openPanel(nextPanel: Panel) {
    setSaved(false);
    if ((nextPanel === 'week' || nextPanel === 'repetition') && data) {
      repetition.reset(data.repetitionSettings);
    }
    setPanel(nextPanel);
  }
  async function reload() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: schedulePageQueryKey() }),
      queryClient.invalidateQueries({ queryKey: scheduleVersionsQueryKey() }),
    ]);
  }
  function readLatest() {
    return schedule.refetch({ throwOnError: true, cancelRefetch: false });
  }
  function savedAndClose() {
    setPanel(undefined);
    setSaved(true);
  }

  const repetitionBusy = savingRepetition || repetition.recovery.reading;
  const repetitionDisabled = suspended || repetitionBusy;
  const repetitionBlocked = repetitionDisabled || repetition.recovery.required || !!repetition.conflict;

  async function saveRepetition() {
    if (repetitionBlocked) return;
    if (!repetition.retry && repetition.changed.length === 0) {
      setPartial(undefined);
      setPanel(undefined);
      return;
    }
    setSavingRepetition(true);
    try {
      if (!repetition.retry && !await repetition.form.trigger()) return;
      try {
        await repetition.mutation.mutateAsync(repetition.retry ?? repetition.payload());
      } catch {
        await reload();
        return;
      }
      await reload();
      setPartial(undefined);
      savedAndClose();
    } finally {
      setSavingRepetition(false);
    }
  }

  const repetitionRecovery = <>
    <Feedback error={repetition.mutation.error} />
    <Feedback error={repetition.recovery.error} />
    {repetition.recovery.required && <button className="button-secondary" disabled={repetitionBusy}
      onClick={() => void repetition.recovery.read()}>读回复习默认间隔</button>}
    {repetition.conflict && data && <button className="button-secondary" disabled={repetitionDisabled}
      onClick={() => repetition.rebase(data.repetitionSettings)}>采用最新间隔作为编辑依据</button>}
  </>;

  return <main className="page-frame schedule-frame stack" data-partial-save={!!partial || undefined}>
    <div className="row between schedule-header">
      <h1 className="page-title">作息</h1>
      <Popover open={panel === 'history'} onOpenChange={(open) => open ? openPanel('history') : setPanel(undefined)}>
        <PopoverTrigger asChild>
          <button className="button-secondary schedule-history-trigger">配置历史</button>
        </PopoverTrigger>
        <PopoverContent aria-label="配置历史" align="end" className="schedule-history stack">
          <ScheduleHistory close={() => setPanel(undefined)} />
        </PopoverContent>
      </Popover>
    </div>
    <ConnectionReadStatus time={schedule.dataUpdatedAt} />
    {schedule.isPending && <ScheduleLoading />}
    <Feedback error={schedule.error} retry={schedule.isError ? () => void schedule.refetch() : undefined} />
    {suspended && data && <Feedback>保留上次读取的作息。编辑与保存暂停，连接恢复后会重新读取。</Feedback>}
    {data && selected && <>
      <section className="schedule-banner row between">
        <div className="row">
          {data.currentVersion && <CircleCheck size={16} aria-hidden="true" />}
          <span>{data.currentVersion ? `当前作息自 ${data.currentVersion.effectiveFromDate} 起生效` : '未配置'}</span>
          <span className="schedule-boundary">业务日 {data.dayBoundary.localTime}–次日 {data.dayBoundary.localTime}</span>
          {data.pendingVersion && !partial && <span className="muted">{data.pendingVersion.effectiveFromDate} 起有待生效版本</span>}
        </div>
        {suspended ? <span className="schedule-caption">上次读取</span>
          : partial ? <span role="status" className="schedule-partial-badge">部分未保存</span>
          : (saved || data.configured) && <span role="status" className="row schedule-saved"><CircleCheck size={14} aria-hidden="true" />已保存</span>}
      </section>
      {partial && <section className="schedule-partial stack" aria-label="设置保存结果">
        <div className="row between schedule-partial-heading">
          <p className="row"><TriangleAlert size={16} aria-hidden="true" />{isUncertainWrite(repetition.mutation.error) ? '复习默认间隔结果待核实，其余修改已保存。' : '部分修改未保存：复习默认间隔保存失败，其余修改已保存。'}</p>
          <div className="row">
            <button className="button-secondary" disabled={repetitionBlocked} onClick={() => void saveRepetition()}>重试未保存的修改</button>
            <button className="button-secondary schedule-partial-discard" disabled={repetitionBusy || !!repetition.retry}
              onClick={() => { repetition.reset(data.repetitionSettings); setPartial(undefined); }}>放弃未保存的修改</button>
          </div>
        </div>
        <ul className="schedule-partial-results">
          {partial.weekEffectiveFrom && <li><CircleCheck size={14} aria-hidden="true" /><strong>周模板</strong><span>已保存，自 {partial.weekEffectiveFrom} 起生效</span></li>}
          {partial.preferences && <li><CircleCheck size={14} aria-hidden="true" /><strong>专注与休息</strong><span>已保存</span></li>}
          <li className="schedule-partial-failed"><CircleX size={14} aria-hidden="true" /><strong>复习默认间隔</strong><span>{isUncertainWrite(repetition.mutation.error) ? '结果待核实' : '保存失败，修改保留为未保存'}</span></li>
        </ul>
        <p className="schedule-caption schedule-partial-note">重试只提交保存失败的对象，已保存的修改不会重复提交。</p>
      </section>}
      {!data.configured && <Feedback>保存周模板前，草稿无法发布，Plan Tomorrow 不会生成具体排程。</Feedback>}
      <div className="schedule-grid">
        <div className="stack">
          <section className="panel stack schedule-week">
            <div className="row between">
              <h2 className="section-title">{data.configured || savedWeek ? '周模板' : '周模板（示例）'}</h2>
              {!partial && (canOpenWeek || canOpenExample || weekBlocked || !data.configured) && <button className={data.configured ? "button-secondary" : "button-primary"}
                onClick={() => openPanel('week')} disabled={suspended || !next || (!canOpenWeek && !canOpenExample && !!weekBlocked)}>编辑周模板</button>}
            </div>
            <div className="schedule-weekdays">
              {weekdays.map((weekday, index) => <button key={weekday}
                className="button-secondary"
                aria-pressed={weekdayOf(selected.businessDate) === index + 1}
                onClick={() => selectDate(shiftDate(selected.businessDate, index + 1 - weekdayOf(selected.businessDate)))}>{weekday}</button>)}
            </div>
            {data.exampleUnavailableReason && <Feedback>{data.exampleUnavailableReason}</Feedback>}
            <EffectiveDay day={selected} zone={data.dayBoundary.timezone} savedWeek={savedWeek} effectiveWeek={effectiveWeek} />
          </section>
          <section className="panel stack schedule-exceptions">
            <div className="row between">
              <div>
                <h2 className="section-title">作息例外</h2>
                <p className="schedule-caption">整日替换周模板，只影响该业务日期；只能编辑今天及未来日期。</p>
              </div>
              {(editAllowed || (eligible && exceptionBlocked)) && <button className="button-secondary" disabled={suspended || !editAllowed}
                aria-label={isException ? '编辑作息例外' : '新建作息例外'}
                onClick={() => isException ? selectDate(selected.businessDate, true) : openPanel('exception-date')}>{isException ? '编辑例外' : '新建例外'}</button>}
            </div>
            {exceptionBlocked && <p className="muted">保存周模板后可以新建作息例外。</p>}
            {data.exceptions.upcoming.length > 0 && <section className="schedule-exception-group">
              <h3 className="schedule-caption">接下来</h3>
              {data.exceptions.upcoming.map((entry) => <ExceptionRow key={entry.exceptionId} entry={entry} current={current}
                action={<button className="schedule-text-button" disabled={suspended || !entry.editable}
                  onClick={() => selectDate(entry.businessDate, true)} aria-label={`编辑 ${entry.businessDate} 作息例外`}><Ellipsis size={16} aria-hidden="true" /></button>} />)}
            </section>}
            {data.exceptions.expired.length > 0 && <section className="schedule-exception-group schedule-expired">
              <h3 className="schedule-caption" aria-label="过去的作息例外">已过期</h3>
              {data.exceptions.expired.map((entry) => <ExceptionRow key={entry.exceptionId} entry={entry} expired
                action={<button className="schedule-text-button" onClick={() => selectDate(entry.businessDate)} aria-label="查看有效作息">只读</button>} />)}
            </section>}
          </section>
          <section className="schedule-tag-summary row between">
            <h2 className="section-title">活动标签</h2>
            <button className="button-secondary" disabled={suspended} onClick={() => openPanel('tags')}>管理标签</button>
          </section>
        </div>
        <aside className="stack sticky-sidebar">
          <section className="panel stack schedule-budget">
            <h2 className="section-title">可分配预算</h2>
            <BusinessDatePicker label="业务日期" value={selected.businessDate} today={current}
              onChange={selectDate} fullWidth />
            <div className="row between schedule-caption">
              <span>{weekdays[weekdayOf(selected.businessDate) - 1]}{selected.businessDate === current ? ' · 今天' : ''}</span>
              {selected.businessDate !== current && <button type="button" className="schedule-text-button" onClick={() => selectDate()}>回到今天</button>}
            </div>
            {selected.budget.allocatableMinutes === null ? <div className="schedule-budget-total">
              <p>—（尚未配置）</p>
            </div> : <>
              <div className="row between schedule-budget-total">
                <span>任务类可分配</span><strong>{selected.budget.allocatableMinutes === 0 ? '0 分钟' : duration(selected.budget.allocatableMinutes)}</strong>
              </div>
              <BudgetByTag day={selected} tags={data.activityTags} />
            </>}
            <div className="schedule-budget-foot schedule-caption">
              {selected.budget.fixedOccupiedMinutes > 0 && <p>已排除固定占用 {duration(selected.budget.fixedOccupiedMinutes, '分')}。</p>}
              <p>生活类时段不可分配。</p>
            </div>
          </section>
          {partial ? <>
            <section className="panel stack schedule-preferences">
              <h2 className="section-title">专注与休息</h2>
              <p className="schedule-caption">只适用于任务类计划项。</p>
              <dl className="schedule-partial-preferences schedule-caption">
                <div className="row between"><dt>默认专注时长</dt><dd>{data.settings.focusMinutes} 分钟</dd></div>
                <div className="row between"><dt>默认休息时长</dt><dd>{data.settings.restMinutes} 分钟</dd></div>
              </dl>
              <p className="schedule-caption">单块调整即修改计划项时段；相邻任务类计划项间隔小于休息时长时报告「缺少必要休息」。</p>
            </section>
            <section className="panel stack">
              <RepetitionFields editor={repetition} disabled={repetitionDisabled || !!repetition.retry} />
              {repetitionRecovery}
            </section>
            <section className="panel stack schedule-preferences">
              <h2 className="section-title">研究建议</h2>
              <p className="schedule-caption">允许 AI 参考研究建议：{data.settings.researchAdviceEnabled ? '已开启' : '已关闭'}</p>
            </section>
          </> : <section className="panel stack schedule-preferences">
            <div className="row between"><h2 className="section-title">规划偏好</h2>
              <button className="button-secondary schedule-history-trigger" aria-label="编辑规划偏好" disabled={suspended || !!partial} onClick={() => openPanel('preferences')}>编辑偏好</button></div>
            <div className="schedule-caption">
              <p>专注 {data.settings.focusMinutes} 分钟 · 休息 {data.settings.restMinutes} 分钟</p>
              <p><button className="schedule-text-button schedule-repetition-trigger" aria-label="编辑复习默认间隔"
                disabled={suspended} onClick={() => openPanel('repetition')}>复习间隔 {[
                data.repetitionSettings.round1Days, data.repetitionSettings.round2Days, data.repetitionSettings.round3Days,
                data.repetitionSettings.round4Days, data.repetitionSettings.round5Days,
              ].join('、')} 天</button> · 研究建议{data.settings.researchAdviceEnabled ? '已开启' : '已关闭'}</p>
            </div>
          </section>}
        </aside>
      </div>
      {panel === 'week' && next && <WeekEditor page={data} nextDate={next} close={() => setPanel(undefined)}
        reload={reload} readLatest={readLatest} suspended={suspended} saved={savedAndClose} repetition={repetition}
        partiallySaved={(result) => { setPartial(result); setPanel(undefined); }} />}
      {panel === 'repetition' && <Dialog title="编辑复习默认间隔" close={() => setPanel(undefined)} busy={repetitionBusy}>
        <RepetitionFields editor={repetition} disabled={repetitionDisabled || !!repetition.retry} />
        {repetitionRecovery}
        <div className="row justify-end">
          <Button variant="outline" disabled={repetitionBusy} onClick={() => setPanel(undefined)}>取消</Button>
          <Button disabled={repetitionBlocked || !repetition.changed.length} onClick={() => void saveRepetition()}>
            {repetition.retry ? '按原请求重试' : '保存复习默认间隔'}
          </Button>
        </div>
      </Dialog>}
      {panel === 'tags' && <TagManager close={() => setPanel(undefined)} reload={reload} suspended={suspended}
        openWeek={partial ? undefined : () => openPanel('week')} openException={(target) => { setPanel(undefined); selectDate(target, true); }} />}
      {panel === 'preferences' && <Preferences value={data.settings} close={() => setPanel(undefined)} saved={savedAndClose} reload={reload} readLatest={readLatest} suspended={suspended} />}
      {panel === 'exception-date' && current && <ExceptionDatePicker
        initial={selected.businessDate} current={current} suspended={suspended} close={() => setPanel(undefined)}
        open={(date) => { setPanel(undefined); selectDate(date, true); }} />}
      {editException && selected.businessDate === date && editAllowed && <ExceptionEditor
        key={selected.businessDate} day={selected} zone={data.dayBoundary.timezone} existing={upcoming} tags={data.activityTags}
        close={() => selectDate(selected.businessDate)} reload={reload} readLatest={readLatest} suspended={suspended} />}
    </>}
  </main>;
}

function BudgetByTag({ day, tags }: { day: EffectiveScheduleDayVO; tags: ActivityTagVO[] }) {
  const minutes = new Map(day.budget.byTag.map((entry) => [entry.activityTag.activityTagId, entry.minutes]));
  const taskIds = new Set(day.slots.filter((slot) => slot.activityTag.category === 'TASK')
    .map(({ activityTag }) => activityTag.activityTagId));
  return <dl className="schedule-budget-breakdown">
    {tags.filter((tag) => minutes.has(tag.activityTagId) || (day.budget.allocatableMinutes === 0 && taskIds.has(tag.activityTagId))).map((tag) => {
      const total = minutes.get(tag.activityTagId) ?? 0;
      return <div key={tag.activityTagId}>
        <dt><span aria-hidden="true" style={{ background: tagColor(tag, true) }} />{tag.name}</dt>
        <dd>{total > 0 ? duration(total, '分') : '0 分钟'}</dd>
      </div>;
    })}
  </dl>;
}

function ScheduleLoading() {
  return <div className="schedule-grid" aria-busy="true">
    <p className="sr-only" role="status">正在读取作息…</p>
    <div className="stack">
      <section className="panel stack"><h2 className="section-title">周模板</h2><div className="schedule-placeholder" /></section>
      <section className="panel stack"><h2 className="section-title">作息例外</h2><div className="schedule-placeholder" /></section>
    </div>
    <div className="stack">
      <section className="panel stack"><h2 className="section-title">可分配预算</h2><div className="schedule-placeholder" /></section>
      <section className="panel stack"><h2 className="section-title">规划偏好</h2><div className="schedule-placeholder" /></section>
    </div>
  </div>;
}

function ExceptionDatePicker({ initial, current, close, open, suspended }: {
  initial: string; current: string; suspended: boolean; close: () => void; open: (date: string) => void;
}) {
  const [date, setDate] = useState(initial);
  const [dateValid, setDateValid] = useState(true);
  return <Dialog title="新建作息例外" close={close}>
    <p>选择今天或将来的业务日期。可以复制该日有效作息后修改；已有例外时，继续编辑原例外。</p>
    <span>业务日期</span>
    <BusinessDatePicker label="业务日期" value={date} today={current} onChange={setDate} onValidityChange={setDateValid} fullWidth />
    <p className="muted">新建的例外只影响该业务日期；保存后立即生效。</p>
    <div className="row justify-end">
      <Button variant="outline" onClick={close}>取消</Button>
      <Button disabled={suspended || !dateValid || date < current} onClick={() => open(date)}>继续</Button>
    </div>
  </Dialog>;
}

function ExceptionRow({ entry, current, expired, action }: {
  entry: ScheduleExceptionSummaryVO; current?: string; expired?: boolean; action: ReactNode;
}) {
  const date = entry.businessDate;
  const days = current ? Math.round((Date.parse(date) - Date.parse(current)) / 86_400_000) : 0;
  const relative = expired ? '已过期' : days === 0 ? '今天' : days + ' 天后';
  const changed = entry.changedSlotSummary;
  const [, month, day] = date.split('-').map(Number);
  return <div className="schedule-exception-row">
    <div>
      <strong>{month}月{day}日</strong>
      <p className="schedule-caption">{weekdays[weekdayOf(date) - 1]} · {relative}</p>
    </div>
    <div>
      <p>{changed.length ? changed.join('、') : '与周模板一致'}</p>
      <p className="schedule-caption">{expired ? '已过期的例外保留在配置历史中，只按当时配置解释'
        : `覆盖 ${changed.length} 个时段，其余同周模板`}</p>
    </div>
    {action}
  </div>;
}

function EffectiveDay({ day, zone, savedWeek, effectiveWeek }: {
  day: EffectiveScheduleDayVO; zone: string; savedWeek?: WeekTemplateVO; effectiveWeek?: WeekTemplateVO;
}) {
  const start = Date.parse(day.startAt);
  const end = Date.parse(day.endAt);
  const interval = end - start;
  const hour = 3_600_000;
  const ticks = [start];
  for (let instant = start + 4 * hour; instant <= end - hour; instant += 4 * hour) ticks.push(instant);
  ticks.push(end);
  const time = new Intl.DateTimeFormat('zh-CN', { timeZone: zone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' });
  const weekDay = weekdayOf(day.businessDate);
  const templateSlots = savedWeek?.slots.filter(slot => slot.weekday === weekDay);
  const firstSlot = day.slots[0];
  const boundary = time.format(start);
  const previousWeekDay = ((weekDay + 5) % 7) + 1;
  const continued = firstSlot && effectiveWeek?.slots.find(slot => slot.weekday === previousWeekDay
    && slot.crossesMidnight && slot.end > boundary && slot.end === firstSlot.endLocal.slice(11, 16)
    && slot.activityTag.activityTagId === firstSlot.activityTag.activityTagId && slot.activityName === firstSlot.activityName);
  const coverage = <>
    <span><CircleCheck size={14} aria-hidden="true" />
      {day.slots.length ? `已完整覆盖 ${boundary}–次日 ${time.format(end)} · 无缺口或重叠` : '周模板无缺口或重叠'}
    </span>
    <span>{templateSlots?.length ?? day.slots.length} 个时段</span>
  </>;
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: zone, dateStyle: 'short' });
  return <section className="schedule-effective stack">
    <div className="row between">
      <div className="row"><h3>有效作息</h3>
        <span className="schedule-caption">{weekdays[weekDay - 1]} · {time.format(start)}–次日 {time.format(end)}
          {day.source === 'EXCEPTION' && ' · 作息例外'}</span>
      </div>
      {day.slots.some(slot => slot.fixedOccupied) && <span className="schedule-caption row schedule-fixed-legend"><span className="schedule-fixed-key" />固定占用</span>}
    </div>
    {day.slots.length ? <>
      <div className="schedule-strip" aria-label="有效作息色带">
        {day.slots.map((slot, index) => {
          const slotStart = Date.parse(slot.timeRange.startAt);
          const slotEnd = Date.parse(slot.timeRange.endAt);
          return <span key={index} className={slot.fixedOccupied ? 'schedule-fixed' : undefined}
            data-compact={(slotEnd - slotStart) < 45 * 60_000 || undefined}
            style={{ left: (slotStart - start) / interval * 100 + '%', width: (slotEnd - slotStart) / interval * 100 + '%',
              backgroundColor: tagColor(slot.activityTag) }}
            title={slot.activityName ?? slot.activityTag.name}>{slot.activityTag.name}</span>;
        })}
      </div>
      <ol className="schedule-time-axis schedule-caption" data-regular-day={interval === 24 * hour || undefined} aria-label="作息色带时刻">
        {ticks.map((instant, index) => {
          const nextDay = index > 0 && index < ticks.length - 1 && date.format(instant) !== date.format(ticks[index - 1]);
          return <li key={instant} style={{ left: (instant - start) / interval * 100 + '%' }}>
            {time.format(instant)}{nextDay && ' 次日'}
          </li>;
        })}
      </ol>
      {!templateSlots && <details>
        <summary className="schedule-coverage">{coverage}</summary>
        <table className="schedule-table">
          <thead><tr><th>时段</th><th>活动标签</th><th>具体名称</th><th>固定占用</th></tr></thead>
          <tbody>{day.slots.map((slot, index) => <tr key={index}>
            <td>{slot.startLocal.slice(11, 16)} – {slot.endLocal.slice(11, 16)}</td>
            <td><span className="tag-chip" style={{ background: tagColor(slot.activityTag) }}>{slot.activityTag.name}</span></td>
            <td>{slot.activityName ?? '—'}</td><td>{slot.fixedOccupied ? '固定' : slot.allocatable ? '可分配' : '不可分配'}</td>
          </tr>)}</tbody>
        </table>
      </details>}
    </> : <Feedback>{savedWeek ? '这一天尚未配置有效作息。' : '这一天尚未配置有效作息。可以从示例周模板开始。'}</Feedback>}
    {templateSlots && <>
      <p className="schedule-caption">
        {continued && `开头 ${boundary}–${continued.end} 的${continued.activityTag.name}承接${weekdays[previousWeekDay - 1]} ${continued.start}–${continued.end}；`}
        跨日时段按业务日 {boundary} 切分归属。
      </p>
      <table className="schedule-table schedule-saved-week" aria-label="已保存的周模板时段">
        <thead><tr><th>时段</th><th>活动标签</th><th>具体名称</th><th>固定占用</th></tr></thead>
        <tbody>{templateSlots.map(slot => <tr key={slot.start}>
          <td><span><Clock size={16} aria-hidden="true" />{slot.start} – {slot.crossesMidnight && '次日 '}{slot.end}</span></td>
          <td><span><span className="schedule-saved-tag-dot" aria-hidden="true" style={{ background: tagColor(slot.activityTag, true) }} />
            {slot.activityTag.name}</span></td>
          <td><span>{slot.activityName ?? '—'}</span></td>
          <td>{slot.fixedOccupied ? '固定' : slot.allocatable ? '可分配' : <span className="schedule-caption">不可分配</span>}</td>
        </tr>)}</tbody>
      </table>
      <p className="schedule-coverage schedule-caption">{coverage}</p>
    </>}
  </section>;
}

function ScheduleHistory({ close }: { close: () => void }) {
  const [before, setBefore] = useState<string>();
  const history = useListScheduleVersions(before ? { before } : undefined);
  const [selected, setSelected] = useState<string>();
  const version = useGetScheduleVersion(selected ?? '', !!selected);
  const data = history.data?.data.data;
  return <>
    <h2 className="section-title">配置历史</h2>
    <p className="schedule-caption">作息配置的生效版本。历史业务日按当时的有效作息解释。</p>
    <Feedback error={history.error ?? version.error} />
    {!selected && <div className="stack">
      {data?.items.map((item) => <button className="button-secondary justify-between" key={item.versionId} onClick={() => setSelected(item.versionId)}>
        <span>{item.effectiveFromDate} 起生效</span><span>{item.state === 'PENDING' ? '待生效' : item.state === 'CURRENT' ? '当前' : '历史版本'}</span>
      </button>)}
      {data?.items.length === 0 && <p>暂无配置版本。</p>}
      {data?.nextCursor && <button className="button-secondary" onClick={() => setBefore(data.nextCursor ?? undefined)}>更早的版本</button>}
    </div>}
    {selected && <>
      <div><button className="button-secondary" onClick={() => setSelected(undefined)}>返回版本列表</button></div>
      {weekdays.map((weekday, index) => <section key={weekday}>
        <strong>{weekday}</strong>
        <ul>{version.data?.data.data.slots.filter((slot) => slot.weekday === index + 1).map((slot, offset) => <li key={offset}>
          {slot.start} – {slot.end} · {slot.activityTag.name} {slot.activityName ?? ''}
        </li>)}</ul>
      </section>)}
    </>}
    <div className="row justify-end"><button className="button-secondary" onClick={close}>关闭</button></div>
  </>;
}

function Preferences({ value, close, saved, reload, readLatest, suspended }: {
  suspended: boolean; value: ScheduleSettingsVO; close: () => void; saved: () => void; reload: () => Promise<void>; readLatest: () => Promise<unknown>;
}) {
  const [initial] = useState(value);
  const form = usePreferenceFields(value);
  const recovery = useWriteReadBack(readLatest);
  const key = useIdempotencyKey();
  const mutation = useMutation({
    mutationFn: (payload: UpdateScheduleSettingsDTO) => updateScheduleSettings(payload, key.headers(payload).headers),
    onSuccess: async () => { await reload(); saved(); },
    onError: recovery.requireFor,
  });
  const retry = isUncertainWrite(mutation.error) ? mutation.variables : undefined;
  return <Dialog title="编辑规划偏好" close={close} busy={mutation.isPending || recovery.reading}>
    <form className="stack" noValidate onSubmit={form.handleSubmit((values) => {
      if (suspended || recovery.required || mutation.isPending) return;
      if (retry) {
        mutation.mutate(retry);
        return;
      }
      const patch: UpdateScheduleSettingsDTO = { baseVersion: initial.version };
      if (values.focusMinutes !== initial.focusMinutes) patch.focusMinutes = values.focusMinutes;
      if (values.restMinutes !== initial.restMinutes) patch.restMinutes = values.restMinutes;
      if (values.researchAdviceEnabled !== initial.researchAdviceEnabled) patch.researchAdviceEnabled = values.researchAdviceEnabled;
      if (Object.keys(patch).length > 1) mutation.mutate(patch);
    })}>
      <PreferenceFields form={form} disabled={suspended || mutation.isPending || !!retry} />
      <Feedback error={mutation.error} />
      <Feedback error={recovery.error} />
      {recovery.required && <button type="button" className="button-secondary" disabled={recovery.reading}
        onClick={() => void recovery.read()}>读回规划偏好</button>}
      <div className="row justify-end"><button type="button" className="button-secondary" onClick={close} disabled={mutation.isPending}>取消</button>
        <Button type="submit" disabled={suspended || mutation.isPending || recovery.required}>
          {retry ? '按原请求重试' : '保存规划偏好'}</Button></div>
    </form>
  </Dialog>;
}
