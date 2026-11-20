import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { createScheduleException, deleteScheduleException, updateScheduleException } from '../../../api/generated/endpoints';
import type { ActivityTagVO, EffectiveScheduleDayVO, ExceptionSlotDTO, ScheduleExceptionVO } from '../../../api/generated/model';
import { Dialog } from '../../../components/common/Dialog';
import { Feedback } from '../../../components/common/Feedback';
import { TransportError } from '../../../lib/http';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';

export function ExceptionEditor({ day, existing, tags, close, reload }: {
  day: EffectiveScheduleDayVO; existing?: ScheduleExceptionVO; tags: ActivityTagVO[];
  close: () => void; reload: () => Promise<void>;
}) {
  const availableTags = tags.filter((tag) => !tag.disabledAt);
  const [deleting, setDeleting] = useState(false);
  const [mustRead, setMustRead] = useState(false);
  const [slots, setSlots] = useState<ExceptionSlotDTO[]>(() => day.slots.map((slot, index) => ({
    start: slot.anchoredStart || index === 0 ? null : { local: slot.startLocal.slice(0, 16) },
    end: slot.anchoredEnd || index === day.slots.length - 1 ? null : { local: slot.endLocal.slice(0, 16) },
    activityTagId: slot.activityTag.activityTagId, activityName: slot.activityName, fixedOccupied: slot.fixedOccupied,
  })));
  const idempotency = useIdempotencyKey();
  const save = useMutation({
    mutationFn: async () => {
      if (deleting && existing) {
        const version = { baseVersion: existing.version };
        await deleteScheduleException(existing.exceptionId, version, idempotency.headers(['delete', version]));
      } else if (existing) {
        const payload = { baseVersion: existing.version, slots };
        await updateScheduleException(existing.exceptionId, payload, idempotency.headers(payload));
      } else {
        const payload = { businessDate: day.businessDate, slots };
        await createScheduleException(payload, idempotency.headers(payload));
      }
    },
    onSuccess: async () => { await reload(); close(); },
    onError: (error) => { if (error instanceof TransportError && error.uncertain) setMustRead(true); },
  });
  function edit(index: number, update: Partial<ExceptionSlotDTO>) {
    setSlots((current) => current.map((slot, offset) => offset === index ? { ...slot, ...update } : slot));
    save.reset();
  }
  return <Dialog title={deleting ? `删除 ${day.businessDate} 作息例外？` : existing ? '编辑作息例外' : '新建作息例外'}
    close={close} busy={save.isPending}>
    <p>{day.businessDate} · {deleting ? '删除后，该业务日期恢复使用周模板。' : '从该日有效作息编辑整日例外。'}</p>
    {!deleting && <fieldset disabled={save.isPending || mustRead} className="stack">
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
    <Feedback error={save.error} />
    {mustRead && <button className="button-secondary" onClick={async () => { await reload(); setMustRead(false); }}>读回日期作息</button>}
    <div className="row justify-end">
      {existing && !deleting && <button className="button-danger mr-auto" disabled={save.isPending || mustRead}
        onClick={() => { setDeleting(true); save.reset(); }}>删除作息例外</button>}
      <button className="button-secondary" onClick={deleting ? () => { setDeleting(false); save.reset(); } : close} disabled={save.isPending}>取消</button>
      <button className={deleting ? 'button-danger' : 'button-primary'} disabled={!slots.length || save.isPending || mustRead}
        onClick={() => save.mutate()}>{deleting ? '确认删除' : '保存例外'}</button>
    </div>
  </Dialog>;
}
