import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createScheduleException, deleteScheduleException, effectiveScheduleQueryKey, updateScheduleException, useGetEffectiveSchedule } from '../../schedule/api/schedule';
import { createScheduleExceptionSchema } from '../../schedule/api/validation';
import type { ActivityTagVO, EffectiveScheduleDayVO, ExceptionSlotDTO, ScheduleExceptionVO } from '../../schedule/types/schedule';
import { useDebouncedSave } from '../../../hooks/useDebouncedSave';
import { UnsavedChanges, useUnsavedChanges } from '../../../components/common/UnsavedChanges';
import { Dialog } from '../../../components/common/Dialog';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { formatUtcOffset, localPointForInstant, possibleOffsets } from '../../../lib/business-time';
import type { LocalDateTimeDTO } from '../../../types/business-time';
import type { ApiResponse } from '../../../types/api';
import { dayPlanQueryKey } from '../api/dayplan';
import type { BusinessDayVO, DayPlanVO } from '../types/dayplan';
import { formatLocal } from '../../../lib/business-time';

type ExceptionEditorProps = {
  suspended: boolean;
  day: BusinessDayVO; existing?: ScheduleExceptionVO; tags: ActivityTagVO[];
  open: boolean; close: (saved?: boolean) => void; onClosed: () => void; reload: () => Promise<void>;
};

export function ExceptionEditor(props: ExceptionEditorProps) {
  const { day, existing } = props;
  const [restoreFocus] = useState(() => {
    const trigger = document.activeElement;
    const controls = trigger?.closest('.day-plan-header-actions');
    return () => {
      if (!(trigger instanceof HTMLElement) || trigger === document.body) return true;
      const target = trigger.isConnected ? trigger : controls?.querySelector<HTMLElement>(
        '[data-day-overflow-action="schedule"], [data-day-overflow-action="more"]',
      );
      target?.focus({ preventScroll: true });
      return false;
    };
  });
  const [original] = useState(existing);
  const [prefill, setPrefill] = useState(original?.slots);
  const effective = useGetEffectiveSchedule(day.businessDate, !original);
  if (!prefill && effective.isSuccess && !effective.isFetching) {
    setPrefill(effective.data?.slots ?? []);
  }
  return <ExceptionForm {...props} existing={original} prefill={prefill} restoreFocus={restoreFocus}
    loading={effective.isError ? <Feedback error={effective.error}
      retry={props.suspended ? undefined : () => void effective.refetch()} />
      : <p role="status">正在读取当日作息…</p>} />;
}

function ExceptionForm({ day, existing: original, prefill, tags, open, close, onClosed, reload, suspended, restoreFocus, loading }:
  ExceptionEditorProps & { prefill?: EffectiveScheduleDayVO['slots']; restoreFocus: () => boolean; loading: ReactNode }) {
  const { businessDate, startAt, endAt, zoneId: zone } = day;
  const dayStart = formatLocal(startAt, zone);
  const dayEnd = formatLocal(endAt, zone);
  const availableTags = tags.filter((tag) => !tag.disabledAt);
  const [deleting, setDeleting] = useState(false);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const stepFocus = useRef(false);
  useLayoutEffect(() => {
    if (!stepFocus.current) return;
    stepFocus.current = false;
    (deleting ? cancelButton.current : deleteButton.current)?.focus({ preventScroll: true });
  }, [deleting]);
  const queryClient = useQueryClient();
  const exceptionId = useRef(original?.exceptionId);
  const [existingId, setExistingId] = useState(original?.exceptionId);
  const [draft, setDraft] = useState<ExceptionSlotDTO[]>();
  const [confirmed, setConfirmed] = useState<ExceptionSlotDTO[]>();
  const initial = (prefill ?? []).flatMap(slot => slot.activityTag ? [{
    start: slot.anchoredStart || (!original && Date.parse(slot.timeRange.startAt) === Date.parse(startAt))
      ? null : localPointForInstant(slot.startLocal, slot.timeRange.startAt),
    end: slot.anchoredEnd || (!original && Date.parse(slot.timeRange.endAt) === Date.parse(endAt))
      ? null : localPointForInstant(slot.endLocal, slot.timeRange.endAt),
    activityTagId: slot.activityTag.activityTagId,
    fixedOccupied: slot.fixedOccupied,
  }] : []);
  const slots = draft ?? confirmed ?? initial;
  const invalid = draft ? validateSlots(draft, businessDate, startAt, endAt, zone) : undefined;
  const scope = `schedule-exception-${businessDate}`;
  const blocker = useUnsavedChanges(!!draft);

  function setSlots(update: (current: ExceptionSlotDTO[]) => ExceptionSlotDTO[]) {
    setDraft(update(slots));
  }

  async function refresh(scheduleException: ScheduleExceptionVO | undefined) {
    const key = dayPlanQueryKey(businessDate);
    await queryClient.cancelQueries({ queryKey: key });
    queryClient.setQueryData<ApiResponse<DayPlanVO>>(key, current => current && ({
      ...current,
      data: { ...current.data, data: { ...current.data.data, scheduleException } },
    }));
    void queryClient.invalidateQueries({ queryKey: effectiveScheduleQueryKey(businessDate) });
    void reload().catch(() => {});
  }

  const save = useDebouncedSave({
    scope,
    draft,
    enabled: open && !suspended && !invalid && !deleting,
    write: next => exceptionId.current
      ? updateScheduleException(exceptionId.current, { slots: next })
      : createScheduleException({ businessDate, slots: next }),
    confirm: async (receipt, submitted) => {
      const saved = receipt.data.data;
      exceptionId.current = saved.exceptionId;
      setExistingId(saved.exceptionId);
      setConfirmed(submitted);
      setDraft(latest => latest === submitted ? undefined : latest);
      await refresh(saved);
    },
  });
  const remove = useMutation({
    scope: { id: scope },
    mutationFn: deleteScheduleException,
    onSuccess: async () => { await refresh(undefined); close(true); },
  });

  const waitingToSave = draft !== undefined && !invalid && !suspended && !save.error;

  function edit(index: number, update: Partial<ExceptionSlotDTO>) {
    setSlots((current) => current.map((slot, offset) => offset === index ? { ...slot, ...update } : slot));
  }
  function addSlot() {
    const tag = availableTags[0];
    if (!tag) return;
    const previous = slots.at(-1);
    let start = previous?.end ?? null;
    if (previous && (!start || start.local === dayEnd)) {
      const previousStart = previous.start ? pointInTime(previous.start, zone) : Date.parse(startAt);
      const split = Math.floor((previousStart + Date.parse(endAt)) / 120_000) * 60_000;
      if (Number.isFinite(split) && split > previousStart) {
        start = localPointForInstant(formatLocal(new Date(split).toISOString(), zone), new Date(split).toISOString());
      } else {
        start = { local: '' };
      }
    }
    setSlots(current => [
      ...current.map((slot, index) => index === current.length - 1 ? { ...slot, end: start } : slot),
      { start, end: null, activityTagId: tag.activityTagId, fixedOccupied: false },
    ]);
  }

  function cancel() {
    if (remove.isPending || save.isPending || waitingToSave) return;
    if (deleting) {
      stepFocus.current = true;
      setDeleting(false);
      remove.reset();
    } else close(!!existingId);
  }

  const busy = remove.isPending || save.isPending || waitingToSave;
  return <>
    <Dialog title={deleting ? `删除 ${businessDate} 作息例外？` : '调整当日作息'} restoreFocus={restoreFocus}
      open={open} close={cancel} onClosed={onClosed} initialFocus={() => cancelButton.current} busy={busy}>
      {!prefill ? loading : <>
        <p>{businessDate}{deleting && ' · 删除后恢复使用基础模板。'}</p>
        {!deleting && <fieldset disabled={suspended} className="stack">
          {slots.map((slot, index) => <div className="day-schedule-slot" key={index}>
            <ExceptionTimeField side="开始" index={index} point={slot.start} zone={zone} businessDate={businessDate}
              anchorLocal={dayStart} change={start => edit(index, { start })} />
            <ExceptionTimeField side="结束" index={index} point={slot.end} zone={zone} businessDate={businessDate}
              anchorLocal={dayEnd} change={end => edit(index, { end })} />
            <label className="field"><span>活动标签</span><select aria-label={`例外时段 ${index + 1} 活动标签`} value={slot.activityTagId}
              onChange={event => edit(index, { activityTagId: event.target.value })}>
              {availableTags.map(tag => <option value={tag.activityTagId} key={tag.activityTagId}>{tag.name}</option>)}
            </select></label>
            <label className="row"><input type="checkbox" checked={slot.fixedOccupied}
              onChange={event => edit(index, { fixedOccupied: event.target.checked })} />固定占用</label>
            <button type="button" className="button-secondary" aria-label={`删除例外时段 ${index + 1}`}
              onClick={() => setSlots(current => current.filter((_, offset) => offset !== index))}>删除</button>
          </div>)}
          <div><Button variant="outline" disabled={!availableTags.length} onClick={addSlot}>新增时段</Button></div>
        </fieldset>}
        {!deleting && invalid && <p role="alert" className="error">{invalid}</p>}
        {!deleting && busy && <p role="status">正在保存…</p>}
        {!deleting && !draft && confirmed && <p role="status">已保存</p>}
        <Feedback error={deleting ? remove.error : save.error} />
        {!deleting && save.error && <Button variant="outline" disabled={suspended || !!invalid} onClick={save.retry}>重试保存</Button>}
      </>}
      <div className="row justify-end">
        {prefill && existingId && !deleting && <button ref={deleteButton} className="button-danger mr-auto"
          disabled={suspended || !!draft} onClick={() => { stepFocus.current = true; setDeleting(true); remove.reset(); }}>删除作息例外</button>}
        <button ref={cancelButton} className="button-secondary" onClick={cancel} disabled={busy}>
          {deleting ? '取消' : draft ? '放弃未保存改动' : '完成'}
        </button>
        {deleting && existingId && <Button variant="destructive" disabled={suspended || remove.isPending}
          onClick={() => remove.mutate(existingId)}>确认删除</Button>}
      </div>
    </Dialog>
    <UnsavedChanges blocker={blocker} discard={() => setDraft(undefined)} />
  </>;
}

function validateSlots(slots: ExceptionSlotDTO[], businessDate: string, startAt: string, endAt: string, zone: string) {
  if (!createScheduleExceptionSchema.safeParse({ businessDate, slots }).success) return '请填写完整的时段与活动标签。';
  const dayStart = Date.parse(startAt);
  const dayEnd = Date.parse(endAt);
  const ranges = slots.map(slot => ({
    start: slot.start ? pointInTime(slot.start, zone) : dayStart,
    end: slot.end ? pointInTime(slot.end, zone) : dayEnd,
  }));
  for (const [index, { start, end }] of ranges.entries()) {
    if (!Number.isFinite(start) || !Number.isFinite(end)) return `第 ${index + 1} 个时段的时间无效。`;
    if (start < dayStart || end > dayEnd || start >= end) return `第 ${index + 1} 个时段须在业务日内，且结束晚于开始。`;
  }
  const sorted = ranges.sort((left, right) => left.start - right.start);
  if (sorted.some((range, index) => index > 0 && range.start < sorted[index - 1].end)) return '作息时段不能重叠。';
}

function pointInTime(point: LocalDateTimeDTO, zone: string) {
  const offsets = possibleOffsets(point.local, zone);
  const offset = point.offsetMinutes ?? (offsets.length === 1 ? offsets[0] : NaN);
  return offsets.includes(offset) ? Date.parse(point.local + ':00Z') - offset * 60_000 : NaN;
}

function ExceptionTimeField({ side, index, point, zone, businessDate, anchorLocal, change }: {
  side: '开始' | '结束'; index: number; point: LocalDateTimeDTO | null; zone: string;
  businessDate: string; anchorLocal: string;
  change: (point: LocalDateTimeDTO) => void;
}) {
  const label = `例外时段 ${index + 1} ${side}`;
  const offsets = point ? possibleOffsets(point.local, zone) : [];
  const nextDay = (point?.local ?? anchorLocal).slice(0, 10) > businessDate;
  return <div className="field">
    <label className="field">
      <span>{side}</span>
      {!point ? <span>{side === '开始' ? '业务日起点' : '业务日终点'} · {nextDay && '次日 '}{anchorLocal.slice(11)}</span>
        : <input aria-label={label} type="datetime-local"
        value={point?.local ?? ''} onChange={event => {
          const local = event.target.value;
          change(point?.local === local ? point : { local });
        }} />}
    </label>
    {point && nextDay && <span className="muted">次日</span>}
    {point && offsets.length > 1 && <label className="field">
      <span>重复时刻</span>
      <select aria-label={label + '偏移'} value={point.offsetMinutes ?? ''}
        onChange={event => change({ local: point.local, offsetMinutes: Number(event.target.value) })}>
        <option value="" disabled>选择时刻</option>
        {offsets.map((offset, index) => <option key={offset} value={offset}>
          {index === 0 ? '第一次' : '第二次'}（{formatUtcOffset(offset)}）
        </option>)}
      </select>
    </label>}
  </div>;
}
