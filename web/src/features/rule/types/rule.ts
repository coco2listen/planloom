import type { GoalStatus } from '../../goal/types/goal';
import type { PendingChange } from '../../pendingchange/types/pending-change';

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

export interface RuleScopePreview {
  previewBasis: string;
  before: RuleScope;
  after: RuleScope;
  addedGoals: RuleReference[];
  removedGoals: RuleReference[];
}

export interface RuleStatusPreview {
  previewBasis: string;
  fromStatus: 'ACTIVE' | 'DISABLED';
  toStatus: 'ACTIVE' | 'DISABLED';
  scopeAfter: RuleScope;
}

export type RuleProposal = PendingChange & (
  | { changeType: 'RULE_CREATE'; ruleCreate: { body: string; scope: RuleScope } }
  | { changeType: 'RULE_SCOPE_CHANGE'; ruleScopeChange: RuleScopePreview }
  | { changeType: 'RULE_ENABLE'; ruleEnable: RuleStatusPreview }
  | { changeType: 'RULE_DISABLE'; ruleDisable: RuleStatusPreview }
);

type RuleAction = 'UPDATE_TEXT' | 'CHANGE_SCOPE' | 'DISABLE' | 'ENABLE';

export interface Rule {
  ruleId: string;
  version: number;
  body: string;
  status: 'ACTIVE' | 'DISABLED';
  displayStatus: 'ACTIVE' | 'EXPIRED' | 'DISABLED';
  disabledAt: string | null;
  disabledReason: 'USER' | 'GOAL_SCOPE_EMPTIED' | null;
  scope: RuleScope;
  lastChange: PendingChange['proposedBy'];
  lastChangeViaProposal: boolean;
  pendingChanges: RuleProposal[];
  allowedActions: RuleAction[];
}

export interface RuleList {
  items: Rule[];
  statusCounts: { active: number; expired: number; disabled: number };
  newRuleProposals: RuleProposal[];
}

export type RuleMajorAction = 'scope' | 'enable' | 'disable';
export type RuleMajorPreview = RuleScopePreview | RuleStatusPreview;
export type RuleDraft = { baseVersion: number; goalIds?: string[]; dateFrom?: string | null; dateTo?: string | null };
