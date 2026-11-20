package com.planloom.settings.model.enums;

/**
 * 业务日期相对于当前时刻的关系。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum DayRelation {
    /** 业务时间已到达该业务日的终点或更晚。 */
    PAST,
    /** 业务时间位于该业务日的前闭后开区间内。 */
    TODAY,
    /** 业务时间早于该业务日的起点。 */
    FUTURE
}
