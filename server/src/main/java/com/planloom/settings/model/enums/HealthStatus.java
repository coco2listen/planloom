package com.planloom.settings.model.enums;

/**
 * 本地服务的可用状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum HealthStatus {
    /** 数据库可用，或尚未初始化因而没有数据库需要检查。 */
    UP,
    /** 规划空间已启用，但数据库健康检查未通过。 */
    DEGRADED
}
