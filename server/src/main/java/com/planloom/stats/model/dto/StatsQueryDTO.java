package com.planloom.stats.model.dto;

import java.time.LocalDate;

/**
 * 统计周期和分类筛选。缺省锚点按与本次读取相同的业务时刻确定。
 *
 * @author silas
 * @since 2026-11-21
 */
public record StatsQueryDTO(StatsPeriod period, LocalDate anchor, StatsDimension dimension, String filter) {
    /**
     * 统计周期粒度。
     *
     * @author silas
     * @since 2026-11-21
     */
    public enum StatsPeriod {
        /** 单个业务日。 */
        DAY,
        /** 从周一开始的一周。 */
        WEEK,
        /** 自然月。 */
        MONTH
    }

    /**
     * 统计分类与筛选维度。
     *
     * @author silas
     * @since 2026-11-21
     */
    public enum StatsDimension {
        /** 按目标的历史归属。 */
        GOAL,
        /** 按记录的活动标签。 */
        ACTIVITY_TAG
    }
}
