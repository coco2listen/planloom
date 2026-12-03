export type FieldValues<Field extends string> = Partial<Record<Field, string>>;
export type FieldDraft<Field extends string> = {
  baseVersion: number;
  baseline: FieldValues<Field>;
  changes: FieldValues<Field>;
};

export function startFieldDraft<Field extends string>(baseVersion: number, baseline: FieldValues<Field>): FieldDraft<Field> {
  return { baseVersion, baseline, changes: {} };
}

export function editField<Field extends string>(
  draft: FieldDraft<Field>, field: Field, value: string, live: string | undefined, liveVersion: number,
): FieldDraft<Field> {
  const dirty = Object.keys(draft.changes).length > 0;
  const baseline = draft.changes[field] === undefined ? { ...draft.baseline, [field]: live } : draft.baseline;
  const changes = { ...draft.changes };
  if (baseline[field] === value) delete changes[field];
  else changes[field] = value;
  return { ...draft, baseline, changes, baseVersion: dirty ? draft.baseVersion : liveVersion };
}
