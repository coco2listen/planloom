import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';
import { createScheduleException, deleteScheduleException, updateScheduleException } from '../../../api/generated/endpoints';
import { CreateScheduleExceptionBody, DeleteScheduleExceptionQueryParams, UpdateScheduleExceptionBody } from '../../../api/generated/validation';
import type { ActivityTagVO, CreateScheduleExceptionDTO, DeleteScheduleExceptionParams, EffectiveScheduleDayVO, ExceptionSlotDTO, ScheduleExceptionVO, UpdateScheduleExceptionDTO } from '../../../api/generated/model';
import { ContractFormFeedback } from '../../../components/common/ContractFormFeedback';
import { Dialog } from '../../../components/common/Dialog';
import { Feedback } from '../../../components/common/Feedback';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { Button } from '../../../components/ui/button';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';

type ExceptionChange =
  | { kind: 'create'; payload: CreateScheduleExceptionDTO }
  | { kind: 'update'; id: string; payload: UpdateScheduleExceptionDTO }
  | { kind: 'delete'; id: string; payload: DeleteScheduleExceptionParams };

export function ExceptionEditor({ day, existing, tags, close, reload, readLatest }: {
  day: EffectiveScheduleDayVO; existing?: ScheduleExceptionVO; tags: ActivityTagVO[];
  close: () => void; reload: () => Promise<void>; readLatest: () => Promise<unknown>;
}) {
  const availableTags = tags.filter((tag) => !tag.disabledAt);
  const [deleting, setDeleting] = useState(false);
  const [original] = useState(existing);
  const recovery = useWriteReadBack(readLatest);
  const fields = useForm<CreateScheduleExceptionDTO>({
    resolver: zodResolver(CreateScheduleExceptionBody),
    defaultValues: {
      businessDate: day.businessDate,
      slots: day.slots.map((slot, index) => ({
        start: slot.anchoredStart || index === 0 ? null : { local: slot.startLocal.slice(0, 16) },
        end: slot.anchoredEnd || index === day.slots.length - 1 ? null : { local: slot.endLocal.slice(0, 16) },
        activityTagId: slot.activityTag.activityTagId,
        activityName: slot.activityName,
        fixedOccupied: slot.fixedOccupied,
      })),
    },
  });
  const slots = fields.watch('slots');

  function setSlots(update: (current: ExceptionSlotDTO[]) => ExceptionSlotDTO[]) {
    fields.setValue('slots', update(fields.getValues('slots')), { shouldDirty: true });
    fields.clearErrors('slots');
  }

  const idempotency = useIdempotencyKey();
  const save = useMutation({
    mutationFn: async (change: ExceptionChange) => {
      const headers = idempotency.headers(change);
      switch (change.kind) {
        case 'create': await createScheduleException(change.payload, headers); break;
        case 'update': await updateScheduleException(change.id, UpdateScheduleExceptionBody.parse(change.payload), headers); break;
        case 'delete': await deleteScheduleException(change.id, DeleteScheduleExceptionQueryParams.parse(change.payload), headers); break;
      }
    },
    onSuccess: async () => { await reload(); close(); },
    onError: recovery.requireFor,
  });
  const retry = isUncertainWrite(save.error) ? save.variables : undefined;

  function submit() {
    if (retry) return save.mutate(retry);
    if (deleting && original) {
      save.mutate({ kind: 'delete', id: original.exceptionId, payload: { baseVersion: original.version } });
      return;
    }
    void fields.handleSubmit((payload) => {
      if (original) {
        save.mutate({ kind: 'update', id: original.exceptionId, payload: { baseVersion: original.version, slots: payload.slots } });
      } else {
        save.mutate({ kind: 'create', payload });
      }
    })();
  }

  function edit(index: number, update: Partial<ExceptionSlotDTO>) {
    setSlots((current) => current.map((slot, offset) => offset === index ? { ...slot, ...update } : slot));
    save.reset();
  }
  return <Dialog title={deleting ? `删除 ${day.businessDate} 作息例外？` : original ? '编辑作息例外' : '新建作息例外'}
    close={close} busy={save.isPending || recovery.reading}>
    <p>{day.businessDate} · {deleting ? '删除后，该业务日期恢复使用周模板。' : '从该日有效作息编辑整日例外。'}</p>
    {!deleting && <fieldset disabled={save.isPending || !!retry} className="stack">
      {slots.map((slot, index) => <div className="schedule-slot-form" key={index}>
        <label className="field"><span>开始</span>{slot.start === null && index === 0 ? <span>业务日起点</span> :
          <input aria-label={`例外时段 ${index + 1} 开始`} type="datetime-local" value={slot.start?.local ?? ''}
            onChange={(event) => edit(index, { start: { local: event.target.value } })} />}</label>
        <label className="field"><span>结束</span>{slot.end === null && index === slots.length - 1 ? <span>业务日终点</span> :
          <input aria-label={`例外时段 ${index + 1} 结束`} type="datetime-local" value={slot.end?.local ?? ''}
            onChange={(event) => edit(index, { end: { local: event.target.value } })} />}</label>
        <label className="field"><span>活动标签</span><select aria-label={`例外时段 ${index + 1} 活动标签`} value={slot.activityTagId}
          onChange={(event) => edit(index, { activityTagId: event.target.value })}>
          {availableTags.map((tag) => <option value={tag.activityTagId} key={tag.activityTagId}>{tag.name}</option>)}
        </select></label>
        <label className="field"><span>具体名称</span><input value={slot.activityName ?? ''} maxLength={200}
          onChange={(event) => edit(index, { activityName: event.target.value || null })} /></label>
        <label className="row"><input type="checkbox" checked={slot.fixedOccupied}
          onChange={(event) => edit(index, { fixedOccupied: event.target.checked })} />固定占用</label>
        <button className="button-secondary" aria-label={`删除例外时段 ${index + 1}`} disabled={slots.length === 1}
          onClick={() => setSlots((current) => {
            const restored = current.filter((_, offset) => offset !== index);
            return restored.map((entry, offset) => ({ ...entry, start: offset === 0 ? null : entry.start,
              end: offset === restored.length - 1 ? null : entry.end }));
          })}>删除</button>
      </div>)}
      <div><button className="button-secondary" disabled={!availableTags.length} onClick={() => {
        const local = day.slots.at(-1)?.endLocal.slice(0, 16) ?? day.businessDate + 'T00:00';
        const newStart = { local };
        setSlots((current) => [...current.map((slot, offset) => offset === current.length - 1 ? { ...slot, end: newStart } : slot), {
          start: current.length ? newStart : null, end: null, activityTagId: availableTags[0].activityTagId, fixedOccupied: false,
        }]);
      }}>新增时段</button></div>
    </fieldset>}
    <ContractFormFeedback errors={fields.formState.errors} labels={{ businessDate: '业务日期', slots: '作息时段' }} />
    <Feedback error={save.error} />
    <Feedback error={recovery.error} />
    {recovery.required && <button className="button-secondary" disabled={recovery.reading}
      onClick={() => void recovery.read()}>读回日期作息</button>}
    <div className="row justify-end">
      {original && !deleting && <button className="button-danger mr-auto" disabled={save.isPending || !!retry}
        onClick={() => { setDeleting(true); save.reset(); }}>删除作息例外</button>}
      <button className="button-secondary" onClick={deleting && !retry ? () => { setDeleting(false); save.reset(); } : close} disabled={save.isPending}>取消</button>
      <Button variant={deleting ? 'destructive' : 'default'} disabled={!slots.length || save.isPending || recovery.required}
        onClick={submit}>{retry ? '按原请求重试' : deleting ? '确认删除' : '保存例外'}</Button>
    </div>
  </Dialog>;
}
