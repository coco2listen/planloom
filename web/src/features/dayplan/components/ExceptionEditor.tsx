import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';
import { createScheduleException, deleteScheduleException, updateScheduleException, useGetEffectiveSchedule } from '../../schedule/api/schedule';
import { createScheduleExceptionSchema, deleteScheduleExceptionParamsSchema, updateScheduleExceptionSchema } from '../../schedule/api/validation';
import type { ActivityTagVO, CreateScheduleExceptionDTO, DeleteScheduleExceptionParams, EffectiveScheduleDayVO, ExceptionSlotDTO, ScheduleExceptionVO, UpdateScheduleExceptionDTO } from '../../schedule/types/schedule';
import { ContractFormFeedback } from '../../../components/common/ContractFormFeedback';
import { Dialog } from '../../../components/common/Dialog';
import { Feedback } from '../../../components/common/Feedback';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { Button } from '../../../components/ui/button';
import { formatUtcOffset, localPointForInstant, possibleOffsets } from '../../../lib/business-time';
import type { LocalDateTimeDTO } from '../../../types/business-time';
import { ProblemError } from '../../../lib/http';
import { getWorkspaceAdmission } from '../../../app/workspace-admission';
import { getDayPlan } from '../api/dayplan';
import type { BusinessDayVO } from '../types/dayplan';
import { formatLocal } from '../../../lib/business-time';

type ExceptionChange =
  | { kind: 'create'; payload: CreateScheduleExceptionDTO }
  | { kind: 'update'; id: string; payload: UpdateScheduleExceptionDTO }
  | { kind: 'delete'; id: string; payload: DeleteScheduleExceptionParams };

type ExceptionEditorProps = {
  suspended: boolean;
  day: BusinessDayVO; existing?: ScheduleExceptionVO; tags: ActivityTagVO[];
  open: boolean; close: (saved?: boolean) => void; onClosed: () => void; reload: () => Promise<void>; readLatest: () => Promise<unknown>;
};

function sameExceptionSlots(draft: ExceptionSlotDTO[], saved: ScheduleExceptionVO, startAt: string, endAt: string, zone: string) {
  const requested = draft.map(slot => [
    slot.start ? pointInTime(slot.start, zone) : Date.parse(startAt),
    slot.end ? pointInTime(slot.end, zone) : Date.parse(endAt),
    slot.activityTagId, slot.fixedOccupied, slot.start === null, slot.end === null,
  ]);
  const current = saved.slots.map(slot => [
    Date.parse(slot.timeRange.startAt), Date.parse(slot.timeRange.endAt), slot.activityTag?.activityTagId,
    slot.fixedOccupied, slot.anchoredStart, slot.anchoredEnd,
  ]);
  return JSON.stringify(requested) === JSON.stringify(current);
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
  const [prefill, setPrefill] = useState(original?.slots);
  const effective = useGetEffectiveSchedule(day.businessDate, !original);
  // 首次读回只用于预填。后台更新期间继续保留表单及草稿。
  if (!prefill && effective.isSuccess && !effective.isFetching) {
    setPrefill(effective.data?.slots ?? []);
  }
  return <ExceptionForm {...props} existing={original} prefill={prefill} restoreFocus={restoreFocus}
    loading={effective.isError ? <Feedback error={effective.error}
      retry={props.suspended ? undefined : () => void effective.refetch()} />
      : <p role="status">正在读取当日作息…</p>} />;
}

function ExceptionForm({ day, existing: original, prefill, tags, open, close, onClosed, reload, readLatest, suspended, restoreFocus, loading }:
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
  const workspace = useRef(getWorkspaceAdmission().workspace?.path);
  const [observed, setObserved] = useState<{ exception?: ScheduleExceptionVO | null; message: string; canSave: boolean }>();
  const recovery = useWriteReadBack(async () => {
    if (!workspace.current || workspace.current !== getWorkspaceAdmission().workspace?.path) throw new Error('请切回原规划空间。');
    const exception = (await getDayPlan(businessDate)).data.data.scheduleException;
    if (workspace.current !== getWorkspaceAdmission().workspace?.path) throw new Error('请切回原规划空间。');
    const describe = exception ? `当前有作息例外。版本 ${exception.version} · ${exception.changedSlotSummary.join('；')}`
      : '当前无作息例外。';
    const matches = exception && !deleting && sameExceptionSlots(fields.getValues('slots'), exception, startAt, endAt, zone);
    const canSave = original ? exception?.exceptionId === original.exceptionId && exception.editable && !matches : !exception;
    const result = isUncertainWrite(save.error) ? '原请求结果仍待核实。' : '已读回当前版本。';
    setObserved({ exception, message: `${describe} ${result}`, canSave });
    save.reset();
    void readLatest().catch(() => {});
  });
  const fields = useForm<CreateScheduleExceptionDTO>({
    resolver: zodResolver(createScheduleExceptionSchema),
    values: {
      businessDate,
      slots: (prefill ?? []).flatMap(slot => slot.activityTag ? [{
        start: slot.anchoredStart || (!original && Date.parse(slot.timeRange.startAt) === Date.parse(startAt))
          ? null : localPointForInstant(slot.startLocal, slot.timeRange.startAt),
        end: slot.anchoredEnd || (!original && Date.parse(slot.timeRange.endAt) === Date.parse(endAt))
          ? null : localPointForInstant(slot.endLocal, slot.timeRange.endAt),
        activityTagId: slot.activityTag.activityTagId,
        fixedOccupied: slot.fixedOccupied,
      }] : []),
    },
  });
  const slots = fields.watch('slots');

  function setSlots(update: (current: ExceptionSlotDTO[]) => ExceptionSlotDTO[]) {
    fields.setValue('slots', update(fields.getValues('slots')), { shouldDirty: true });
    fields.clearErrors('slots');
  }

  const save = useMutation({
    mutationFn: async (change: ExceptionChange) => {
      switch (change.kind) {
        case 'create': await createScheduleException(change.payload); break;
        case 'update': await updateScheduleException(change.id, updateScheduleExceptionSchema.parse(change.payload)); break;
        case 'delete': await deleteScheduleException(change.id, deleteScheduleExceptionParamsSchema.parse(change.payload)); break;
      }
    },
    onSuccess: async () => { await reload(); close(true); },
    onError: recovery.requireFor,
  });
  const needsRead = isUncertainWrite(save.error) || save.error instanceof ProblemError && save.error.problem.code === 'VERSION_CONFLICT';

  function submit() {
    if (suspended || needsRead || save.isPending || observed?.canSave === false) return;
    const version = observed?.exception?.version ?? original?.version;
    if (deleting && original) {
      save.mutate({ kind: 'delete', id: original.exceptionId, payload: { baseVersion: version ?? original.version } });
      return;
    }
    void fields.handleSubmit((payload) => {
      if (original) {
        save.mutate({ kind: 'update', id: original.exceptionId, payload: { baseVersion: version ?? original.version, slots: payload.slots } });
      } else {
        save.mutate({ kind: 'create', payload });
      }
    })();
  }

  function edit(index: number, update: Partial<ExceptionSlotDTO>) {
    setSlots((current) => current.map((slot, offset) => offset === index ? { ...slot, ...update } : slot));
    save.reset();
  }
  function addSlot() {
    const tag = availableTags[0];
    if (!tag) return;
    const previous = slots.at(-1);
    let start = previous?.end ?? null;
    if (previous && (!start || start.local === dayEnd)) {
      // 拆分上一时段，为新增时段留下业务日终点之前的时间。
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
    save.reset();
  }

  function cancel() {
    if (save.isPending || recovery.reading) return;
    if (deleting && !needsRead && !observed) {
      stepFocus.current = true;
      setDeleting(false);
      save.reset();
    } else close();
  }

  return <Dialog title={deleting ? `删除 ${businessDate} 作息例外？` : '调整当日作息'} restoreFocus={restoreFocus}
    open={open} close={cancel} onClosed={onClosed} initialFocus={() => cancelButton.current}
    busy={save.isPending || recovery.reading}>
    {!prefill ? loading : <>
      <p>{businessDate}{deleting && ' · 删除后恢复使用星期覆盖或基础模板。'}</p>
      {!deleting && <fieldset disabled={suspended || save.isPending || needsRead || observed?.canSave === false} className="stack">
        {slots.map((slot, index) => <div className="day-schedule-slot" key={index}>
          <ExceptionTimeField side="开始" index={index} point={slot.start} zone={zone} businessDate={businessDate}
            anchorLocal={dayStart}
            change={start => edit(index, { start })} />
          <ExceptionTimeField side="结束" index={index} point={slot.end} zone={zone} businessDate={businessDate}
            anchorLocal={dayEnd}
            change={end => edit(index, { end })} />
          <label className="field"><span>活动标签</span><select aria-label={`例外时段 ${index + 1} 活动标签`} value={slot.activityTagId}
            onChange={(event) => edit(index, { activityTagId: event.target.value })}>
            {availableTags.map((tag) => <option value={tag.activityTagId} key={tag.activityTagId}>{tag.name}</option>)}
          </select></label>
          <label className="row"><input type="checkbox" checked={slot.fixedOccupied}
            onChange={(event) => edit(index, { fixedOccupied: event.target.checked })} />固定占用</label>
          <button type="button" className="button-secondary" aria-label={`删除例外时段 ${index + 1}`} disabled={slots.length === 1}
            onClick={() => setSlots((current) => {
              const restored = current.filter((_, offset) => offset !== index);
              return restored.map((entry, offset) => ({ ...entry, start: offset === 0 ? null : entry.start,
                end: offset === restored.length - 1 ? null : entry.end }));
            })}>删除</button>
        </div>)}
        <div><Button variant="outline" disabled={!availableTags.length} onClick={addSlot}>新增时段</Button></div>
      </fieldset>}
      <ContractFormFeedback errors={fields.formState.errors} labels={{ businessDate: '业务日期', slots: '作息时段' }} />
      <Feedback error={save.error} />
      <Feedback error={recovery.error} />
      {observed && <p role="status">{observed.message}</p>}
      {needsRead && <button className="button-secondary" disabled={recovery.reading}
        onClick={() => void recovery.read()}>读回日期作息</button>}
    </>}
    <div className="row justify-end">
      {prefill && original && !deleting && <button ref={deleteButton} className="button-danger mr-auto" disabled={suspended || save.isPending || needsRead || observed?.canSave === false}
        onClick={() => { stepFocus.current = true; setDeleting(true); save.reset(); }}>删除作息例外</button>}
      <button ref={cancelButton} className="button-secondary" onClick={cancel} disabled={save.isPending || recovery.reading}>取消</button>
      {prefill && <Button variant={deleting ? 'destructive' : 'default'}
        disabled={suspended || (!deleting && !slots.length) || save.isPending || needsRead || observed?.canSave === false}
        onClick={submit}>{deleting ? '确认删除' : '保存例外'}</Button>}
    </div>
  </Dialog>;
}

function pointInTime(point: LocalDateTimeDTO, zone: string) {
  const offset = point.offsetMinutes ?? possibleOffsets(point.local, zone)[0];
  return Date.parse(point.local + ':00Z') - offset * 60_000;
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
      <select aria-label={label + '偏移'} value={point.offsetMinutes ?? offsets[0]}
        onChange={event => change({ local: point.local, offsetMinutes: Number(event.target.value) })}>
        {offsets.map((offset, index) => <option key={offset} value={offset}>
          {index === 0 ? '第一次' : '第二次'}（{formatUtcOffset(offset)}）
        </option>)}
      </select>
    </label>}
  </div>;
}
