import { z } from 'zod';
import { snowflakeIdSchema } from '../../../lib/snowflake-id-validation';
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
export const ruleTextSchema = ruleTextFormSchema.strict();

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

const ruleScopeResponseSchema = z.object({
  kind: z.enum(['GLOBAL', 'LONG_TERM', 'TEMPORARY', 'GOAL_SCOPE_EMPTIED']),
  dateFrom: z.iso.date().nullable(),
  dateTo: z.iso.date().nullable(),
  goals: z.array(z.object({ goal: z.object({ id: snowflakeIdSchema, name: z.string().nullable() }) })),
});

export const ruleResponseSchema = ruleTextFormSchema.extend({
  ruleId: snowflakeIdSchema,
  version: z.int().nonnegative(),
  status: z.enum(['ACTIVE', 'DISABLED']),
  displayStatus: z.enum(['ACTIVE', 'EXPIRED', 'DISABLED']),
  scope: ruleScopeResponseSchema,
  allowedActions: z.array(z.enum(['UPDATE_TEXT', 'CHANGE_SCOPE', 'DISABLE', 'ENABLE'])),
});

export const appliedRuleResponseSchema = z.object({ outcome: z.literal('APPLIED'), rule: ruleResponseSchema });
