import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { createScheduleException, deleteScheduleException, effectiveScheduleQueryKey, updateScheduleException, useGetEffectiveSchedule } from '../../schedule/api/schedule';
import { createScheduleExceptionSchema } from '../../schedule/api/validation';
import type { ActivityTagVO, EffectiveScheduleDayVO, ExceptionSlotDTO, ScheduleExceptionVO } from '../../schedule/types/schedule';
import { UnsavedChanges, useUnsavedChanges } from '../../../components/common/UnsavedChanges';
import { ChineseBusinessTimeInput } from '../../../components/common/ChineseBusinessTimeInput';
import { Dialog } from '../../../components/common/Dialog';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import { formatLocal, formatUtcOffset, localPointForInstant, possibleOffsets } from '../../../lib/business-time';
import type { LocalDateTimeDTO } from '../../../types/business-time';
import type { ApiResponse } from '../../../types/api';
import { dayPlanQueryKey } from '../api/dayplan';
import type { BusinessDayVO, DayPlanVO } from '../types/dayplan';

type ExceptionEditorProps = {
  suspended: boolean;
  day: BusinessDayVO; existing?: ScheduleExceptionVO; tags: ActivityTagVO[];
  open: boolean; close: (saved?: boolean) => void; onClosed: () => void; reload: () => Promise<void>;
};

function mergeConsecutiveSlots(raw: ExceptionSlotDTO[]): ExceptionSlotDTO[] {
  const merged: ExceptionSlotDTO[] = [];
  for (const slot of raw) {
    const prev = merged.at(-1);
    const sameTag = prev && prev.activityTagId === slot.activityTagId && prev.fixedOccupied === slot.fixedOccupied;
    const contiguous = prev?.end && slot.start && prev.end.local === slot.start.local
      && prev.end.offsetMinutes === slot.start.offsetMinutes;
    if (sameTag && contiguous) {
      prev.end = slot.end;
    } else {
      merged.push({ ...slot });
    }
  }
  return merged;
}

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
  const effective = useGetEffectiveSchedule(day.businessDate, !original);
  const [prefill, setPrefill] = useState(original?.slots);
  if (!prefill && effective.isSuccess && !effective.isFetching) setPrefill(effective.data?.slots ?? []);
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
  const firstFieldRef = useRef<HTMLDivElement>(null);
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

  const initial = useMemo(() => {
    const raw = (prefill ?? []).flatMap(slot => slot.activityTag ? [{
      start: slot.anchoredStart || (!original && Date.parse(slot.timeRange.startAt) === Date.parse(startAt))
        ? null : localPointForInstant(slot.startLocal, slot.timeRange.startAt),
      end: slot.anchoredEnd || (!original && Date.parse(slot.timeRange.endAt) === Date.parse(endAt))
        ? null : localPointForInstant(slot.endLocal, slot.timeRange.endAt),
      activityTagId: slot.activityTag.activityTagId,
      fixedOccupied: slot.fixedOccupied,
    }] : []);
    return mergeConsecutiveSlots(raw);
  }, [prefill, original, startAt, endAt]);

  const slots = draft ?? initial;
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

  const saveMutation = useMutation({
    scope: { id: scope },
    mutationFn: (next: ExceptionSlotDTO[]) => exceptionId.current
      ? updateScheduleException(exceptionId.current, { slots: next })
      : createScheduleException({ businessDate, slots: next }),
    onSuccess: async (receipt) => {
      const saved = receipt.data.data;
      exceptionId.current = saved.exceptionId;
      setExistingId(saved.exceptionId);
      setDraft(undefined);
      await refresh(saved);
      close(true);
    },
  });

  const remove = useMutation({
    scope: { id: scope },
    mutationFn: deleteScheduleException,
    onSuccess: async () => { await refresh(undefined); close(true); },
  });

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
    if (remove.isPending || saveMutation.isPending) return;
    if (deleting) {
      stepFocus.current = true;
      setDeleting(false);
      remove.reset();
    } else {
      setDraft(undefined);
      close(false);
    }
  }

  const busy = remove.isPending || saveMutation.isPending;

  return <>
    <Dialog
      title={deleting ? `删除 ${businessDate} 作息例外？` : `调整当日作息 · ${businessDate}`}
      restoreFocus={restoreFocus}
      open={open}
      close={cancel}
      onClosed={onClosed}
      className="day-schedule-modal w-[min(640px,calc(100vw-2rem))] max-w-[640px]"
      initialFocus={() => firstFieldRef.current?.querySelector<HTMLElement>('.ct1-time-input') ?? null}
      busy={busy}
    >
      {!prefill ? loading : (
        <div className="flex max-h-[min(74vh,640px)] flex-col">
          {deleting ? (
            <p className="py-2 text-sm text-[#4B5563]">删除后恢复使用基础作息模板。</p>
          ) : (
            <div ref={firstFieldRef} className="flex-1 overflow-y-auto pr-1">
              <fieldset disabled={suspended || busy} className="flex flex-col gap-2.5">
                {slots.map((slot, index) => (
                  <div className="rounded-lg border border-[#e3dfd7] bg-[#faf7f2]/70 p-3 flex flex-col gap-2.5" key={index}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#4B5563]">时段 {index + 1}</span>
                      <div className="flex items-center gap-3">
                        <label className="inline-flex items-center gap-1.5 text-xs text-[#1F2124] cursor-pointer">
                          <input type="checkbox" checked={slot.fixedOccupied}
                            onChange={event => edit(index, { fixedOccupied: event.target.checked })} />
                          固定占用
                        </label>
                        <Button type="button" variant="ghost" size="icon-sm" aria-label={`删除时段 ${index + 1}`}
                          onClick={() => setSlots(current => current.filter((_, offset) => offset !== index))}>
                          <Trash2 size={14} aria-hidden />
                        </Button>
                      </div>
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <div className="flex flex-col gap-1">
                        <span className="text-xs text-[#4B5563]">开始</span>
                        {!slot.start ? (
                          <span className="ct1-readonly-time text-xs">业务日起点 · {dayStart.slice(11)}</span>
                        ) : (
                          <ExceptionTimeField label={`时段 ${index + 1} 开始`} businessDate={businessDate}
                            zone={zone} point={slot.start} change={point => edit(index, { start: point })} />
                        )}
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className="text-xs text-[#4B5563]">结束</span>
                        {!slot.end ? (
                          <span className="ct1-readonly-time text-xs">业务日终点 · {dayEnd.slice(0, 10) > businessDate ? '次日 ' : ''}{dayEnd.slice(11)}</span>
                        ) : (
                          <ExceptionTimeField label={`时段 ${index + 1} 结束`} businessDate={businessDate}
                            zone={zone} point={slot.end} change={point => edit(index, { end: point })} />
                        )}
                      </div>
                    </div>
                    <label className="flex flex-col gap-1 text-xs text-[#4B5563]">
                      <span>活动标签</span>
                      <NativeSelect className="w-full" aria-label={`时段 ${index + 1} 活动标签`} value={slot.activityTagId}
                        onChange={event => edit(index, { activityTagId: event.target.value })}>
                        {availableTags.map(tag => <NativeSelectOption value={tag.activityTagId} key={tag.activityTagId}>{tag.name}</NativeSelectOption>)}
                      </NativeSelect>
                    </label>
                  </div>
                ))}
              </fieldset>
              {invalid && <p role="alert" className="mt-2 text-xs text-[#c2410c]">{invalid}</p>}
              <Feedback error={saveMutation.error} />
            </div>
          )}
          {deleting && <Feedback error={remove.error} />}
          <footer className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#e3dfd7] pt-3">
            <div className="flex items-center gap-2">
              {!deleting && (
                <Button type="button" variant="outline" size="sm" disabled={suspended || busy || !availableTags.length} onClick={addSlot}>
                  <Plus size={14} aria-hidden />新增时段
                </Button>
              )}
              {existingId && !deleting && (
                <button ref={deleteButton} type="button" className="button-danger"
                  disabled={suspended || busy || !!draft} onClick={() => { stepFocus.current = true; setDeleting(true); remove.reset(); }}>
                  恢复默认模板
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <button ref={cancelButton} type="button" className="button-secondary" onClick={cancel} disabled={busy}>
                取消
              </button>
              {deleting && existingId ? (
                <Button variant="destructive" size="sm" disabled={suspended || remove.isPending}
                  onClick={() => remove.mutate(existingId)}>确认删除</Button>
              ) : (
                <button
                  type="button"
                  className="button-primary"
                  disabled={suspended || busy || !draft || !!invalid}
                  onClick={() => { if (draft && !invalid) saveMutation.mutate(draft); }}
                >
                  {saveMutation.isPending ? '保存中…' : '保存'}
                </button>
              )}
            </div>
          </footer>
        </div>
      )}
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

function ExceptionTimeField({ label, businessDate, zone, point, change }: {
  label: string; businessDate: string; zone: string; point: LocalDateTimeDTO; change: (point: LocalDateTimeDTO) => void;
}) {
  const offsets = possibleOffsets(point.local, zone);
  return <>
    <ChineseBusinessTimeInput label={label} businessDate={businessDate} value={point.local}
      onChange={local => change(point.local === local ? point : { local })} />
    {offsets.length > 1 && <label className="field">
      重复时刻
      <NativeSelect aria-label={label + '偏移'} value={point.offsetMinutes ?? ''}
        onChange={event => change({ local: point.local, offsetMinutes: Number(event.target.value) })}>
        <NativeSelectOption value="" disabled>选择时刻</NativeSelectOption>
        {offsets.map((offset, index) => <NativeSelectOption key={offset} value={offset}>
          {index === 0 ? '第一次' : '第二次'}（{formatUtcOffset(offset)}）
        </NativeSelectOption>)}
      </NativeSelect>
    </label>}
  </>;
}
