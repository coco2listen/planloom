import { CircleCheck, Ellipsis } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '../../../components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { useMutation } from '@tanstack/react-query';
import {
  schedulePageQueryKey, scheduleVersionsQueryKey, updateScheduleSettings,
  useGetSchedulePage, useGetScheduleVersion, useListScheduleVersions,
} from '../api/schedule';
import type { ActivityTagVO, EffectiveScheduleDayVO, ScheduleExceptionSummaryVO, ScheduleSettingsVO, ScheduleTemplateSlotVO, ScheduleTemplateVO, UpdateScheduleSettingsDTO } from '../types/schedule';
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
import { TemplateEditor } from '../components/TemplateEditor';
import { PreferenceFields, usePreferenceFields } from '../components/PreferenceFields';
import { duration, tagColor, weekdayOf, weekdays } from '../components/schedulePresentation';
import './SchedulePage.css';

type Panel = 'repetition' | 'tags' | 'history' | 'preferences' | 'exception-date';

export function SchedulePage() {
  const { date, editException } = Route.useSearch();
  const navigate = Route.useNavigate();
  const schedule = useGetSchedulePage(date ? { date } : undefined, { refetchInterval: 15000 });
  const clock = useGetBusinessDaySettings({ refetchInterval: 5000 });
  const health = useGetHealth();
  const [panel, setPanel] = useState<Panel>();
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [savingRepetition, setSavingRepetition] = useState(false);
  const repetition = useRepetitionFields(readLatest);
  const data = schedule.data?.data.data;
  const suspended = health.isError || schedule.isError;
  const selected = data?.selectedDay;
  const current = clock.data?.data.data.currentBusinessDay.businessDate;
  const upcoming = data?.exceptions.upcoming.find(entry => entry.businessDate === selected?.businessDate);
  const editAllowed = Boolean(selected && current && selected.businessDate >= current
    && (upcoming?.editable || (!upcoming && data?.allowedActions.includes('CREATE_EXCEPTION'))));

  function selectDate(nextDate?: string, exception?: boolean) {
    void navigate({ search: { date: nextDate, editException: exception || undefined } });
  }
  async function reload() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: schedulePageQueryKey() }),
      queryClient.invalidateQueries({ queryKey: scheduleVersionsQueryKey() }),
      queryClient.invalidateQueries({ predicate: query => String(query.queryKey[0]).startsWith('/api/days/') }),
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
    setSavingRepetition(true);
    try {
      if (!repetition.retry && !await repetition.form.trigger()) return;
      await repetition.mutation.mutateAsync(repetition.retry ?? repetition.payload());
      await reload();
      savedAndClose();
    } catch {
      await reload();
    } finally {
      setSavingRepetition(false);
    }
  }

  return <main className="page-frame schedule-frame stack">
    <div className="row between schedule-header">
      <h1 className="page-title">作息</h1>
      <Popover open={panel === 'history'} onOpenChange={open => setPanel(open ? 'history' : undefined)}>
        <PopoverTrigger asChild><button className="button-secondary schedule-history-trigger">配置历史</button></PopoverTrigger>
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
        <div className="row template-actions">
          <span>{data.template ? '基础模板已保存' : '未配置'}</span>
          <span className="schedule-boundary">业务日 {data.dayBoundary.localTime}–次日 {data.dayBoundary.localTime}</span>
        </div>
        {saved && <span role="status" className="row schedule-saved"><CircleCheck size={14} aria-hidden="true" />已保存</span>}
      </section>
      {data.todayKeepsOld && <Feedback>今天剩余时间仍按旧作息，明天起按此模板。</Feedback>}
      {editing ? <>
        <div><Button variant="outline" onClick={() => setEditing(false)}>取消编辑</Button></div>
        <TemplateEditor page={data} suspended={suspended}
          onSaved={() => { setEditing(false); setSaved(true); }} />
      </> : <div className="template-grid">
        <div className="stack">
          <section className="panel stack schedule-week">
            <div className="row between">
              <h2 className="section-title">基础模板</h2>
              <Button variant={data.template ? 'outline' : 'default'} disabled={suspended || !data.allowedActions.includes('SAVE_TEMPLATE')}
                onClick={() => { setSaved(false); setEditing(true); }}>编辑基础模板</Button>
            </div>
            <TemplateSummary template={data.template} />
          </section>
          <section className="panel stack schedule-exceptions">
            <div className="row between">
              <div><h2 className="section-title">作息例外</h2>
                <p className="schedule-caption">整日替换模板，只影响该业务日期。</p></div>
              {editAllowed && <Button variant="outline" disabled={suspended}
                aria-label={upcoming ? '编辑作息例外' : '新建作息例外'}
                onClick={() => upcoming ? selectDate(selected.businessDate, true) : setPanel('exception-date')}>
                {upcoming ? '编辑例外' : '新建例外'}
              </Button>}
            </div>
            {data.exceptions.upcoming.map(entry => <ExceptionRow key={entry.exceptionId} entry={entry} current={current}
              action={<button className="schedule-text-button" disabled={suspended || !entry.editable}
                onClick={() => selectDate(entry.businessDate, true)} aria-label={`编辑 ${entry.businessDate} 作息例外`}>
                <Ellipsis size={16} aria-hidden="true" />
              </button>} />)}
            {data.exceptions.expired.length > 0 && <details>
              <summary>过去的作息例外</summary>
              {data.exceptions.expired.map(entry => <ExceptionRow key={entry.exceptionId} entry={entry} expired
                action={<button type="button" className="schedule-text-button" onClick={() => selectDate(entry.businessDate)}>查看有效作息</button>} />)}
            </details>}
          </section>
          <section className="panel stack schedule-preferences">
            <div className="row between"><h2 className="section-title">规划偏好</h2>
              <Button variant="outline" disabled={suspended} onClick={() => setPanel('preferences')}>编辑偏好</Button></div>
            <div className="schedule-caption">
              <p>专注 {data.settings.focusMinutes} 分钟 · 休息 {data.settings.restMinutes} 分钟</p>
              <p><button className="schedule-text-button schedule-repetition-trigger" aria-label="编辑复习默认间隔"
                disabled={suspended} onClick={() => { repetition.reset(data.repetitionSettings); setPanel('repetition'); }}>复习间隔 {[
                data.repetitionSettings.round1Days, data.repetitionSettings.round2Days, data.repetitionSettings.round3Days,
                data.repetitionSettings.round4Days, data.repetitionSettings.round5Days,
              ].join('、')} 天</button> · 研究建议{data.settings.researchAdviceEnabled ? '已开启' : '已关闭'}</p>
            </div>
          </section>
          <section className="schedule-tag-summary row between">
            <h2 className="section-title">活动标签</h2>
            <Button variant="outline" disabled={suspended} onClick={() => setPanel('tags')}>管理标签</Button>
          </section>
        </div>
        <aside className="stack">
          <section className="panel stack schedule-budget">
            <h2 className="section-title">有效作息与可分配预算</h2>
            <BusinessDatePicker label="业务日期" value={selected.businessDate} today={current} onChange={selectDate} fullWidth />
            <EffectiveDay day={selected} />
            <div className="row between schedule-budget-total">
              <span>任务类可分配</span>
              <strong>{selected.budget.allocatableMinutes === null ? '—（尚未配置）' : selected.budget.allocatableMinutes ? duration(selected.budget.allocatableMinutes) : '0 分钟'}</strong>
            </div>
            <BudgetByTag day={selected} tags={data.activityTags} />
            {selected.budget.fixedOccupiedMinutes > 0 && <p className="schedule-caption">
              已排除固定占用 {duration(selected.budget.fixedOccupiedMinutes, '分')}。
            </p>}
          </section>
          <section className="panel stack" aria-label="未来 7 天">
            <h2 className="section-title">未来 7 天</h2>
            {data.nextSevenDays.map(day => <button type="button" className="button-secondary justify-between" key={day.businessDate}
              onClick={() => selectDate(day.businessDate)}>
              <span>{day.businessDate} · {weekdays[weekdayOf(day.businessDate) - 1]}</span>
              <span>{day.source === 'EXCEPTION' ? '作息例外' : day.source === 'WEEKDAY_OVERRIDE' ? '星期覆盖' : '基础模板'}</span>
            </button>)}
          </section>
        </aside>
      </div>}
      {panel === 'repetition' && <Dialog title="编辑复习默认间隔" close={() => setPanel(undefined)} busy={repetitionBusy}>
        <RepetitionFields editor={repetition} disabled={repetitionDisabled || !!repetition.retry} />
        <Feedback error={repetition.mutation.error ?? repetition.recovery.error} />
        {repetition.recovery.required && <Button variant="outline" disabled={repetitionBusy}
          onClick={() => void repetition.recovery.read()}>读回复习默认间隔</Button>}
        {repetition.conflict && <Button variant="outline" disabled={repetitionDisabled}
          onClick={() => repetition.rebase(data.repetitionSettings)}>采用最新间隔作为编辑依据</Button>}
        <div className="row justify-end">
          <Button variant="outline" disabled={repetitionBusy} onClick={() => setPanel(undefined)}>取消</Button>
          <Button disabled={repetitionBlocked || !repetition.changed.length} onClick={() => void saveRepetition()}>
            {repetition.retry ? '按原请求重试' : '保存复习默认间隔'}
          </Button>
        </div>
      </Dialog>}
      {panel === 'tags' && <TagManager close={() => setPanel(undefined)} reload={reload} suspended={suspended}
        openTemplate={() => { setPanel(undefined); setEditing(true); }}
        openException={target => { setPanel(undefined); selectDate(target, true); }} />}
      {panel === 'preferences' && <Preferences value={data.settings} close={() => setPanel(undefined)}
        saved={savedAndClose} reload={reload} readLatest={readLatest} suspended={suspended} />}
      {panel === 'exception-date' && current && <ExceptionDatePicker initial={selected.businessDate} current={current}
        suspended={suspended} close={() => setPanel(undefined)} open={target => { setPanel(undefined); selectDate(target, true); }} />}
      {editException && selected.businessDate === date && editAllowed && <ExceptionEditor
        key={selected.businessDate} day={selected} zone={data.dayBoundary.timezone} existing={upcoming} tags={data.activityTags}
        close={() => selectDate(selected.businessDate)} reload={reload} readLatest={readLatest} suspended={suspended} />}
    </>}
  </main>;
}

function BudgetByTag({ day, tags }: { day: EffectiveScheduleDayVO; tags: ActivityTagVO[] }) {
  const minutes = new Map(day.budget.byTag.map((entry) => [entry.activityTag.activityTagId, entry.minutes]));
  const taskIds = new Set(day.slots.flatMap(({ activityTag }) => activityTag?.category === 'TASK' ? [activityTag.activityTagId] : []));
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
      <section className="panel stack"><h2 className="section-title">基础模板</h2><div className="schedule-placeholder" /></section>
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
      <p>{changed.length ? changed.join('、') : '无已安排时段'}</p>
      <p className="schedule-caption">{expired ? '已过期的例外保留在配置历史中，只按当时配置解释'
        : `例外共 ${changed.length} 个时段`}</p>
    </div>
    {action}
  </div>;
}

function EffectiveDay({ day }: { day: EffectiveScheduleDayVO }) {
  const start = Date.parse(day.startAt);
  const end = Date.parse(day.endAt);
  const width = end - start;
  return <div className="stack">
    <div className="schedule-strip" aria-label="有效作息色带">
      {day.slots.map(slot => {
        const from = Date.parse(slot.timeRange.startAt);
        const to = Date.parse(slot.timeRange.endAt);
        const label = slot.activityName ?? slot.activityTag?.name ?? '未安排';
        return <span key={slot.timeRange.startAt} className={slot.fixedOccupied ? 'schedule-fixed' : undefined}
          data-compact={(to - from) < 45 * 60_000 || undefined}
          style={{ left: (from - start) / width * 100 + '%', width: (to - from) / width * 100 + '%',
            backgroundColor: slot.activityTag ? tagColor(slot.activityTag) : 'var(--color-muted)' }} title={label}>{label}</span>;
      })}
    </div>
    <ul className="schedule-slot-list" aria-label="有效作息时段">
      {day.slots.map(slot => <li key={slot.timeRange.startAt}>
        <span>{slot.startLocal.slice(11, 16)}–{slot.endLocal.slice(11, 16)}</span>
        <span>{slot.activityName ?? slot.activityTag?.name ?? '未安排'}{slot.fixedOccupied && ' · 固定占用'}</span>
        {slot.continuedFrom && <small>自前一天 {slot.continuedFrom}</small>}
        {slot.continuesUntil && <small>延续至次日 {slot.continuesUntil}</small>}
      </li>)}
    </ul>
  </div>;
}

function SlotSummary({ slots }: { slots: ScheduleTemplateSlotVO[] }) {
  if (!slots.length) return <p className="muted">未安排</p>;
  return <ul className="schedule-slot-list">{slots.map(slot => <li key={slot.startTime}>
    <span>{slot.startTime}–{slot.crossesMidnight && '次日 '}{slot.endTime}</span>
    <span>{slot.activityName || slot.activityTag.name}{slot.fixedOccupied && ' · 固定占用'}</span>
  </li>)}</ul>;
}

function TemplateSummary({ template }: { template: ScheduleTemplateVO | null }) {
  return <>
    <SlotSummary slots={template?.baseSlots ?? []} />
    {template?.weekdayOverrides.map(override => <details key={override.weekday}>
      <summary>{weekdays[override.weekday - 1]}覆盖</summary>
      <SlotSummary slots={override.slots} />
    </details>)}
  </>;
}

function ScheduleHistory({ close }: { close: () => void }) {
  const [before, setBefore] = useState<string>();
  const history = useListScheduleVersions(before ? { before } : undefined);
  const [selected, setSelected] = useState<string>();
  const version = useGetScheduleVersion(selected ?? '', !!selected);
  const data = history.data?.data.data;
  const formatter = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'medium' });
  return <>
    <h2 className="section-title">配置历史</h2>
    <Feedback error={history.error ?? version.error} />
    {!selected && <div className="stack">
      {data?.items.map(item => <button className="button-secondary" key={item.versionId} onClick={() => setSelected(item.versionId)}>
        {formatter.format(new Date(item.effectiveAt))} {item.superseded ? '已被替换，未生效' : '生效'}
      </button>)}
      {data?.items.length === 0 && <p>暂无配置版本。</p>}
      {data?.nextCursor && <button className="button-secondary" onClick={() => setBefore(data.nextCursor ?? undefined)}>更早的版本</button>}
    </div>}
    {selected && <>
      <div><button className="button-secondary" onClick={() => setSelected(undefined)}>返回版本列表</button></div>
      {version.data && <TemplateSummary template={version.data.data.data} />}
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
