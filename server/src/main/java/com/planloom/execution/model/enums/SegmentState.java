package com.planloom.execution.model.enums;

/**
 * 执行时段是否已经结束。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum SegmentState {
    /**
     * 正在计时，尚无结束时刻。
     */
    RUNNING,
    /**
     * 已有结束时刻。
     */
    ENDED
}
