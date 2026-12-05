import { useId, useState } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Field, FieldLabel } from '../../../components/ui/field';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import { useGoalDetail, useListGoals } from '../../goal/api/goals';
import { distinctGoalLabels } from '../../goal/types/goal';
import type { TaskDetail } from '../types/task';

export function TaskPhaseField({ current, value, onChange }: {
  current?: TaskDetail['attributions'][number];
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const [goalId, setGoalId] = useState(current?.goal.id ?? '');
  const goals = useListGoals({ status: 'all', includeArchived: true });
  const goal = useGoalDetail(goalId, Boolean(goalId));
  const options = new Map<string, string>();
  if (current) options.set(current.goal.id, current.goal.name);
  for (const item of goals.data?.items ?? []) {
    if (!item.archived && item.status !== 'CANCELLED') options.set(item.goalId, item.name);
  }
  const phases = goal.data?.phases.filter(item => item.status !== 'CANCELLED') ?? [];
  const savedPhase = current?.goal.id === goalId ? current.phase : null;

  return <>
    <Field>
      <FieldLabel htmlFor={id + '-goal'}>目标</FieldLabel>
      <NativeSelect id={id + '-goal'} value={goalId} onChange={event => {
        setGoalId(event.target.value);
        onChange('');
      }}>
        <NativeSelectOption value="">独立任务</NativeSelectOption>
        {[...distinctGoalLabels(options)].map(([key, name]) => <NativeSelectOption key={key} value={key}>{name}</NativeSelectOption>)}
      </NativeSelect>
      <Feedback error={goals.error} retry={() => void goals.refetch()} />
    </Field>
    {goalId && <Field>
      <FieldLabel htmlFor={id + '-phase'}>阶段</FieldLabel>
      <NativeSelect id={id + '-phase'} value={value} required onChange={event => onChange(event.target.value)}>
        <NativeSelectOption value="" disabled>{goal.isPending ? '正在读取阶段…' : '请选择阶段'}</NativeSelectOption>
        {savedPhase && !phases.some(item => item.phaseId === savedPhase.id)
          && <NativeSelectOption value={savedPhase.id}>{savedPhase.name}</NativeSelectOption>}
        {phases.map(item => <NativeSelectOption key={item.phaseId} value={item.phaseId}>{item.name}</NativeSelectOption>)}
      </NativeSelect>
      <Feedback error={goal.error} retry={() => void goal.refetch()} />
    </Field>}
  </>;
}
