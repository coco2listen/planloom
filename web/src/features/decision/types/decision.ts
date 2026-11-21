export type DecisionStatus = 'PENDING' | 'CONFIRMED' | 'SKIPPED';
export type LinkTargetType = 'GOAL' | 'PHASE' | 'MILESTONE' | 'TASK' | 'RULE';

export interface DecisionLink {
  type: LinkTargetType;
  id: string;
  name: string;
}

export interface DecisionDependency {
  decisionId: string;
  question: string;
  status: DecisionStatus;
}

export interface Decision extends DecisionDependency {
  version: number;
  conclusion: string | null;
  links: DecisionLink[];
  dependsOn: DecisionDependency[];
  updatedAt: string;
}

export interface DecisionList {
  items: Decision[];
  total: number;
  statusCounts: Record<Lowercase<DecisionStatus>, number>;
}
