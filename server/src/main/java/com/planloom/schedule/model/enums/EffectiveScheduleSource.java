package com.planloom.schedule.model.enums;



/**
 * 有效作息的来源或未安排状态。
 *
 * @author silas
 * @since 2026-11-21
 */
public enum EffectiveScheduleSource {
    /** 基础模板。 */
    BASE_TEMPLATE,
    /** 星期覆盖。 */
    WEEKDAY_OVERRIDE,
    /** 按日期的作息例外。 */
    EXCEPTION,
    /** 该业务日没有生效作息。 */
    UNCONFIGURED,
    /** 有效作息中的未安排区间。 */
    UNSCHEDULED,
    /** 该业务日包含不同时刻生效的作息。 */
    MIXED
}
