package com.planloom.stats.service;

import com.planloom.stats.model.dto.StatsQueryDTO;
import com.planloom.stats.model.vo.StatsVO;

/**
 * 读取业务日期上的统计事实与派生图表值。
 *
 * @author silas
 * @since 2026-11-21
 */
public interface StatsService {
    /**
     * 按周期、维度和筛选条件聚合统计事实。
     *
     * @param query 统计周期、日期、维度与过滤条件
     * @return 同一 SQLite 读快照的统计聚合
     * @throws com.planloom.common.exception.BusinessException 锚点在未来或筛选引用无效
     */
    public StatsVO stats(StatsQueryDTO query);
}
