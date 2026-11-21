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
    <p>{label}已被其他渠道修改，请选择保留哪一个值</p>
    {source && <small>
      {source.clientLabel || (source.channel === 'MCP' ? 'AI 经 MCP' : source.channel)}
      {' · '}{new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(source.changedAt))}
    </small>}
    <div>
      <Button type="button" variant="outline" onClick={() => choose(false)}>保留当前值：{current}</Button>
      <Button type="button" variant="outline" onClick={() => choose(true)}>保留我的值：{mine}</Button>
    </div>
  </div>;
}
