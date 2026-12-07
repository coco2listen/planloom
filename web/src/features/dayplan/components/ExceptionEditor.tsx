import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Lock, LockOpen, Plus, X } from 'lucide-react';
import { createScheduleException, deleteScheduleException, effectiveScheduleQueryKey, updateScheduleException, useGetEffectiveSchedule } from '../../schedule/api/schedule';
import { createScheduleExceptionSchema } from '../../schedule/api/validation';
import type { ActivityTagVO, EffectiveScheduleDayVO, ExceptionSlotDTO, ScheduleExceptionVO } from '../../schedule/types/schedule';
import { UnsavedChanges, useUnsavedChanges } from '../../../components/common/UnsavedChanges';
import { ChineseBusinessTimeInput } from '../../../components/common/ChineseBusinessTimeInput';
import { Dialog } from '../../../components/common/Dialog';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Field, FieldGroup, FieldSet } from '../../../components/ui/field';
import { Skeleton } from '../../../components/ui/skeleton';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import { displayDuration, formatLocal, formatUtcOffset, localPointForInstant, possibleOffsets } from '../../../lib/business-time';
import type { LocalDateTimeDTO } from '../../../types/business-time';
import type { ApiResponse } from '../../../types/api';
import { dayPlanQueryKey } from '../api/dayplan';
import { tagColor } from '../../schedule/components/schedulePresentation';
import type { BusinessDayVO, DayPlanVO } from '../types/dayplan';

type ExceptionEditorProps = {
  suspended: boolean; day: BusinessDayVO; existing?: ScheduleExceptionVO; tags: ActivityTagVO[];
  open: boolean; close: (saved?: boolean) => void; onClosed: () => void; reload: () => Promise<void>;
};

function mergeSlots(raw: ExceptionSlotDTO[]): ExceptionSlotDTO[] {
  const merged: ExceptionSlotDTO[] = [];
  for (const s of raw) {
    const prev = merged.at(-1);
    if (prev && prev.activityTagId === s.activityTagId && prev.fixedOccupied === s.fixedOccupied
      && prev.end && s.start && prev.end.local === s.start.local && prev.end.offsetMinutes === s.start.offsetMinutes) {
      prev.end = s.end;
    } else merged.push({ ...s });
  }
  return merged;
}

const pointInTime = (p: LocalDateTimeDTO, zone: string) => {
  const offsets = possibleOffsets(p.local, zone), off = p.offsetMinutes ?? (offsets.length === 1 ? offsets[0] : NaN);
  return offsets.includes(off) ? Date.parse(`${p.local}:00Z`) - off * 60_000 : NaN;
};

function validateSlots(slots: ExceptionSlotDTO[], businessDate: string, startAt: string, endAt: string, zone: string) {
  if (!createScheduleExceptionSchema.safeParse({ businessDate, slots }).success) return '请填写完整的时段与活动标签。';
  const dayStart = Date.parse(startAt), dayEnd = Date.parse(endAt);
  const ranges = slots.map(s => ({ start: s.start ? pointInTime(s.start, zone) : dayStart, end: s.end ? pointInTime(s.end, zone) : dayEnd }));
  for (const [i, { start, end }] of ranges.entries()) {
    if (!Number.isFinite(start) || !Number.isFinite(end)) return `第 ${i + 1} 个时段的时间无效。`;
    if (start < dayStart || end > dayEnd || start >= end) return `第 ${i + 1} 个时段须在业务日内，且结束晚于开始。`;
  }
  const sorted = ranges.sort((a, b) => a.start - b.start);
  if (sorted.some((r, i) => i > 0 && r.start < sorted[i - 1].end)) return '作息时段不能重叠。';
}

export function ExceptionEditor(props: ExceptionEditorProps) {
  const [restoreFocus] = useState(() => {
    const trigger = document.activeElement, controls = trigger?.closest('.day-plan-header-actions');
    return () => {
      if (!(trigger instanceof HTMLElement) || trigger === document.body) return true;
      (trigger.isConnected ? trigger : controls?.querySelector<HTMLElement>('[data-day-overflow-action="schedule"], [data-day-overflow-action="more"]'))?.focus({ preventScroll: true });
      return false;
    };
  });
  const [original] = useState(props.existing);
  const effective = useGetEffectiveSchedule(props.day.businessDate, !original);
  const [prefill, setPrefill] = useState(original?.slots);
  if (!prefill && effective.isSuccess && !effective.isFetching) setPrefill(effective.data?.slots ?? []);
  return <ExceptionForm {...props} existing={original} prefill={prefill} restoreFocus={restoreFocus}
    loading={effective.isError ? <Feedback error={effective.error} retry={props.suspended ? undefined : () => void effective.refetch()} /> : (
      <div role="status"><span className="sr-only">正在读取当日作息…</span><Skeleton className="h-24 w-full" /></div>
    )} />;
}

function ExceptionForm({ day, existing: original, prefill, tags, open, close, onClosed, reload, suspended, restoreFocus, loading }:
  ExceptionEditorProps & { prefill?: EffectiveScheduleDayVO['slots']; restoreFocus: () => boolean; loading: ReactNode }) {
  const { businessDate, startAt, endAt, zoneId: zone } = day;
  const dayStart = formatLocal(startAt, zone), dayEnd = formatLocal(endAt, zone);
  const availableTags = tags.filter(t => !t.disabledAt);
  const [deleting, setDeleting] = useState(false), [existingId, setExistingId] = useState(original?.exceptionId), [draft, setDraft] = useState<ExceptionSlotDTO[]>();
  const deleteBtn = useRef<HTMLButtonElement>(null), cancelBtn = useRef<HTMLButtonElement>(null), fields = useRef<HTMLFieldSetElement>(null), addBtn = useRef<HTMLButtonElement>(null), loadingFocus = useRef<HTMLDivElement>(null);
  const stepFocus = useRef(false), exceptionId = useRef(original?.exceptionId);
  const queryClient = useQueryClient();

  useLayoutEffect(() => { if (stepFocus.current) { stepFocus.current = false; (deleting ? cancelBtn.current : deleteBtn.current)?.focus({ preventScroll: true }); } }, [deleting]);

  const initial = useMemo(() => mergeSlots((prefill ?? []).flatMap(s => s.activityTag ? [{
    start: s.anchoredStart || (!original && Date.parse(s.timeRange.startAt) === Date.parse(startAt)) ? null : localPointForInstant(s.startLocal, s.timeRange.startAt),
    end: s.anchoredEnd || (!original && Date.parse(s.timeRange.endAt) === Date.parse(endAt)) ? null : localPointForInstant(s.endLocal, s.timeRange.endAt),
    activityTagId: s.activityTag.activityTagId, fixedOccupied: s.fixedOccupied,
  }] : [])), [prefill, original, startAt, endAt]);

  const slots = draft ?? initial, invalid = draft ? validateSlots(draft, businessDate, startAt, endAt, zone) : undefined;
  const firstControl = () => fields.current?.querySelector<HTMLElement>(
    'input:not(:disabled), select:not(:disabled), button:not(:disabled)',
  ) ?? (addBtn.current?.disabled === false ? addBtn.current : cancelBtn.current);

  useLayoutEffect(() => {
    if (prefill && document.activeElement === loadingFocus.current) firstControl()?.focus();
  });

  const scope = `schedule-exception-${businessDate}`, blocker = useUnsavedChanges(!!draft);
  const setSlots = (fn: (cur: ExceptionSlotDTO[]) => ExceptionSlotDTO[]) => setDraft(fn(slots));
  const edit = (idx: number, patch: Partial<ExceptionSlotDTO>) => setSlots(cur => cur.map((s, i) => i === idx ? { ...s, ...patch } : s));

  async function refresh(scheduleException: ScheduleExceptionVO | undefined) {
    const key = dayPlanQueryKey(businessDate);
    await queryClient.cancelQueries({ queryKey: key });
    queryClient.setQueryData<ApiResponse<DayPlanVO>>(key, cur => cur && { ...cur, data: { ...cur.data, data: { ...cur.data.data, scheduleException } } });
    void queryClient.invalidateQueries({ queryKey: effectiveScheduleQueryKey(businessDate) });
    void reload().catch(() => {});
  }

  const saveMutation = useMutation({
    scope: { id: scope },
    mutationFn: (next: ExceptionSlotDTO[]) => exceptionId.current ? updateScheduleException(exceptionId.current, { slots: next }) : createScheduleException({ businessDate, slots: next }),
    onSuccess: async r => { const saved = r.data.data; exceptionId.current = saved.exceptionId; setExistingId(saved.exceptionId); setDraft(undefined); await refresh(saved); close(true); },
  });
  const remove = useMutation({ scope: { id: scope }, mutationFn: deleteScheduleException, onSuccess: async () => { await refresh(undefined); close(true); } });

  function addSlot() {
    const tag = availableTags[0];
    if (!tag) return;
    const prev = slots.at(-1);
    let start = prev?.end ?? null;
    if (prev && (!start || start.local === dayEnd)) {
      const prevStart = prev.start ? pointInTime(prev.start, zone) : Date.parse(startAt);
      const split = Math.floor((prevStart + Date.parse(endAt)) / 120_000) * 60_000;
      start = Number.isFinite(split) && split > prevStart
        ? localPointForInstant(formatLocal(new Date(split).toISOString(), zone), new Date(split).toISOString()) : { local: '' };
    }
    setSlots(cur => [...cur.map((s, i) => i === cur.length - 1 ? { ...s, end: start } : s), { start, end: null, activityTagId: tag.activityTagId, fixedOccupied: false }]);
  }

  const busy = remove.isPending || saveMutation.isPending;
  const cancel = () => {
    if (busy) return;
    if (deleting) { stepFocus.current = true; setDeleting(false); remove.reset(); } else { setDraft(undefined); close(false); }
  };

  return <>
    <Dialog title={deleting ? `删除 ${businessDate} 作息例外？` : '调整当日作息'} restoreFocus={restoreFocus} open={open} close={cancel} onClosed={onClosed}
      className="day-schedule-modal" initialFocus={() => firstControl() ?? loadingFocus.current} busy={busy}>
      <div tabIndex={-1} ref={loadingFocus}>
      {!prefill ? loading : (
        <div className="day-schedule-editor">
          {deleting ? <p className="py-2 text-sm text-muted-foreground">删除后恢复使用基础作息模板。</p> : (
            <div className="day-schedule-body">
              <ScheduleDayBar slots={slots} tags={tags} day={day} />
              <FieldSet ref={fields} disabled={suspended || busy} className="day-schedule-fields">
                <div aria-hidden="true" className="day-schedule-columns">
                  <span>时段</span><span>起止时刻</span><span>时长</span><span>活动标签</span><span>锁定</span><span>删除</span>
                </div>
                {slots.map((slot, idx) => {
                  const start = slot.start ? pointInTime(slot.start, zone) : Date.parse(startAt);
                  const end = slot.end ? pointInTime(slot.end, zone) : Date.parse(endAt);
                  const duration = Math.floor((end - start) / 60_000);
                  const selectedTag = tags.find(tag => tag.activityTagId === slot.activityTagId);
                  return <FieldGroup className="day-schedule-row" key={idx}>
                    <span className="day-schedule-index">{idx + 1}</span>
                    <Field className="day-schedule-time-pair">
                      {!slot.start ? <ScheduleAnchor local={dayStart} businessDate={businessDate} label="业务日起点" />
                        : <ExceptionTimeField label={`时段 ${idx + 1} 开始`} businessDate={businessDate} zone={zone} point={slot.start} change={p => edit(idx, { start: p })} />}
                      <span aria-hidden="true">–</span>
                      {!slot.end ? <ScheduleAnchor local={dayEnd} businessDate={businessDate} label="业务日终点" />
                        : <ExceptionTimeField label={`时段 ${idx + 1} 结束`} businessDate={businessDate} zone={zone} point={slot.end} change={p => edit(idx, { end: p })} />}
                    </Field>
                    <span className="day-schedule-duration">{duration > 0 ? displayDuration(duration * 60) : '—'}</span>
                    <Field className="day-schedule-tag">
                      <NativeSelect className="w-full" aria-label={`时段 ${idx + 1} 活动标签`} value={slot.activityTagId}
                        onChange={e => edit(idx, { activityTagId: e.target.value })}>
                        {selectedTag?.disabledAt && <NativeSelectOption value={selectedTag.activityTagId}>{selectedTag.name}</NativeSelectOption>}
                        {availableTags.map(t => <NativeSelectOption value={t.activityTagId} key={t.activityTagId}>{t.name}</NativeSelectOption>)}
                      </NativeSelect>
                    </Field>
                    <label className="day-schedule-fixed">
                      <input type="checkbox" checked={slot.fixedOccupied} onChange={e => edit(idx, { fixedOccupied: e.target.checked })} />
                      <span className="sr-only">固定占用</span>
                      {slot.fixedOccupied ? <Lock aria-hidden /> : <LockOpen aria-hidden />}
                    </label>
                    <Button type="button" variant="ghost" size="icon-sm" className="day-schedule-remove" aria-label={`删除时段 ${idx + 1}`}
                      onClick={() => setSlots(cur => cur.filter((_, i) => i !== idx))}><X aria-hidden /></Button>
                  </FieldGroup>;
                })}
              </FieldSet>
              {invalid && <p role="alert" className="mt-2 text-xs text-[#c2410c]">{invalid}</p>}
              <Feedback error={saveMutation.error} />
            </div>
          )}
          {deleting && <Feedback error={remove.error} />}
          <footer className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#e3dfd7] pt-3">
            <div className="flex items-center gap-2">
              {!deleting && <Button ref={addBtn} type="button" variant="outline" size="sm" disabled={suspended || busy || !availableTags.length} onClick={addSlot}><Plus aria-hidden data-icon="inline-start" />新增时段</Button>}
              {existingId && !deleting && <button ref={deleteBtn} type="button" className="button-danger" disabled={suspended || busy || !!draft}
                onClick={() => { stepFocus.current = true; setDeleting(true); remove.reset(); }}>恢复默认模板</button>}
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <button ref={cancelBtn} type="button" className="button-secondary" onClick={cancel} disabled={busy}>取消</button>
              {deleting && existingId
                ? <Button variant="destructive" size="sm" disabled={suspended || remove.isPending} onClick={() => remove.mutate(existingId)}>确认删除</Button>
                : <button type="button" className="button-primary" disabled={suspended || busy || !draft || !!invalid} onClick={() => { if (draft && !invalid) saveMutation.mutate(draft); }}>{saveMutation.isPending ? '保存中…' : '保存作息'}</button>}
            </div>
          </footer>
        </div>
      )}
      </div>
    </Dialog>
    <UnsavedChanges blocker={blocker} discard={() => setDraft(undefined)} />
  </>;
}

function ScheduleDayBar({ slots, tags, day }: {
  slots: ExceptionSlotDTO[];
  tags: ActivityTagVO[];
  day: BusinessDayVO;
}) {
  const { startAt, endAt, zoneId, businessDate } = day;
  const from = Date.parse(startAt), to = Date.parse(endAt), duration = to - from;
  const segments = slots.flatMap(slot => {
    const start = Math.max(from, slot.start ? pointInTime(slot.start, zoneId) : from);
    const end = Math.min(to, slot.end ? pointInTime(slot.end, zoneId) : to);
    const tag = tags.find(value => value.activityTagId === slot.activityTagId);
    if (!tag || !(end > start) || !(duration > 0)) return [];
    return [{
      name: tag.name,
      color: tagColor(tag),
      left: (start - from) / duration * 100,
      width: (end - start) / duration * 100,
    }];
  });

  return <div className="day-schedule-overview">
    <div className="day-schedule-bar" role="img" aria-label="业务日时段占比">
      {segments.map(({ name, left, width, color }, index) =>
        <span key={index} title={name} style={{ left: `${left}%`, width: `${width}%`, backgroundColor: color }} />)}
    </div>
    <div className="day-schedule-scale" aria-hidden="true">
      {[0, 1, 2, 3, 4].map(value => {
        const local = formatLocal(new Date(from + duration * value / 4).toISOString(), zoneId);
        return <span key={value}>{local.slice(0, 10) > businessDate ? '次日 ' : ''}{local.slice(11)}</span>;
      })}
    </div>
  </div>;
}

function ScheduleAnchor({ local, businessDate, label }: { local: string; businessDate: string; label: string }) {
  return <span className="day-schedule-anchor" title={label}>
    <span className="sr-only">{label} </span>
    <time>{local.slice(11)}</time>
    {local.slice(0, 10) > businessDate && <span className="day-schedule-overnight" aria-label="次日">+1d</span>}
  </span>;
}

function ExceptionTimeField({ label, businessDate, zone, point, change }: { label: string; businessDate: string; zone: string; point: LocalDateTimeDTO; change: (p: LocalDateTimeDTO) => void }) {
  const offsets = possibleOffsets(point.local, zone);
  return <div className="day-schedule-time-field">
    <ChineseBusinessTimeInput compact label={label} businessDate={businessDate} value={point.local} onChange={local => change(point.local === local ? point : { local })} />
    {offsets.length > 1 && <label className="field">重复时刻
      <NativeSelect aria-label={`${label}偏移`} value={point.offsetMinutes ?? ''} onChange={e => change({ local: point.local, offsetMinutes: Number(e.target.value) })}>
        <NativeSelectOption value="" disabled>选择时刻</NativeSelectOption>
        {offsets.map((off, i) => <NativeSelectOption key={off} value={off}>{i === 0 ? '第一次' : '第二次'}（{formatUtcOffset(off)}）</NativeSelectOption>)}
      </NativeSelect>
    </label>}
  </div>;
}
