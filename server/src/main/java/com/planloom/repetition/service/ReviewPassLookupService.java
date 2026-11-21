package com.planloom.repetition.service;

import java.util.Map;
import java.util.Set;

/**
 * 向承载记录所属模块提供只读达标事实。
 *
 * @author silas
 * @since 2026-11-21
 */
public interface ReviewPassLookupService {
    /**
     * 批量核对计划项承载的有效达标。
     *
     * @param ids 正式计划项标识
     * @return 按计划项标识索引的有效达标状态
     */
    public Map<Long, CarrierPass> planItems(Set<Long> ids);

    /**
     * 批量核对计划外活动承载的有效达标。
     *
     * @param ids 活动标识
     * @return 按活动标识索引的有效达标状态
     */
    public Map<Long, CarrierPass> activities(Set<Long> ids);

    /**
     * 批量读取执行历史所需的有效达标确认时间。
     *
     * @param planItemIds 正式计划项标识
     * @param activityIds 计划外活动标识
     * @return 分别按两种承载记录标识索引的确认时间
     */
    public CarrierConfirmations confirmations(Set<Long> planItemIds, Set<Long> activityIds);

    /**
     * 计划项与计划外活动的有效达标确认时间，均为 Unix 毫秒时间戳。
     *
     * @author silas
     * @since 2026-11-21
     */
    record CarrierConfirmations(Map<Long, Long> planItems, Map<Long, Long> activities) {
    }

    /**
     * 仍有效的达标与撤销条件。
     *
     * @author silas
     * @since 2026-11-21
     */
    enum CarrierPass {
        /** 是最近一次，可撤销。 */
        CAN_UNDO,
        /** 后续已达标。 */
        LATER_PASSED,
        /** 复习序列已作废，保留原达标记录。 */
        SEQUENCE_VOIDED
    }
}
