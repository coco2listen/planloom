import type { HistoryEntry, HistoryFieldValue, HistoryReference } from '../types/history';

const objectLabels: Record<string, string> = {
  GOAL: '目标', PHASE: '阶段', MILESTONE: '里程碑', TASK: '任务', RULE: '规则', DECISION: '决策',
  OUTCOME_CONDITION: '成果条件', OUTCOME_EVIDENCE: '成果证明', ACTIVITY_TAG: '活动标签',
  REVIEW_SEQUENCE: '复习序列', PLAN_ITEM: '计划项', UNPLANNED_ACTIVITY: '计划外活动',
  SCHEDULE_EXCEPTION: '作息例外', SCHEDULE_SETTING: '作息设置', REPETITION_SETTING: '复习设置',
};

const operations: Record<string, string> = {
  CREATE_GOAL: '创建目标', UPDATE_GOAL: '更新目标', PAUSE_GOAL: '暂停目标', RESUME_GOAL: '恢复目标',
  CANCEL_GOAL: '取消目标', COMPLETE_GOAL: '确认目标完成', UNDO_GOAL_COMPLETION: '撤销目标完成',
  ARCHIVE_GOAL: '归档目标', UNARCHIVE_GOAL: '取消归档', DELETE_GOAL: '永久删除目标',
  CREATE_PHASE: '新增阶段', UPDATE_PHASE: '更新阶段', UPDATE_PHASE_INFO: '更新阶段', DELETE_PHASE: '永久删除阶段',
  SWITCH_PHASE: '切换阶段', CHANGE_GOAL_ROUTE: '变更路线', CREATE_MILESTONE: '新增里程碑', UPDATE_MILESTONE: '更新里程碑',
  UPDATE_MILESTONE_INFO: '更新里程碑', DELETE_MILESTONE: '永久删除里程碑', PAUSE_MILESTONE: '暂停里程碑',
  RESUME_MILESTONE: '恢复里程碑', CANCEL_MILESTONE: '取消里程碑', ACHIEVE_MILESTONE: '确认里程碑达成',
  UNDO_MILESTONE_ACHIEVEMENT: '纠正里程碑达成', RECORD_OUTCOME_EVIDENCE: '记录成果证明', WITHDRAW_OUTCOME_EVIDENCE: '撤回成果证明',
  CREATE_TASK: '创建任务', CREATE_INDEPENDENT_TASK: '创建独立任务', UPDATE_TASK: '更新任务', UPDATE_TASK_DETAILS: '更新任务详情',
  UPDATE_TASK_NOTE: '更新任务备注', UPDATE_TASK_ATTRIBUTIONS: '更新任务归属', PAUSE_TASK: '暂停任务', RESUME_TASK: '恢复任务', CANCEL_TASK: '取消任务',
  RESTORE_TASK: '恢复任务', COMPLETE_TASK: '确认任务完成', UNDO_TASK_COMPLETION: '撤销任务完成',
  COMPLETE_PLAN_ITEM_WITH_TASK: '完成计划项及任务', ARCHIVE_TASK: '归档任务', UNARCHIVE_TASK: '取消归档',
  DELETE_TASK: '永久删除子任务', CORRECT_TASK_ATTRIBUTION_HISTORY: '更正历史归属',
  CREATE_DECISION: '记录决策', UPDATE_DECISION: '修改决策', CREATE_RULE: '创建规则', UPDATE_RULE_TEXT: '修改正文',
  CHANGE_RULE_SCOPE: '调整适用范围', DISABLE_RULE: '停用规则', ENABLE_RULE: '恢复规则',
  CONFIRM_REVIEW_PASS: '确认复习达标', UNDO_REVIEW_PASS: '撤销复习达标', PAUSE_REVIEW_SEQUENCE: '暂停复习序列',
  RESUME_REVIEW_SEQUENCE: '恢复复习序列', UPDATE_REVIEW_SEQUENCE_INTERVALS: '调整复习间隔',
  RECORD_TASK_LEARNING_COMPLETION: '记录学完的内容', APPEND_REVIEW_ROUND: '追加复习轮次', END_REVIEW_SEQUENCE: '结束复习序列',
  CREATE_SCHEDULE_EXCEPTION: '新增作息例外', UPDATE_SCHEDULE_EXCEPTION: '修改作息例外',
  DELETE_SCHEDULE_EXCEPTION: '删除作息例外', CREATE_ACTIVITY_TAG: '新增活动标签', UPDATE_ACTIVITY_TAG: '修改活动标签',
  DISABLE_ACTIVITY_TAG: '停用活动标签', ENABLE_ACTIVITY_TAG: '启用活动标签', UPDATE_SCHEDULE_SETTINGS: '更新作息设置',
  UPDATE_REPETITION_SETTINGS: '修改默认复习间隔', START_SETUP: '初始化', RESUME_SETUP: '恢复初始化',
};

const fields: Record<string, string> = {
  NAME: '名称', DESCRIPTION: '说明', CURRENT_LEVEL: '当前水平', EXPECTED_OUTCOME: '期望成果',
  NATURE: '目标性质', PROGRESS_NOTE: '实际进展', RECENT_FOCUS: '近期重点',
  COMPLETION_CRITERIA: '完成标准', DEADLINE_DATE: '截止日期', RESOURCE_LIMITS: '资源限制', PRIORITY: '优先级',
  STATUS: '状态', ARCHIVED: '归档', ROUTE: '阶段路线', PHASE: '所属阶段', EXPECTED_DATE: '预计日期',
  CONTENT: '内容', REFERENCED_MILESTONE: '引用里程碑', RETIRED: '移出条件', EVIDENCE: '成果证明',
  ACTIVITY_TAG: '活动标签', DUE_DATE: '期限', ESTIMATED_MINUTES: '预计耗时', EXECUTION_SCOPE: '范围', WAITING_FOR: '外部等待',
  TASK_NOTE: '任务备注', MATERIALS: '资料与出处', STEPS: '步骤', NEEDS_REVIEW: '需要复习', PARENT: '父任务',
  ATTRIBUTIONS: '目标归属', DEPENDENCIES: '前置任务', ATTRIBUTION_CORRECTION: '历史归属',
  BODY: '正文', SCOPE: '适用范围', QUESTION: '问题', CONCLUSION: '结论', LINKS: '关联对象',
  DEPENDS_ON: '依赖', COLOR_KEY: '颜色', INCLUDE_IN_PLAN: '加入计划', DISABLED: '停用', BUSINESS_DATE: '业务日期',
  SLOTS: '作息时段', BASE_BUSINESS_DATE: '基准业务日期', ROUND_1_DAYS: '第 1 轮间隔', ROUND_2_DAYS: '第 2 轮间隔',
  ROUND_3_DAYS: '第 3 轮间隔', ROUND_4_DAYS: '第 4 轮间隔', ROUND_5_DAYS: '第 5 轮间隔',
  LEARNING_TOPIC: '学习主题', LEARNING_CONTENT: '学完的内容', REVIEW_ROUND_COUNT: '复习轮数',
  REVIEW_PASS: '复习达标', FOCUS_MINUTES: '专注时长', REST_MINUTES: '休息时长', RESEARCH_ADVICE_ENABLED: '允许研究建议',
};

const values: Record<string, string> = {
  OUTCOME: '结果型', ONGOING: '持续型',
  ACTIVE: '进行中', TODO: '待办', IN_PROGRESS: '进行中', PAUSED: '已暂停', ENDED: '已结束', VOIDED: '已作废',
  COMPLETED: '已完成', CANCELLED: '已取消', DISABLED: '已停用', NOT_STARTED: '未开始', ACHIEVED: '已达成',
  NOT_ACHIEVED: '未达成', HIGH: '高', MEDIUM: '中', LOW: '低', CONFIRMED: '已确认', SKIPPED: '跳过',
};

const formatter = new Intl.DateTimeFormat('zh-CN', {
  month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export const proposalStatuses: Record<string, string> = {
  PENDING: '待确认', APPLIED: '已执行', INVALIDATED: '已失效', SUPERSEDED: '已被取代', REJECTED: '已拒绝',
};

export function historyDate(instant: string) {
  return formatter.format(new Date(instant));
}

export function historySource(entry: HistoryEntry) {
  if (entry.viaPendingChange) {
    const { proposedChannel, proposedClientLabel } = entry.viaPendingChange;
    const origin = proposedChannel === 'MCP' ? 'AI' : proposedChannel === 'WEB' ? 'Web' : '系统';
    return origin + ' 提议' + (proposedClientLabel ? ' · ' + proposedClientLabel : '') + '，Web 确认';
  }
  if (entry.channel === 'MCP') return 'AI 经 MCP' + (entry.clientLabel ? ' · ' + entry.clientLabel : '');
  return entry.channel === 'WEB' ? 'Web' : '系统';
}

export function historyReference(ref: HistoryReference) {
  const kind = objectLabels[ref.type] ?? ref.type;
  return ref.deleted ? '已删除的' + kind : ref.name ?? kind;
}

export function historyTitle(entry: HistoryEntry) {
  const postponed = (entry.proposal?.changeType ?? entry.viaPendingChange?.changeType) === 'MILESTONE_POSTPONE';
  const operation = postponed ? '里程碑延期' : operations[entry.operationType] ?? entry.operationType;
  const prefix = entry.proposal ? '提议' : '';
  if (entry.subject.type === 'RULE' || (!entry.subject.deleted && entry.subject.name === null)) return prefix + operation;
  return prefix + operation + '「' + historyReference(entry.subject) + '」';
}

function valueText(value: HistoryFieldValue | null): string {
  if (value === null) return '—';
  switch (value.type) {
    case 'TEXT': return value.text;
    case 'TASK_NOTE': {
      const { stageName, kind, content } = value.taskNote;
      return (stageName ?? '任务') + ' · ' + (kind === 'FACT' ? '一次事实' : '参考经验') + ' · ' + content;
    }
    case 'INTEGER': return String(value.integer);
    case 'BOOLEAN': return value.boolean ? '是' : '否';
    case 'DATE': return value.date;
    case 'INSTANT': return historyDate(value.instant);
    case 'ENUM': return values[value.enumValue] ?? value.enumValue;
    case 'TIME_RANGE': return value.timeRange.startAt + ' → ' + value.timeRange.endAt;
    case 'DISPOSITION': return value.disposition.kind;
    case 'REFERENCE': return historyReference(value.reference);
    case 'REFERENCE_LIST': return value.references.map(historyReference).join('、') || '无';
    case 'DEPENDENCY_LIST': return value.dependencies.map(({ task, unmetReason }) =>
      historyReference(task) + (unmetReason ? '（' + unmetReason + '）' : '')).join('、') || '无';
    case 'ROUTE': return (value.route.precedences.length
      ? value.route.precedences.map(({ predecessor, successor }) => historyReference(predecessor) + ' → ' + historyReference(successor))
      : value.route.phases.map(historyReference)).join('、') || '无';
    case 'RULE_SCOPE': return scopeTargets(value.ruleScope.goals) + ' · ' + scopeDates(value.ruleScope);
    case 'EVIDENCE': return value.evidence.content;
    case 'SCHEDULE_SLOTS': return value.slots.map(slot => historyReference(slot.activityTag) + ' ' + slot.startLocal + '–' + slot.endLocal).join('、') || '无';
    case 'ATTRIBUTION_CORRECTION': {
      const { dateFrom, dateTo, fromGoal, toGoal } = value.attributionCorrection;
      return dateFrom + ' 至 ' + dateTo + '：' + historyReference(fromGoal) + ' → ' + (toGoal ? historyReference(toGoal) : '未归属');
    }
    case 'REVIEW_PASS': {
      const { roundNo, completionBusinessDate, carrier } = value.reviewPass;
      return '第 ' + roundNo + ' 轮 · ' + completionBusinessDate + ' · ' + historyReference(carrier);
    }
  }
}

type RuleScope = Extract<HistoryFieldValue, { type: 'RULE_SCOPE' }>['ruleScope'];

function scopeTargets(goals: RuleScope['goals']) {
  return goals.length ? '目标 ' + goals.map(historyReference).join('、') : '所有目标';
}

function scopeDates(scope: RuleScope) {
  const day = (date: string) => {
    const [, month, day] = date.split('-');
    return Number(month) + '月' + Number(day) + '日';
  };
  if (scope.dateFrom && scope.dateTo) {
    return scope.dateFrom === scope.dateTo ? day(scope.dateFrom)
      : day(scope.dateFrom) + ' 至 ' + day(scope.dateTo);
  }
  return '所有日期';
}

export function historyChangeText(change: HistoryEntry['changes'][number], operation: string) {
  const label = change.field === 'ROUND_DAYS' ? `第 ${change.round} 轮间隔` : fields[change.field] ?? change.field;
  if (change.contentDeleted) return label + ' · 内容已永久删除';
  if (change.field === 'REVIEW_PASS' || change.field === 'ATTRIBUTION_CORRECTION') {
    return valueText(change.newValue ?? change.oldValue);
  }
  if (change.subject.type === 'RULE') {
    const { oldValue, newValue } = change;
    if (oldValue?.type === 'RULE_SCOPE' && newValue?.type === 'RULE_SCOPE') {
      const left = oldValue.ruleScope;
      const right = newValue.ruleScope;
      if (operation === 'ENABLE_RULE' && !left.goals.length && right.goals.length > 0) {
        return '目标范围已清空 → ' + valueText(newValue);
      }
      if (operation === 'DELETE_GOAL' && left.goals.length > 0 && !right.goals.length) {
        return valueText(oldValue) + ' → 目标范围已清空';
      }
      if (left.goals.map(goal => goal.id).join(',') === right.goals.map(goal => goal.id).join(',')) {
        return scopeTargets(right.goals) + ' · ' + scopeDates(left) + ' → ' + scopeDates(right);
      }
    }
    if (change.field === 'BODY' || change.field === 'SCOPE') {
      return oldValue === null ? valueText(newValue) : valueText(oldValue) + ' → ' + valueText(newValue);
    }
  }
  return label + ' ' + valueText(change.oldValue) + ' → ' + valueText(change.newValue);
}
