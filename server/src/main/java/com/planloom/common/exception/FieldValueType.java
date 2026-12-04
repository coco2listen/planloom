package com.planloom.common.exception;

/**
 * 字段值的载荷类型。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum FieldValueType {
    /** 文本值。 */
    TEXT,
    /** 整数值。 */
    INTEGER,
    /** 布尔值。 */
    BOOLEAN,
    /** 日期值。 */
    DATE,
    /** 带偏移的时间点。 */
    INSTANT,
    /** 枚举值。 */
    ENUM,
    /** 起止时间范围。 */
    TIME_RANGE,
    /** 对后续执行或处理方式的处置意愿。 */
    DISPOSITION,
    /** 单个资源引用。 */
    REFERENCE,
    /** 资源引用列表。 */
    REFERENCE_LIST,
    /** 任务依赖关系列表。 */
    DEPENDENCY_LIST,
    /** 目标路线的结构化内容。 */
    ROUTE,
    /** 规则的适用范围。 */
    RULE_SCOPE,
    /** 目标或里程碑的成果证明。 */
    EVIDENCE,
    /** 作息时段列表。 */
    SCHEDULE_SLOTS,
    /** 历史归属更正。 */
    ATTRIBUTION_CORRECTION,
    /** 复习达标事实。 */
    REVIEW_PASS,
    /** 任务或具名内部阶段的备注。 */
    TASK_NOTE
}
