package com.planloom.stats.model.dto;

import com.planloom.stats.model.enums.StatsDimension;
import com.planloom.stats.model.enums.StatsPeriod;
import java.time.LocalDate;

/**
 * 统计周期和分类筛选。缺省锚点按与本次读取相同的业务时刻确定。
 *
 * @author silas
 * @since 2026-11-21
 */
public record StatsQueryDTO(StatsPeriod period, LocalDate anchor, StatsDimension dimension, String filter) {
}
