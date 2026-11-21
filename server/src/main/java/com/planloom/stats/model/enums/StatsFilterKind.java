package com.planloom.stats.model.enums;

/**
 * 统计面板明确区分全量、未归属和具体对象。
 *
 * @author silas
 * @since 2026-11-21
 */
public enum StatsFilterKind {
    /** 全量。 */
    ALL,
    /** 实际未归属目标。 */
    UNASSIGNED,
    /** 一个已有分类对象。 */
    OBJECT
}
