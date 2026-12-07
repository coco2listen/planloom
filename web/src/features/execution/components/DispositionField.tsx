import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { DayForm } from '../../dayplan/components/DayDialog';
import type { DispositionVO } from '../types/execution';

const labels: Record<DispositionVO['kind'], string> = {
  CONTINUE: '继续', DEFER: '延期', PAUSE: '暂停', CANCEL: '取消',
};

type Edit = { kind: DispositionVO['kind'] | ''; date: string };

export function DispositionField({ value, disabled, run, command, wide }: {
  value?: DispositionVO;
  disabled: boolean;
  run: (action: DayForm) => void;
  command: (proposed: DispositionVO | null) => Pick<DayForm, 'submit'>;
  wide?: boolean;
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
    <div className="grid grid-cols-[68px_minmax(0,1fr)] max-[420px]:grid-cols-1 @max-[276px]:grid-cols-1 items-center gap-2">
      <label htmlFor={group + '-value'} className="text-[13px] text-foreground-soft">处置意愿</label>
      <div className="flex items-center flex-wrap gap-2 min-h-8">
        <div className="relative">
          <select
            id={group + '-value'}
            value={kind}
            disabled={disabled}
            className={`appearance-none h-8 py-1 ps-[9px] pe-[26px] text-foreground bg-card ${wide ? 'w-40' : 'w-[116px]'}`}
            onChange={e => {
              const next = e.currentTarget.value as Edit['kind'];
              setEdit({ kind: next, date: next === 'DEFER' ? date : '' });
            }}
          >
            <option value="">请选择</option>
            {(Object.keys(labels) as DispositionVO['kind'][]).map(entry => <option key={entry} value={entry}>{labels[entry]}</option>)}
          </select>
          <ChevronDown size={14} aria-hidden className="absolute right-2.5 top-[9px] pointer-events-none" />
        </div>
        {kind === 'DEFER' && (
          <label className="flex items-center gap-1.5 text-[13px]">不早于
            <input type="date" value={date} disabled={disabled} onChange={e => setEdit({ kind, date: e.currentTarget.value })} />
          </label>
        )}
        {edit && changed && <button type="button" className="day-link" disabled={disabled} onClick={save}>保存处置意愿</button>}
      </div>
    </div>
  );
}
