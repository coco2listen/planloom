import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import type { FieldPath, FieldValues, UseFormReturn } from 'react-hook-form';
import { ProblemError } from '../../../lib/http';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import type { ApiResponse, Problem } from '../../../types/api';

type VersionedFields = FieldValues & { baseVersion: number };
type Patch<Fields extends VersionedFields> = Partial<Fields> & { baseVersion: number };

export function usePreferenceGroup<Fields extends VersionedFields, Settings, Conflict>({
  form, fields, toFields, endpoint, readLatest, conflictDetail, onConfirmed,
}: {
  form: UseFormReturn<Fields>;
  fields: readonly (keyof Fields & FieldPath<Fields>)[];
  toFields: (settings: Settings) => Fields;
  endpoint: {
    write: (patch: Patch<Fields>, headers: HeadersInit) => Promise<ApiResponse<Settings>>;
    receipt: (patch: Patch<Fields>, headers: HeadersInit) => Promise<ApiResponse<Settings | null>>;
  };
  readLatest: () => Promise<Settings>;
  conflictDetail: (problem: Problem) => Conflict;
  onConfirmed: (settings: Settings) => void;
}) {
  const key = useIdempotencyKey();
  const [saved, setSaved] = useState(false);
  const recovery = useWriteReadBack(async () => {
    if (!retry) return;
    const receipt = (await endpoint.receipt(retry, key.headers(retry).headers)).data.data;
    const latest = await readLatest().catch(error => {
      if (!receipt) throw error;
    });
    if (receipt) {
      confirm(latest ?? receipt);
      onConfirmed(latest ?? receipt);
    }
  });
  const mutation = useMutation<ApiResponse<Settings>, Error, Patch<Fields>>({
    mutationFn: (patch: Patch<Fields>) => endpoint.write(patch, key.headers(patch).headers),
    onError: recovery.requireFor,
  });
  const retry = isUncertainWrite(mutation.error) ? mutation.variables : undefined;
  const conflict = mutation.error instanceof ProblemError ? conflictDetail(mutation.error.problem) : undefined;
  const { defaultValues, dirtyFields } = form.formState;
  const changed = fields.filter(field => Reflect.get(dirtyFields, field));
  const attempted = !saved && (changed.length > 0 || !!retry);

  function reset(settings: Settings) {
    form.reset(toFields(settings));
    mutation.reset();
    recovery.clear();
    key.clear();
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
    if (!attempted) return undefined;
    const patch = {
      baseVersion: form.getValues().baseVersion,
      ...Object.fromEntries(changed.map(field => [field, form.getValues(field)])),
    } as Patch<Fields>;
    const response = await mutation.mutateAsync(retry ?? patch).catch(() => undefined);
    if (!response) return undefined;
    const confirmed = response.data.data;
    confirm(confirmed);
    return confirmed;
  }

  return { attempted, conflict, recovery, retry, saved, error: mutation.error, rebase, save,
    validate: () => !attempted || !!retry || form.trigger(),
    status: saved ? 'saved' as const : conflict ? 'conflict' as const : retry ? 'uncertain' as const : undefined };
}
