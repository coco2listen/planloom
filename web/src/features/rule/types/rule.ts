import type { GoalStatus } from '../../goal/types/goal';

export interface RuleReference {
  id: string;
  name: string | null;
  deleted: boolean;
  type: 'GOAL' | 'RULE';
}

export interface RuleScope {
  kind: 'GLOBAL' | 'LONG_TERM' | 'TEMPORARY' | 'GOAL_SCOPE_EMPTIED';
  goals: { goal: RuleReference; status: GoalStatus }[];
  dateFrom: string | null;
  dateTo: string | null;
}

type RuleAction = 'UPDATE_TEXT' | 'CHANGE_SCOPE' | 'DISABLE' | 'ENABLE';

export interface Rule {
  ruleId: string;
  body: string;
  status: 'ACTIVE' | 'DISABLED';
  displayStatus: 'ACTIVE' | 'EXPIRED' | 'DISABLED';
  disabledAt: string | null;
  disabledReason: 'USER' | 'GOAL_SCOPE_EMPTIED' | null;
  scope: RuleScope;
  allowedActions: RuleAction[];
}

export interface RuleList {
  items: Rule[];
  statusCounts: { active: number; expired: number; disabled: number };
}

export type RuleMajorAction = 'scope' | 'enable' | 'disable';
export type RuleDraft = { goalIds?: string[]; dateFrom?: string | null; dateTo?: string | null };
