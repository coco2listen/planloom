import { useId, useState } from 'react';
import { ChevronDown, TriangleAlert } from 'lucide-react';
import type { Problem } from '../../../types/api';
import { ProblemError } from '../../../lib/http';
import { formatLocal } from '../../dayplan/components/DayFrame';
import { idempotencyHeaders, type DayForm } from '../../dayplan/components/DayDialog';
import { z } from 'zod';
import { dispositionSchema } from '../api/validation';
import type { DispositionVO } from '../types/execution';

const labels: Record<DispositionVO['kind'], string> = {
  CONTINUE: '继续', DEFER: '延期', PAUSE: '暂停', CANCEL: '取消',
};

const fieldValue = z.object({ type: z.literal('DISPOSITION'), disposition: dispositionSchema });

type Source = NonNullable<NonNullable<Problem['versionConflict']>['fields'][number]['lastChange']>;
type Draft = { kind: DispositionVO['kind'] | ''; date: string; baseVersion: number };
type Conflict = { current: string; proposed: DispositionVO | null; source?: Source; version: number };

function describe(value: { kind: DispositionVO['kind']; notBeforeDate?: string | null } | null) {
  if (!value) return '未填写';
  return labels[value.kind] + (value.notBeforeDate ? ' · 不早于 ' + value.notBeforeDate : '');
}

function sourceLabel(source: Source, zone: string) {
  const [date, time] = formatLocal(source.changedAt, zone).split('T');
  const [, month, day] = date.split('-').map(Number);
  const channel = source.channel === 'MCP' ? (source.clientLabel ?? 'AI') + ' 经 MCP'
    : source.channel === 'WEB' ? 'Web' : '系统';
  return month + '月' + day + '日 ' + time + ' · ' + channel;
}

export function DispositionField({ value, version, zone, disabled, run, update, onConflict }: {
  value?: DispositionVO;
  version: number;
  zone: string;
  disabled: boolean;
  run: (action: DayForm) => void;
  update: (baseVersion: number, proposed: DispositionVO | null, headers: HeadersInit) => Promise<unknown>;
  onConflict: (pending: boolean) => void;
}) {
  const group = useId();
  const [draft, setDraft] = useState<Draft>();
  const [conflict, setConflict] = useState<Conflict>();
  const [choice, setChoice] = useState<'current' | 'proposed'>();
  const kind = draft?.kind ?? value?.kind ?? '';
  const date = draft ? draft.date : value?.notBeforeDate ?? '';
  const changed = kind !== (value?.kind ?? '') || date !== (value?.notBeforeDate ?? '');

  function clear() {
    setDraft(undefined);
    setConflict(undefined);
    setChoice(undefined);
    onConflict(false);
  }

  function save(proposed: DispositionVO | null, baseVersion: number) {
    run({
      title: '保存处置意愿',
      submitLabel: '保存',
      async submit(_, key) {
        try {
          await update(baseVersion, proposed, idempotencyHeaders(key));
          clear();
        } catch (cause) {
          const conflictResult: Problem['versionConflict'] = cause instanceof ProblemError && cause.problem.code === 'VERSION_CONFLICT'
            ? cause.problem.versionConflict : undefined;
          const field = conflictResult?.fields.find(entry => entry.field === 'disposition');
          if (!conflictResult || !field) throw cause;
          const current = fieldValue.safeParse(field.currentValue);
          setConflict({
            current: describe(current.success ? current.data.disposition : null),
            proposed, source: field.lastChange, version: conflictResult.currentVersion,
          });
          setChoice(undefined);
          onConflict(true);
        }
      },
    });
  }

  function resolve() {
    if (!conflict || !choice) return;
    if (choice === 'current') clear();
    else save(conflict.proposed, conflict.version);
  }

  return <>
    <div className="day-detail-field day-disposition-field">
      <label htmlFor={group + '-value'}>处置意愿</label>
      <div className="day-disposition-inputs">
        <div className="day-disposition-select" data-conflict={Boolean(conflict)}>
          <select id={group + '-value'} value={kind} disabled={disabled || Boolean(conflict)}
            onChange={event => {
              const next = event.currentTarget.value as Draft['kind'];
              setDraft({ kind: next, date: next === 'DEFER' ? date : '', baseVersion: draft?.baseVersion ?? version });
            }}>
            <option value="">未填写</option>
            {(Object.keys(labels) as DispositionVO['kind'][]).map(entry => <option key={entry} value={entry}>{labels[entry]}</option>)}
          </select>
          <ChevronDown size={14} aria-hidden />
        </div>
        {kind === 'DEFER' && !conflict && <label>不早于
          <input type="date" value={date} disabled={disabled} onChange={event =>
            setDraft({ kind, date: event.currentTarget.value, baseVersion: draft?.baseVersion ?? version })} />
        </label>}
        {draft && changed && !conflict && <button type="button" className="day-link" disabled={disabled}
          onClick={() => save(kind ? { kind, notBeforeDate: date || null } : null, draft.baseVersion)}>保存处置意愿</button>}
      </div>
    </div>
    {conflict && <fieldset className="day-disposition-conflict" aria-label="处置意愿同字段冲突">
      <p><TriangleAlert size={16} aria-hidden />处置意愿已被其他渠道修改，请选择保留哪一个值</p>
      <label>
        <input type="radio" name={group} aria-label={'保留当前值：' + conflict.current}
          checked={choice === 'current'} onChange={() => setChoice('current')} disabled={disabled} />
        <span>保留当前值：{conflict.current}
          {conflict.source && <small>{sourceLabel(conflict.source, zone)}</small>}</span>
      </label>
      <label>
        <input type="radio" name={group} aria-label={'使用你的修改：' + describe(conflict.proposed)}
          checked={choice === 'proposed'} onChange={() => setChoice('proposed')} disabled={disabled} />
        <span>使用你的修改：{describe(conflict.proposed)}<small>将基于最新版本重新提交</small></span>
      </label>
      <button type="button" className="button-primary" disabled={disabled || !choice} onClick={resolve}>确认</button>
    </fieldset>}
  </>;
}
