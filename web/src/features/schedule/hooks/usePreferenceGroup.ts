import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import type { FieldPath, FieldValues, UseFormReturn } from 'react-hook-form';
import { ProblemError } from '../../../lib/http';
import { getWorkspaceAdmission } from '../../../app/workspace-admission';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import type { ApiResponse, Problem } from '../../../types/api';

type VersionedFields = FieldValues & { baseVersion: number };
type Patch<Fields extends VersionedFields> = Partial<Fields> & { baseVersion: number };

export function usePreferenceGroup<Fields extends VersionedFields, Settings, Conflict, Field extends keyof Fields & FieldPath<Fields>>({
  form, fields, toFields, write, readLatest, conflictDetail,
}: {
  form: UseFormReturn<Fields>;
  fields: readonly Field[];
  toFields: (settings: Settings) => Fields;
  write: (patch: Patch<Fields>) => Promise<ApiResponse<Settings>>;
  readLatest: () => Promise<Settings>;
  conflictDetail: (problem: Problem) => Conflict;
}) {
  const workspace = useRef(getWorkspaceAdmission().workspace?.path);
  const [saved, setSaved] = useState(false);
  const [observation, setObservation] = useState<{ differences: Array<{ field: Field; value: unknown }> }>();
  const observed = observation && (observation.differences.length ? 'different' : 'matches');
  const recovery = useWriteReadBack(async () => {
    if (!uncertain) return;
    if (!workspace.current || getWorkspaceAdmission().workspace?.path !== workspace.current) {
      throw new Error('请切回原规划空间。');
    }
    const latest = await readLatest();
    if (getWorkspaceAdmission().workspace?.path !== workspace.current) throw new Error('请切回原规划空间。');
    const current = toFields(latest);
    const differences = fields.filter(field => Object.hasOwn(uncertain, field) && uncertain[field] !== current[field])
      .map(field => ({ field, value: current[field] }));
    // 一致时保留表单并显示当前事实。有差异时按最新版本重建可提交的修改。
    if (differences.length) rebase(latest, true);
    else mutation.reset();
    setObservation({ differences });
  });
  const mutation = useMutation<ApiResponse<Settings>, Error, Patch<Fields>>({
    mutationFn: write,
    onError: recovery.requireFor,
  });
  const uncertain = isUncertainWrite(mutation.error) ? mutation.variables : undefined;
  const conflict = mutation.error instanceof ProblemError ? conflictDetail(mutation.error.problem) : undefined;
  const { defaultValues, dirtyFields } = form.formState;
  const changed = fields.filter(field => Reflect.get(dirtyFields, field));
  const attempted = !saved && observed !== 'matches' && changed.length > 0;

  function reset(settings: Settings) {
    form.reset(toFields(settings));
    mutation.reset();
    recovery.clear();
    setObservation(undefined);
  }

  function rebase(settings: Settings, keepConflictingValues = false) {
    const latest = toFields(settings);
    const preserved = changed.filter(field => keepConflictingValues || latest[field] === defaultValues?.[field]);
    const values = preserved.map(field => [field, form.getValues(field)] as const);
    reset(settings);
    for (const [field, value] of values) form.setValue(field, value, { shouldDirty: true, shouldValidate: true });
  }

  function confirm(settings: Settings) {
    reset(settings);
    setSaved(true);
  }

  async function save() {
    if (!attempted || recovery.required) return undefined;
    const patch = {
      baseVersion: form.getValues().baseVersion,
      ...Object.fromEntries(changed.map(field => [field, form.getValues(field)])),
    } as Patch<Fields>;
    setObservation(undefined);
    const response = await mutation.mutateAsync(patch).catch(() => undefined);
    if (!response) return undefined;
    const confirmed = response.data.data;
    confirm(confirmed);
    return confirmed;
  }

  return { attempted, conflict, recovery, uncertain, observed, differences: observation?.differences ?? [], saved, error: mutation.error, rebase, save,
    validate: () => !attempted || form.trigger(),
    status: saved ? 'saved' as const : conflict ? 'conflict' as const : uncertain || observed ? 'uncertain' as const : undefined };
}
