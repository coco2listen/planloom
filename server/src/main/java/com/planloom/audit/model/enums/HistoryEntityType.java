package com.planloom.audit.model.enums;

import com.planloom.common.exception.RefTargetType;

/**
 * 可直接查询完整历史的对象类型。
 *
 * @author silas
 * @since 2026-11-21
 */
public enum HistoryEntityType {
    /** 目标。 */
    GOAL,
    /** 任务。 */
    TASK,
    /** 规则。 */
    RULE,
    /** 活动标签。 */
    ACTIVITY_TAG,
    /** 作息例外。 */
    SCHEDULE_EXCEPTION,
    /** 复习序列。 */
    REVIEW_SEQUENCE,
    /** 决策。 */
    DECISION,
    /** 作息设置。 */
    SCHEDULE_SETTING,
    /** 复习设置。 */
    REPETITION_SETTING,
    /** 条目集合。 */
    ITEM_COLLECTION,
    /** 集合条目。 */
    COLLECTION_ITEM;

    public RefTargetType referenceType() {
        return RefTargetType.valueOf(name());
    }

    public boolean singleton() {
        return this == SCHEDULE_SETTING || this == REPETITION_SETTING;
    }
}
