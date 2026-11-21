import { z } from 'zod';
import type { RuleMajorAction } from '../types/rule';

const version = { baseVersion: z.number().int().nonnegative() };
const goals = z.array(z.string().regex(/^\d{1,19}$/)).refine(ids => new Set(ids).size === ids.length);
const optionalDate = z.union([z.literal(''), z.iso.date()]);
const previewBasis = z.string().regex(/^pv1:[0-9a-f]{64}$/);

function validRange(from: string | null, to: string | null) {
  return from && to ? from <= to : !from && !to;
}

export const ruleTextFormSchema = z.object({
  body: z.string().min(1).max(4000).refine(body => body.trim().length > 0),
});
export const ruleTextSchema = ruleTextFormSchema.extend(version).strict();

export type RuleTextForm = z.input<typeof ruleTextFormSchema>;

export const ruleActionFields = z.object({ selected: goals, from: optionalDate, to: optionalDate });
export type RuleActionForm = z.input<typeof ruleActionFields>;

export function ruleActionFormSchema(action: RuleMajorAction, requiresGoals: boolean) {
  return ruleActionFields.superRefine((data, context) => {
    if (action === 'scope' && !validRange(data.from, data.to)) {
      context.addIssue({ code: 'custom', path: ['to'], message: '请填写完整日期区间，结束日期不能早于开始日期。' });
    }
    if (requiresGoals && data.selected.length === 0) {
      context.addIssue({ code: 'custom', path: ['selected'], message: '请至少选择一个目标' });
    }
  });
}

export function ruleMajorSchema(action: RuleMajorAction, apply: boolean) {
  const basis = apply ? { previewBasis } : {};
  if (action === 'scope') {
    return z.strictObject({
      ...version, ...basis, goalIds: goals, dateFrom: z.iso.date().nullable(), dateTo: z.iso.date().nullable(),
    }).refine(data => validRange(data.dateFrom, data.dateTo));
  }
  return action === 'enable'
    ? z.strictObject({ ...version, ...basis, goalIds: goals.refine(ids => ids.length > 0).optional() })
    : z.strictObject({ ...version, ...basis });
}
