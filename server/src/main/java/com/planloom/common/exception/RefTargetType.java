package com.planloom.common.exception;

/**
 * 预览引用指向的资源类型。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum RefTargetType {
    /** 目标。 */
    GOAL,
    /** 目标下的阶段。 */
    PHASE,
    /** 路线中的里程碑。 */
    MILESTONE,
    /** 判定成果是否达成的条件。 */
    OUTCOME_CONDITION,
    /** 证明成果达成的记录。 */
    OUTCOME_EVIDENCE,
    /** 任务。 */
    TASK,
    /** 规则。 */
    RULE,
    /** 决策记录。 */
    DECISION,
    /** 活动标签。 */
    ACTIVITY_TAG,
    /** 复习序列。 */
    REVIEW_SEQUENCE,
    /** 覆盖单个业务日期的作息例外。 */
    SCHEDULE_EXCEPTION,
    /** 规划空间的作息设置。 */
    SCHEDULE_SETTING,
    /** 规划空间的复习设置。 */
    REPETITION_SETTING,
    /** 计划项。 */
    PLAN_ITEM,
    /** 计划外活动。 */
    UNPLANNED_ACTIVITY,
    /** 条目集合。 */
    ITEM_COLLECTION,
    /** 集合条目。 */
    COLLECTION_ITEM
}
