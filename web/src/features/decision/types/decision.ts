export type DecisionStatus = 'PENDING' | 'CONFIRMED' | 'SKIPPED';
export type LinkTargetType = 'GOAL' | 'PHASE' | 'TASK' | 'RULE';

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

export const decisionStatusLabels = { PENDING: '待处理', CONFIRMED: '已确认', SKIPPED: '跳过' } as const;

export const decisionTargetLabels = { GOAL: '目标', PHASE: '阶段', TASK: '任务', RULE: '规则' } as const;
