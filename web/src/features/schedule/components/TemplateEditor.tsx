import { useMutation } from '@tanstack/react-query';
import { Info, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { queryClient } from '../../../app/providers';
import { Dialog } from '../../../components/common/Dialog';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { saveScheduleTemplate, schedulePageQueryKey, scheduleVersionsQueryKey } from '../api/schedule';
import { saveScheduleTemplateSchema } from '../api/validation';
import type { ActivityTagVO, SaveScheduleTemplateDTO, SchedulePageVO, ScheduleTemplateSlotDTO, ScheduleTemplateSlotVO } from '../types/schedule';
import { weekdayOf, weekdays } from './schedulePresentation';

const examples = [
  ['23:00', '07:00', '睡眠'],
  ['09:00', '12:00', '学习'],
  ['12:00', '13:00', '用餐'],
];

const occupationHelp = '这段时间有固定安排（如上班），AI 规划不会在这里安排任务，也不能手动排入任务；不计入可分配时间';

const blankSlot = (): ScheduleTemplateSlotDTO => ({ startTime: '', endTime: '', activityTagId: '', fixedOccupied: false });
const activeSlots = (slots: ScheduleTemplateSlotDTO[]) =>
  slots.filter(slot => slot.startTime || slot.endTime || slot.activityTagId || slot.activityName || slot.fixedOccupied);

function toDraft({ startTime, endTime, activityTag, activityName, fixedOccupied }: ScheduleTemplateSlotVO): ScheduleTemplateSlotDTO {
  return { startTime, endTime, activityTagId: activityTag.activityTagId, activityName, fixedOccupied };
}

export function TemplateEditor({ page, suspended = false, onSaved, guide = false }: {
  page: SchedulePageVO;
  suspended?: boolean;
  onSaved: () => void | Promise<void>;
  guide?: boolean;
}) {
  const [baseSlots, setBase] = useState(() => page.template?.baseSlots.length ? page.template.baseSlots.map(toDraft) : examples.map(blankSlot));
  const [weekdayOverrides, setOverrides] = useState(() => page.template?.weekdayOverrides.map(override => ({ weekday: override.weekday, slots: override.slots.map(toDraft) })) ?? []);
  const [adding, setAdding] = useState(false);
  const [weekday, setWeekday] = useState('');
  const [today, setToday] = useState<SaveScheduleTemplateDTO['todayRemaining']>('USE_NEW');
  const [confirm, setConfirm] = useState<SaveScheduleTemplateDTO>();
  const [invalid, setInvalid] = useState('');
  const key = useIdempotencyKey();
  const recovery = useWriteReadBack(() => queryClient.refetchQueries({ queryKey: schedulePageQueryKey() }, { throwOnError: true }));
  const save = useMutation({
    mutationFn: (payload: SaveScheduleTemplateDTO) => saveScheduleTemplate(payload, key.headers(payload).headers),
    onError: (error) => {
      setConfirm(undefined);
      recovery.requireFor(error);
    },
    onSuccess: async () => {
      setConfirm(undefined);
      key.clear();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: schedulePageQueryKey() }),
        queryClient.invalidateQueries({ queryKey: scheduleVersionsQueryKey() }),
        queryClient.invalidateQueries({ predicate: query => String(query.queryKey[0]).startsWith('/api/days/') }),
      ]);
      await onSaved();
    },
  });
  const retry = isUncertainWrite(save.error) ? save.variables : undefined;
  const busy = save.isPending || recovery.reading;
  const disabled = suspended || busy || !!retry;
  const payload = {
    baseSlots: activeSlots(baseSlots),
    weekdayOverrides: weekdayOverrides.map(override => ({ ...override, slots: activeSlots(override.slots) })),
  };

  function submit() {
    if (retry) {
      save.mutate(retry);
      return;
    }
    if (guide && !payload.baseSlots.length && !payload.weekdayOverrides.some(override => override.slots.length)) {
      setInvalid('请至少保存一个作息时段。');
      return;
    }
    const parsed = saveScheduleTemplateSchema.safeParse(payload);
    if (!parsed.success) {
      setInvalid('请补齐每个已填写时段的起止时间和活动标签，时间格式为 HH:mm。');
      return;
    }
    setInvalid('');
    setToday('USE_NEW');
    if (page.todayHasException) save.mutate(parsed.data);
    else setConfirm(parsed.data);
  }

  return <div className="template-grid">
    <div className="stack">
      <section className="panel stack">
        <h2 className="section-title">基础模板</h2>
        <SlotRows label="基础模板" slots={baseSlots} tags={page.activityTags} onChange={setBase} disabled={disabled} examplesEnabled={!page.template} />
      </section>
      <section className="panel stack">
        {!adding && !weekdayOverrides.length ? <div>
          <Button type="button" variant="outline" disabled={disabled} onClick={() => setAdding(true)}>
            <Plus data-icon="inline-start" aria-hidden="true" />添加星期覆盖
          </Button>
        </div> : <>
          <h2 className="section-title">星期覆盖</h2>
          {weekdayOverrides.map(override => <details key={override.weekday}>
            <summary>{weekdays[override.weekday - 1]}</summary>
            <SlotRows label={weekdays[override.weekday - 1]} slots={override.slots} tags={page.activityTags} disabled={disabled}
              onChange={slots => setOverrides(current => current.map(item => item.weekday === override.weekday ? { ...item, slots } : item))} />
            <Button variant="ghost" type="button" disabled={disabled}
              onClick={() => setOverrides(current => current.filter(item => item.weekday !== override.weekday))}>
              移除{weekdays[override.weekday - 1]}覆盖
            </Button>
          </details>)}
          {adding && <div className="row template-actions">
            <label className="field"><span>选择星期</span><select value={weekday} disabled={disabled} onChange={event => setWeekday(event.target.value)}>
              <option value="">请选择</option>
              {weekdays.map((name, index) => <option key={name} value={index + 1}
                disabled={weekdayOverrides.some(item => item.weekday === index + 1)}>{name}</option>)}
            </select></label>
            <Button type="button" variant="outline" disabled={disabled || !weekday} onClick={() => {
              setOverrides(current => [...current, { weekday: Number(weekday), slots: [blankSlot()] }]);
              setAdding(false);
              setWeekday('');
            }}>添加</Button>
          </div>}
          {!adding && weekdayOverrides.length < 7 && <div>
            <Button type="button" variant="outline" disabled={disabled} onClick={() => setAdding(true)}>添加星期覆盖</Button>
          </div>}
        </>}
      </section>
      {invalid && <p role="alert">{invalid}</p>}
      <Feedback error={save.error ?? recovery.error} />
      {recovery.required && <div><Button type="button" variant="outline" disabled={busy}
        onClick={() => void recovery.read()}>读回作息</Button></div>}
      <div><Button type="button" disabled={suspended || busy || recovery.required} onClick={submit}>
        {retry ? '按原请求重试' : guide ? '保存并下一步' : '保存作息'}
      </Button></div>
    </div>
    <aside className="panel stack template-preview" aria-label="模板预览">
      <h2 className="section-title">预览与未来 7 天</h2>
      <section aria-label="编辑中的基础模板">
        <h3 className="schedule-caption">编辑中的基础模板</h3>
        <PreviewSlots slots={payload.baseSlots} tags={page.activityTags} />
      </section>
      {page.nextSevenDays.map(day => {
        const dayOfWeek = weekdayOf(day.businessDate);
        const override = payload.weekdayOverrides.find(item => item.weekday === dayOfWeek);
        const exception = page.exceptions.upcoming.some(item => item.businessDate === day.businessDate);
        const slots = (override?.slots ?? payload.baseSlots).filter(slot => slot.startTime && slot.endTime && slot.activityTagId);
        return <details key={day.businessDate}>
          <summary>{day.businessDate} · {weekdays[dayOfWeek - 1]} · {exception ? '作息例外' : override ? '星期覆盖' : '基础模板'}</summary>
          {exception ? <ul>{day.slots.map(slot => <li key={slot.timeRange.startAt}>
            {slot.startLocal.slice(11, 16)}–{slot.endLocal.slice(11, 16)} {slot.activityName ?? slot.activityTag?.name ?? '未安排'}
          </li>)}</ul> : <PreviewSlots slots={slots} tags={page.activityTags} />}
        </details>;
      })}
    </aside>
    {confirm && <Dialog title="今天剩余时间" close={() => setConfirm(undefined)} busy={busy}>
      <fieldset className="stack">
        <legend>今天剩余时间如何安排？</legend>
        <label className="row"><input type="radio" name="today" checked={today === 'USE_NEW'} onChange={() => setToday('USE_NEW')} />改用新模板</label>
        <label className="row"><input type="radio" name="today" checked={today === 'KEEP_OLD'} onChange={() => setToday('KEEP_OLD')} />保持旧作息、明天起用新模板</label>
      </fieldset>
      <div className="row justify-end">
        <Button type="button" variant="outline" onClick={() => setConfirm(undefined)} disabled={busy}>取消</Button>
        <Button type="button" disabled={busy} onClick={() => save.mutate({ ...confirm, todayRemaining: today })}>确认保存</Button>
      </div>
    </Dialog>}
  </div>;
}

function PreviewSlots({ slots, tags }: { slots: ScheduleTemplateSlotDTO[]; tags: ActivityTagVO[] }) {
  const complete = slots.filter(slot => slot.startTime && slot.endTime && slot.activityTagId);
  return <ul className="schedule-slot-list">
    {complete.map((slot, index) => <li key={index}>
      <span>{slot.startTime}–{slot.endTime <= slot.startTime && '次日 '}{slot.endTime}</span>
      <span>{slot.activityName || tags.find(tag => tag.activityTagId === slot.activityTagId)?.name}
        {slot.fixedOccupied && ' · 固定占用'}</span>
    </li>)}
    {!complete.length && <li>未安排</li>}
  </ul>;
}

function SlotRows({ label, slots, tags, onChange, disabled, examplesEnabled }: {
  label: string; slots: ScheduleTemplateSlotDTO[]; tags: ActivityTagVO[]; disabled: boolean; examplesEnabled?: boolean;
  onChange: (slots: ScheduleTemplateSlotDTO[]) => void;
}) {
  function edit(index: number, change: Partial<ScheduleTemplateSlotDTO>) {
    onChange(slots.map((slot, offset) => offset === index ? { ...slot, ...change } : slot));
  }
  return <>
    <div className="template-table-wrap">
      <table className="template-table" aria-label={label + '时段'}>
        <thead><tr><th>开始</th><th>结束</th><th>活动标签</th><th>具体名称</th>
          <th>固定占用 <Info size={14} tabIndex={0} role="img" aria-label={occupationHelp}><title>{occupationHelp}</title></Info></th>
          <th><span className="sr-only">操作</span></th></tr></thead>
        <tbody>{slots.map((slot, index) => {
          const example = examplesEnabled ? examples[index] : undefined;
          const description = label + '时段 ' + (index + 1);
          return <tr key={index}>
            <td><Input aria-label={description + ' 开始'} value={slot.startTime} placeholder={example?.[0] ?? 'HH:mm'} maxLength={5}
              disabled={disabled} onChange={event => edit(index, { startTime: event.target.value })} /></td>
            <td><Input aria-label={description + ' 结束'} value={slot.endTime} placeholder={example?.[1] ?? 'HH:mm'} maxLength={5}
              disabled={disabled} onChange={event => edit(index, { endTime: event.target.value })} /></td>
            <td><select aria-label={description + ' 活动标签'} value={slot.activityTagId} disabled={disabled}
              onChange={event => edit(index, { activityTagId: event.target.value })}>
              <option value="" disabled>{example?.[2] ?? '请选择'}</option>
              {tags.filter(tag => !tag.disabledAt || tag.activityTagId === slot.activityTagId).map(tag =>
                <option key={tag.activityTagId} value={tag.activityTagId}>{tag.name}</option>)}
            </select></td>
            <td><Input aria-label={description + ' 具体名称'} value={slot.activityName ?? ''} maxLength={200}
              disabled={disabled} onChange={event => edit(index, { activityName: event.target.value })} /></td>
            <td><input type="checkbox" aria-label={description + ' 固定占用'} checked={slot.fixedOccupied} disabled={disabled}
              onChange={event => edit(index, { fixedOccupied: event.target.checked })} /></td>
            <td><Button type="button" size="icon-sm" variant="ghost" aria-label={'删除' + description} disabled={disabled}
              onClick={() => onChange(slots.filter((_, offset) => offset !== index))}><Trash2 aria-hidden="true" /></Button></td>
          </tr>;
        })}</tbody>
      </table>
    </div>
    <div><Button type="button" variant="outline" disabled={disabled} onClick={() => onChange([...slots, blankSlot()])}>
      <Plus data-icon="inline-start" aria-hidden="true" />添加时段
    </Button></div>
  </>;
}
