import { useId, useState } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Field, FieldLabel, FieldLegend, FieldSet } from '../../../components/ui/field';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import { useGoalDetail, useListGoals } from '../../goal/api/goals';
import { useRules } from '../../rule/api/rules';
import { useListTasks } from '../../task/api/tasks';
import { decisionTargetLabels, type DecisionLink, type LinkTargetType } from '../types/decision';

export function DecisionLinkPicker({ links, onChange }: {
  links: DecisionLink[];
  onChange: (value: DecisionLink[]) => void;
}) {
  const id = useId();
  const [type, setType] = useState<LinkTargetType | ''>('');
  const [goalId, setGoalId] = useState('');
  const [targetId, setTargetId] = useState('');
  const goals = useListGoals({ includeArchived: true, status: 'all' }, type === 'GOAL' || type === 'PHASE');
  const phases = useGoalDetail(goalId, type === 'PHASE' && Boolean(goalId));
  const tasks = useListTasks({ status: 'all', includeArchived: true }, { enabled: type === 'TASK' });
  const rules = useRules(true, type === 'RULE');

  const goalOptions = goals.data?.items.map(goal => ({ id: goal.goalId, name: goal.name }));
  const targets = {
    GOAL: goalOptions,
    PHASE: phases.data?.phases.map(phase => ({ id: phase.phaseId, name: phase.name })),
    TASK: tasks.data?.items.map(task => ({ id: task.taskId, name: task.name })),
    RULE: rules.data?.items.map(rule => ({ id: rule.ruleId, name: rule.body })),
  };
  const options = type ? targets[type]?.filter(option => !links.some(link => link.type === type && link.id === option.id)) : undefined;
  const target = options?.find(option => option.id === targetId);
  const query = type === 'GOAL' || (type === 'PHASE' && !goalId) ? goals
    : type === 'PHASE' ? phases : type === 'TASK' ? tasks : rules;

  return <FieldSet>
    <FieldLegend variant="label">关联对象</FieldLegend>
    {links.length > 0 && <ul className="grid gap-2 p-0 list-none">
      {links.map(link => <li key={link.type + ':' + link.id} className="flex items-baseline justify-between gap-2">
        <span>{decisionTargetLabels[link.type]} {link.name}</span>
        <Button type="button" variant="outline" size="sm" className="shrink-0" aria-label={'移除关联 ' + link.name}
          onClick={() => onChange(links.filter(item => item !== link))}>移除</Button>
      </li>)}
    </ul>}
    <Field>
      <FieldLabel htmlFor={id + '-type'}>对象类型</FieldLabel>
      <NativeSelect id={id + '-type'} value={type} onChange={event => {
        setType(event.target.value as LinkTargetType | '');
        setGoalId('');
        setTargetId('');
      }} className="w-full">
        <NativeSelectOption value="">选择类型</NativeSelectOption>
        {(Object.keys(decisionTargetLabels) as LinkTargetType[]).map(value =>
          <NativeSelectOption key={value} value={value}>{decisionTargetLabels[value]}</NativeSelectOption>)}
      </NativeSelect>
    </Field>
    {type === 'PHASE' && <Field>
      <FieldLabel htmlFor={id + '-goal'}>所属目标</FieldLabel>
      <NativeSelect id={id + '-goal'} value={goalId} onChange={event => {
        setGoalId(event.target.value);
        setTargetId('');
      }} className="w-full" disabled={!goalOptions?.length}>
        <NativeSelectOption value="">{goals.isPending ? '正在读取目标…' : '选择目标'}</NativeSelectOption>
        {goalOptions?.map(option => <NativeSelectOption key={option.id} value={option.id}>{option.name}</NativeSelectOption>)}
      </NativeSelect>
    </Field>}
    {type && (type !== 'PHASE' || goalId) && <Field>
      <FieldLabel htmlFor={id + '-target'}>{decisionTargetLabels[type]}</FieldLabel>
      <NativeSelect id={id + '-target'} value={targetId} onChange={event => setTargetId(event.target.value)}
        className="w-full" disabled={!options?.length}>
        <NativeSelectOption value="">
          {query.isPending ? '正在读取…' : options?.length ? '选择对象' : '无可添加的对象'}
        </NativeSelectOption>
        {options?.map(option => <NativeSelectOption key={option.id} value={option.id}>{option.name}</NativeSelectOption>)}
      </NativeSelect>
      <Button type="button" variant="outline" className="self-start" disabled={!target || query.isError}
        onClick={() => {
          if (!target || !type) return;
          onChange([...links, { ...target, type }]);
          setTargetId('');
        }}>添加关联</Button>
    </Field>}
    {type && query.isError && <Feedback error={query.error} retry={() => void query.refetch()} />}
  </FieldSet>;
}
