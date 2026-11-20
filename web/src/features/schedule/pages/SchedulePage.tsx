import { CalendarDays, CircleCheck } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../../components/ui/button';
import { useMutation } from '@tanstack/react-query';
import {
  getGetSchedulePageQueryKey, getListScheduleVersionsQueryKey, updateScheduleSettings,
  useGetBusinessDaySettings, useGetSchedulePage, useGetScheduleVersion, useListScheduleVersions,
} from '../../../api/generated/endpoints';
import type { EffectiveScheduleDayVO, ScheduleSettingsVO, UpdateScheduleSettingsDTO } from '../../../api/generated/model';
import { queryClient } from '../../../app/providers';
import { Dialog } from '../../../components/common/Dialog';
import { Feedback } from '../../../components/common/Feedback';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { Route } from '../../../routes/schedule';
import { ExceptionEditor } from '../components/ExceptionEditor';
import { TagManager } from '../components/TagManager';
import { WeekEditor } from '../components/WeekEditor';
import { PreferenceFields, usePreferenceFields } from '../components/PreferenceFields';
import { duration, shiftDate, tagColor, weekdayOf, weekdays } from '../components/schedulePresentation';

type Panel = 'week' | 'tags' | 'history' | 'preferences';

export function SchedulePage() {
  const { date, editException } = Route.useSearch();
  const navigate = Route.useNavigate();
  const schedule = useGetSchedulePage(date ? { date } : undefined, { query: { refetchInterval: 15000 } });
  const clock = useGetBusinessDaySettings({ query: { refetchInterval: 5000 } });
  const [panel, setPanel] = useState<Panel>();
  const [saved, setSaved] = useState(false);
  const data = schedule.data?.data.data;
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
  const weekBlocked = data?.blockedActions.find((entry) => entry.action === 'SAVE_WEEK_TEMPLATE');
  const exceptionBlocked = data?.blockedActions.find((entry) => entry.action === 'CREATE_EXCEPTION');

  function selectDate(nextDate?: string, exception?: boolean) {
    setSaved(false);
    void navigate({ search: { date: nextDate, editException: exception || undefined } });
  }
  function openPanel(nextPanel: Panel) {
    setSaved(false);
    setPanel(nextPanel);
  }
  async function reload() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getGetSchedulePageQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getListScheduleVersionsQueryKey() }),
    ]);
  }
  function readLatest() {
    return schedule.refetch({ throwOnError: true, cancelRefetch: false });
  }
  function savedAndClose() {
    setPanel(undefined);
    setSaved(true);
  }

  return <main className="page-frame schedule-frame stack">
    <div className="row between">
      <h1 className="page-title">作息</h1>
      <button className="button-secondary schedule-history-trigger" onClick={() => openPanel('history')}>配置历史</button>
    </div>
    {schedule.isPending && <p role="status">正在读取作息…</p>}
    <Feedback error={schedule.error} retry={schedule.isError ? () => void schedule.refetch() : undefined} />
    {schedule.isError && data && <p className="muted" role="status">保留上次读取的作息。</p>}
    {data && selected && <>
      <section className="schedule-banner row between">
        <div className="row">
          {data.currentVersion && <CircleCheck size={16} aria-hidden="true" />}
          <span>{data.currentVersion ? `当前作息自 ${data.currentVersion.effectiveFromDate} 起生效` : '作息未配置'}</span>
          <span className="muted">业务日 {data.dayBoundary.localTime}–次日 {data.dayBoundary.localTime}</span>
          {data.pendingVersion && <span className="muted">{data.pendingVersion.effectiveFromDate} 起有待生效版本</span>}
        </div>
        {saved && <span role="status" className="row muted"><CircleCheck size={14} aria-hidden="true" />已保存</span>}
      </section>
      <div className="schedule-grid">
        <div className="stack">
          <section className="panel stack">
            <div className="row between">
              <h2 className="section-title">周模板</h2>
              {(canOpenWeek || canOpenExample || weekBlocked || !data.configured) && <button className={data.configured ? "button-secondary" : "button-primary"}
                onClick={() => openPanel('week')} disabled={!next || (!canOpenWeek && !canOpenExample && !!weekBlocked)}>编辑周模板</button>}
            </div>
            <div className="schedule-weekdays">
              {weekdays.map((weekday, index) => <button key={weekday}
                className="button-secondary"
                aria-pressed={weekdayOf(selected.businessDate) === index + 1}
                onClick={() => selectDate(shiftDate(selected.businessDate, index + 1 - weekdayOf(selected.businessDate)))}>{weekday}</button>)}
            </div>
            {data.exampleUnavailableReason && <Feedback>{data.exampleUnavailableReason}</Feedback>}
            <EffectiveDay day={selected} zone={data.dayBoundary.timezone} />
          </section>
          <section className="panel stack">
            <div className="row between"><h2 className="section-title">作息例外</h2>
              {(editAllowed || (eligible && exceptionBlocked)) && <button className="button-secondary" disabled={!editAllowed}
                onClick={() => selectDate(selected.businessDate, true)}>{isException ? '编辑作息例外' : '新建作息例外'}</button>}
            </div>
            {exceptionBlocked && <p className="muted">保存周模板后可以新建作息例外。</p>}
            {data.exceptions.upcoming.map((entry) => <div key={entry.exceptionId} className="row between border-t border-divider pt-3">
              <span>{entry.businessDate}　{entry.changedSlotSummary.join('、')}</span>
              <button className="button-secondary" disabled={!entry.editable}
                onClick={() => selectDate(entry.businessDate, true)} aria-label={`编辑 ${entry.businessDate} 作息例外`}>编辑</button>
            </div>)}
            {data.exceptions.expired.length > 0 && <details>
              <summary>过去的作息例外</summary>
              {data.exceptions.expired.map((entry) => <div key={entry.exceptionId} className="row between py-2">
                <span>{entry.businessDate}　{entry.changedSlotSummary.join('、')}</span>
                <button className="button-secondary" onClick={() => selectDate(entry.businessDate)}>查看有效作息</button>
              </div>)}
            </details>}
          </section>
          <section className="schedule-tag-summary stack">
            <div className="row between"><h2 className="section-title">活动标签</h2>
              <button className="button-secondary" onClick={() => openPanel('tags')}>管理标签</button></div>
            <div className="row">{data.activityTags.filter((tag) => !tag.disabledAt).map((tag) =>
              <span className="tag-chip" key={tag.activityTagId} style={{ background: tagColor(tag) }}>{tag.name}</span>)}</div>
          </section>
        </div>
        <aside className="stack sticky-sidebar">
          <section className="panel stack">
            <h2 className="section-title">可分配预算</h2>
            <label className="schedule-budget-date">
              <input type="date" aria-label="业务日期" value={selected.businessDate}
                onChange={(event) => { if (event.target.value) selectDate(event.target.value); }} />
              <span aria-hidden="true">{selected.businessDate.replaceAll('-', '–')}<CalendarDays size={16} /></span>
            </label>
            <div className="row between schedule-caption">
              <span>{weekdays[weekdayOf(selected.businessDate) - 1]}{selected.businessDate === current ? ' · 今天' : ''}</span>
              {selected.businessDate !== current && <button type="button" className="schedule-text-button" onClick={() => selectDate()}>回到今天</button>}
            </div>
            {selected.budget.allocatableMinutes === null ? <p>未配置作息</p> : <>
              <div className="row between schedule-budget-total">
                <span>任务类可分配</span><strong>{duration(selected.budget.allocatableMinutes)}</strong>
              </div>
              <dl className="schedule-budget-breakdown">{selected.budget.byTag.map(({ activityTag, minutes }) =>
                <div key={activityTag.activityTagId}>
                  <dt><span aria-hidden="true" style={{ background: tagColor(activityTag) }} />{activityTag.name}</dt>
                  <dd>{duration(minutes)}</dd>
                </div>)}</dl>
            </>}
            <div className="schedule-budget-foot schedule-caption">
              {selected.budget.fixedOccupiedMinutes > 0 && <p>固定占用 {duration(selected.budget.fixedOccupiedMinutes)}。</p>}
              <p>生活类时段与固定占用不计入可分配预算。</p>
            </div>
          </section>
          <section className="panel stack">
            <div className="row between"><h2 className="section-title">规划偏好</h2>
              <button className="schedule-text-button" onClick={() => openPanel('preferences')}>编辑规划偏好</button></div>
            <div className="schedule-caption">
              <p>专注 {data.settings.focusMinutes} 分钟 · 休息 {data.settings.restMinutes} 分钟</p>
              <p>复习间隔 {[
                data.repetitionSettings.round1Days, data.repetitionSettings.round2Days, data.repetitionSettings.round3Days,
                data.repetitionSettings.round4Days, data.repetitionSettings.round5Days,
              ].join('、')} 天 · 研究建议{data.settings.researchAdviceEnabled ? '已开启' : '已关闭'}</p>
            </div>
          </section>
        </aside>
      </div>
      {panel === 'week' && next && <WeekEditor page={data} nextDate={next} close={() => setPanel(undefined)}
        reload={reload} readLatest={readLatest} saved={savedAndClose} />}
      {panel === 'tags' && <TagManager close={() => setPanel(undefined)} reload={reload}
        openWeek={() => openPanel('week')} openException={(target) => { setPanel(undefined); selectDate(target, true); }} />}
      {panel === 'preferences' && <Preferences value={data.settings} close={() => setPanel(undefined)} saved={savedAndClose} reload={reload} readLatest={readLatest} />}
      {editException && selected.businessDate === date && editAllowed && <ExceptionEditor
        key={selected.businessDate} day={selected} existing={upcoming} tags={data.activityTags}
        close={() => selectDate(selected.businessDate)} reload={reload} readLatest={readLatest} />}
    </>}
    {panel === 'history' && <ScheduleHistory close={() => setPanel(undefined)} />}
  </main>;
}

function EffectiveDay({ day, zone }: { day: EffectiveScheduleDayVO; zone: string }) {
  const start = Date.parse(day.startAt);
  const end = Date.parse(day.endAt);
  const interval = end - start;
  const hour = 3_600_000;
  const ticks = [start];
  for (let instant = start + 4 * hour; instant <= end - hour; instant += 4 * hour) ticks.push(instant);
  ticks.push(end);
  const time = new Intl.DateTimeFormat('zh-CN', { timeZone: zone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' });
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: zone, dateStyle: 'short' });
  return <section className="schedule-effective stack">
    <div className="row between">
      <div className="row"><h3>有效作息</h3>
        <span className="schedule-caption">{weekdays[weekdayOf(day.businessDate) - 1]} · {time.format(start)}–{time.format(end)}
          {day.source === 'EXCEPTION' && ' · 作息例外'}</span>
      </div>
      {day.slots.some(slot => slot.fixedOccupied) && <span className="schedule-caption row"><span className="schedule-fixed-key" />固定占用</span>}
    </div>
    {day.slots.length ? <>
      <div className="schedule-strip" aria-label="有效作息色带">
        {day.slots.map((slot, index) => {
          const slotStart = Date.parse(slot.timeRange.startAt);
          const slotEnd = Date.parse(slot.timeRange.endAt);
          return <span key={index} className={slot.fixedOccupied ? 'schedule-fixed' : undefined}
            style={{ left: (slotStart - start) / interval * 100 + '%', width: (slotEnd - slotStart) / interval * 100 + '%',
              backgroundColor: tagColor(slot.activityTag) }}
            title={slot.activityName ?? slot.activityTag.name}>{slot.activityName ?? slot.activityTag.name}</span>;
        })}
      </div>
      <ol className="schedule-time-axis schedule-caption" aria-label="作息色带时刻">
        {ticks.map((instant, index) => {
          const nextDay = index > 0 && index < ticks.length - 1 && date.format(instant) !== date.format(ticks[index - 1]);
          return <li key={instant} style={{ left: (instant - start) / interval * 100 + '%' }}>
            {time.format(instant)}{nextDay && ' 次日'}
          </li>;
        })}
      </ol>
      <details>
      <summary>查看 {day.slots.length} 个时段</summary>
      <table className="schedule-table">
        <thead><tr><th>时段</th><th>活动标签</th><th>具体名称</th><th>固定占用</th></tr></thead>
        <tbody>{day.slots.map((slot, index) => <tr key={index}>
          <td>{slot.startLocal.slice(11, 16)} – {slot.endLocal.slice(11, 16)}</td>
          <td><span className="tag-chip" style={{ background: tagColor(slot.activityTag) }}>{slot.activityTag.name}</span></td>
          <td>{slot.activityName ?? '—'}</td><td>{slot.fixedOccupied ? '固定' : slot.allocatable ? '可分配' : '不可分配'}</td>
        </tr>)}</tbody>
      </table>
      </details>
    </> : <Feedback>这一天尚未配置有效作息。可以从示例周模板开始。</Feedback>}
  </section>;
}

function ScheduleHistory({ close }: { close: () => void }) {
  const [before, setBefore] = useState<string>();
  const history = useListScheduleVersions(before ? { before } : undefined);
  const [selected, setSelected] = useState<string>();
  const version = useGetScheduleVersion(selected ?? '', { query: { enabled: !!selected } });
  const data = history.data?.data.data;
  return <Dialog title="配置历史" close={close}>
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
  </Dialog>;
}

function Preferences({ value, close, saved, reload, readLatest }: {
  value: ScheduleSettingsVO; close: () => void; saved: () => void; reload: () => Promise<void>; readLatest: () => Promise<unknown>;
}) {
  const [initial] = useState(value);
  const form = usePreferenceFields(value);
  const recovery = useWriteReadBack(readLatest);
  const key = useIdempotencyKey();
  const mutation = useMutation({
    mutationFn: (payload: UpdateScheduleSettingsDTO) => updateScheduleSettings(payload, key.headers(payload)),
    onSuccess: async () => { await reload(); saved(); },
    onError: recovery.requireFor,
  });
  const retry = isUncertainWrite(mutation.error) ? mutation.variables : undefined;
  return <Dialog title="编辑规划偏好" close={close} busy={mutation.isPending || recovery.reading}>
    <form className="stack" noValidate onSubmit={form.handleSubmit((values) => {
      if (recovery.required || mutation.isPending) return;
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
      <PreferenceFields form={form} disabled={mutation.isPending || !!retry} />
      <Feedback error={mutation.error} />
      <Feedback error={recovery.error} />
      {recovery.required && <button type="button" className="button-secondary" disabled={recovery.reading}
        onClick={() => void recovery.read()}>读回规划偏好</button>}
      <div className="row justify-end"><button type="button" className="button-secondary" onClick={close} disabled={mutation.isPending}>取消</button>
        <Button type="submit" disabled={mutation.isPending || recovery.required}>
          {retry ? '按原请求重试' : '保存规划偏好'}</Button></div>
    </form>
  </Dialog>;
}
