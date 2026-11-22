package com.planloom.schedule.model.enums;



/**
 * 保存作息时对当前业务日剩余时间的选择。
 *
 * @author silas
 * @since 2026-11-21
 */
public enum TodayRemaining {
    /** 自保存时刻起使用新模板。 */
    USE_NEW,
    /** 当前业务日剩余时间继续使用旧作息。 */
    KEEP_OLD
}
