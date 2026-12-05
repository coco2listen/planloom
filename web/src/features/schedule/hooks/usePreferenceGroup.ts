import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import type { FieldPath, FieldValues, UseFormReturn } from 'react-hook-form';
import type { ApiResponse } from '../../../types/api';

export function usePreferenceGroup<Fields extends FieldValues, Settings, Field extends keyof Fields & FieldPath<Fields>, Patch>({
  form, fields, toFields, write, buildPatch,
}: {
  form: UseFormReturn<Fields>;
  fields: readonly Field[];
  buildPatch: (values: Fields, changed: Partial<Fields>) => Patch;
  toFields: (settings: Settings) => Fields;
  write: (patch: Patch) => Promise<ApiResponse<Settings>>;
}) {
  const [saved, setSaved] = useState(false);
  const mutation = useMutation({ mutationFn: write });
  const { dirtyFields } = form.formState;
  const changed = fields.filter(field => Reflect.get(dirtyFields, field));
  const attempted = !saved && changed.length > 0;

  async function save() {
    if (!attempted || mutation.isPending) return;
    const values = form.getValues();
    const edits: Partial<Fields> = {};
    for (const field of changed) edits[field] = values[field];
    const response = await mutation.mutateAsync(buildPatch(values, edits)).catch(() => undefined);
    if (!response) return;
    const confirmed = response.data.data;
    form.reset(toFields(confirmed));
    setSaved(true);
    return confirmed;
  }

  return { attempted, saved, error: mutation.error, save, validate: () => !attempted || form.trigger() };
}
