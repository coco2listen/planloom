import type { DeletionBlocker, ResidualTextMatch } from '../api/route-deletion';

export const deletionBlockerLabels: Record<DeletionBlocker['kind'], string> = {
  TASK_ATTRIBUTIONS: '任务归属', OUTCOME_EVIDENCE: '成果证明', PHASE_SWITCH_HISTORY: '阶段切换',
  ACHIEVEMENT_HISTORY: '验收历史', EXIT_CONDITION_REFERENCES: '退出条件引用', PENDING_CHANGES: '待确认变更',
  DEPENDENCY_REFERENCES: '依赖引用', EXECUTION_INVESTMENT: '执行投入', EXECUTION_RECORDS: '执行记录',
  PLAN_OR_DRAFT_REFERENCES: '计划与草稿引用', SUBTASKS: '子任务', EVIDENCE_REFERENCES: '成果证明引用',
  REVIEW_SEQUENCE: '复习序列', ATTRIBUTION_CORRECTIONS: '历史归属更正', COMPLETION_HISTORY: '完成确认历史',
  EXTERNAL_TASK_DEPENDENCIES: '外部任务的强制依赖', ACTIVE_DRAFT_REFERENCES: '待执行草稿引用',
};
const residueEntities: Record<string, string> = {
  GOAL: '目标', PHASE: '阶段', MILESTONE: '里程碑', TASK: '任务', DECISION: '决策', DRAFT: '草稿',
  DRAFT_REVISION: '草稿修订', DRAFT_REVISION_ITEM: '草稿计划项', DRAFT_REVISION_UNSCHEDULED: '草稿未安排任务',
  PLAN_VERSION_ITEM: '正式计划版本', PENDING_CHANGE: '待确认变更', RULE: '规则', PLAN_ITEM_EXECUTION: '计划项', UNPLANNED_ACTIVITY: '计划外活动',
  OUTCOME_CONDITION: '成果条件', OUTCOME_EVIDENCE: '成果证明', FIELD_REVISION: '字段修订',
};
const residueFields: Record<string, string> = {
  name: '名称', question: '问题', conclusion: '结论', description: '说明', currentLevel: '当前水平',
  expectedOutcome: '期望成果', completionCriteria: '完成标准', resourceLimits: '资源限制', executionScope: '执行范围',
  materials: '资料与出处', steps: '步骤', rejectedReason: '拒绝理由', aiSummary: 'AI 说明', aiReason: 'AI 安排理由',
  lifeTitle: '活动名称', reason: '未安排原因', aiNote: 'AI 说明', rejectReason: '拒绝理由', body: '正文',
  note: '备注', executionPosition: '执行位置', issue: '问题', content: '内容', linkUrl: '链接', localPath: '本地路径',
};

export function residueLabel(match: ResidualTextMatch) {
  if (match.field.startsWith('payload.')) return '待确认变更 · 路线编辑输入';
  const [field, revision] = match.field.split(' · 修订 ');
  const [key, side] = field.split('.');
  const suffix = side ? (side === 'before' ? '（变更前）' : '（变更后）') : revision ? ' · 修订 ' + revision : '';
  return (residueEntities[match.entityType] ?? match.entityType) + ' · ' + (residueFields[key] ?? key) + suffix;
}
