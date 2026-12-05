import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import type { FieldPath, FieldValues, UseFormReturn } from 'react-hook-form';
import type { ApiResponse } from '../../../types/api';

type VersionedFields = FieldValues & { baseVersion: number };
type Patch<Fields extends VersionedFields> = Partial<Fields> & { baseVersion: number };

export function usePreferenceGroup<Fields extends VersionedFields, Settings, Field extends keyof Fields & FieldPath<Fields>>({
  form, fields, toFields, write,
}: {
  form: UseFormReturn<Fields>;
  fields: readonly Field[];
  toFields: (settings: Settings) => Fields;
  write: (patch: Patch<Fields>) => Promise<ApiResponse<Settings>>;
}) {
  const [saved, setSaved] = useState(false);
  const mutation = useMutation({ mutationFn: write });
  const { dirtyFields } = form.formState;
  const changed = fields.filter(field => Reflect.get(dirtyFields, field));
  const attempted = !saved && changed.length > 0;

  async function save() {
    if (!attempted || mutation.isPending) return;
    const patch = {
      baseVersion: form.getValues().baseVersion,
      ...Object.fromEntries(changed.map(field => [field, form.getValues(field)])),
    } as Patch<Fields>;
    const response = await mutation.mutateAsync(patch).catch(() => undefined);
    if (!response) return;
    const confirmed = response.data.data;
    form.reset(toFields(confirmed));
    setSaved(true);
    return confirmed;
  }

  return { attempted, saved, error: mutation.error, save, validate: () => !attempted || form.trigger() };
}
