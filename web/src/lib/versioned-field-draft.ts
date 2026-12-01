import type { Problem } from '../types/api';

export type FieldValues<Field extends string> = Partial<Record<Field, string>>;
type FieldConflict = NonNullable<Problem['versionConflict']>;
export type FieldDraft<Field extends string> = {
  baseVersion: number;
  baseline: FieldValues<Field>;
  changes: FieldValues<Field>;
  conflict?: FieldConflict;
  retryFields?: Field[];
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

export function resolveFieldConflict<Field extends string>(
  draft: FieldDraft<Field>, field: Field, current: string, mine?: string,
): FieldDraft<Field> {
  if (!draft.conflict) return draft;
  const remaining = draft.conflict.fields.filter(item => item.field !== field);
  const changes = { ...draft.changes };
  if (mine === undefined || mine === current) delete changes[field];
  else changes[field] = mine;
  return {
    ...draft,
    baseVersion: remaining.length ? draft.baseVersion : draft.conflict.currentVersion,
    baseline: { ...draft.baseline, [field]: current },
    changes,
    conflict: remaining.length ? { ...draft.conflict, fields: remaining } : undefined,
  };
}

export function conflictFieldValue(value: unknown, includeTaskValues = false): string {
  if (value == null || typeof value !== 'object') return '';
  const fields = value as Record<string, unknown>;
  const keys = includeTaskValues ? ['text', 'date', 'integer', 'boolean', 'enumValue'] : ['text', 'date', 'enumValue'];
  for (const key of keys) {
    const raw = fields[key];
    if (typeof raw === 'string' || (includeTaskValues && (typeof raw === 'number' || typeof raw === 'boolean'))) return String(raw);
  }
  const ref = fields.reference;
  return includeTaskValues && ref && typeof ref === 'object' && 'id' in ref && typeof ref.id === 'string' ? ref.id : '';
}
