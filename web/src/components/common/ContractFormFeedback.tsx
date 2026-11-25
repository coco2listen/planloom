import { Button } from '../ui/button';
import type { Problem } from '../../types/api';
import './contract-form-feedback.css';
import { Feedback } from './Feedback';

export function ContractFormFeedback({ errors, labels }: {
  errors: object;
  labels: Record<string, string>;
}) {
  const invalid = Object.keys(errors).map((field) => labels[field]).filter(Boolean);
  return invalid.length > 0 ? <Feedback error={new Error(`请检查${invalid.join('、')}。`)} /> : null;
}


type FieldConflict = NonNullable<Problem['versionConflict']>['fields'][number];

export function FieldConflictChoices({ field, label, mine, current, choose }: {
  field: FieldConflict;
  label: string;
  mine: string;
  current: string;
  choose: (keepMine: boolean) => void;
}) {
  const source = field.lastChange;
  return <div className="field-conflict" role="status">
    <p className="font-medium">{label}已被其他渠道修改</p>
    {source && <small>
      {source.clientLabel || { MCP: 'AI 经 MCP', WEB: 'Web', SYSTEM: '系统' }[source.channel]}
      {' · '}{new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(source.changedAt))}
    </small>}
    <dl className="field-conflict-values">
      <div>
        <dt>当前值</dt><dd>{current}</dd>
        <dd><Button type="button" variant="outline" aria-label={'保留当前值：' + current}
          onClick={() => choose(false)}>保留当前值</Button></dd>
      </div>
      <div>
        <dt>我的修改</dt><dd>{mine}</dd>
        <dd><Button type="button" variant="outline" aria-label={'保留我的值：' + mine}
          onClick={() => choose(true)}>保留我的值</Button></dd>
      </div>
    </dl>
  </div>;
}
