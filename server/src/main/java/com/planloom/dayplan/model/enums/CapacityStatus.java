package com.planloom.dayplan.model.enums;

/**
 * 可分配排程容量的配置状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum CapacityStatus {
    /**
     * 已配置作息，可计算分配容量。
     */
    CONFIGURED,
    /**
     * 尚未配置该日的有效作息。
     */
    SCHEDULE_NOT_CONFIGURED
}
