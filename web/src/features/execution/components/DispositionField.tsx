import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { LastChange } from '../../../types/api';
import { formatLocal } from '../../../lib/business-time';
import type { DayForm } from '../../dayplan/components/DayDialog';
import type { DispositionVO } from '../types/execution';

const labels: Record<DispositionVO['kind'], string> = {
  CONTINUE: '继续', DEFER: '延期', PAUSE: '暂停', CANCEL: '取消',
};

type Edit = { kind: DispositionVO['kind'] | ''; date: string };

function sourceLabel(source: LastChange, zone: string) {
  const [date, time] = formatLocal(source.changedAt, zone).split('T');
  const [, month, day] = date.split('-').map(Number);
  const channel = source.channel === 'MCP' ? (source.clientLabel ?? 'AI') + ' 经 MCP'
    : source.channel === 'WEB' ? 'Web' : '系统';
  return month + '月' + day + '日 ' + time + ' · ' + channel;
}

export function DispositionField({ value, source, zone, disabled, run, command }: {
  value?: DispositionVO;
  source?: LastChange;
  zone: string;
  disabled: boolean;
  run: (action: DayForm) => void;
  command: (proposed: DispositionVO | null) => Pick<DayForm, 'prepare' | 'submit' | 'readResult'>;
}) {
  const group = useId();
  const [edit, setEdit] = useState<Edit>();
  const kind = edit?.kind ?? value?.kind ?? '';
  const date = edit ? edit.date : value?.notBeforeDate ?? '';
  const changed = kind !== (value?.kind ?? '') || date !== (value?.notBeforeDate ?? '');

  function save() {
    run({
      title: '保存处置意愿',
      submitLabel: '保存',
      ...command(kind ? { kind, notBeforeDate: date || null } : null),
      afterSave: () => setEdit(undefined),
    });
  }

  return (
    <div className="day-detail-field day-disposition-field">
      <label htmlFor={group + '-value'}>处置意愿</label>
      <div className="day-disposition-inputs">
        <div className="day-disposition-select">
          <select id={group + '-value'} value={kind} disabled={disabled}
            onChange={event => {
              const next = event.currentTarget.value as Edit['kind'];
              setEdit({ kind: next, date: next === 'DEFER' ? date : '' });
            }}>
            <option value="">未填写</option>
            {(Object.keys(labels) as DispositionVO['kind'][]).map(entry => <option key={entry} value={entry}>{labels[entry]}</option>)}
          </select>
          <ChevronDown size={14} aria-hidden />
        </div>
        {kind === 'DEFER' && <label>不早于
          <input type="date" value={date} disabled={disabled} onChange={event =>
            setEdit({ kind, date: event.currentTarget.value })} />
        </label>}
        {edit && changed && <button type="button" className="day-link" disabled={disabled}
          onClick={save}>保存处置意愿</button>}
        {source && <small className="day-feedback-hint day-disposition-source">最近修改 {sourceLabel(source, zone)}</small>}
      </div>
    </div>
  );
}
