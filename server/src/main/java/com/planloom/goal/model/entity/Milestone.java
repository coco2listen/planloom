package com.planloom.goal.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;

import java.time.LocalDate;

/**
 * 直接归属目标的里程碑。
 *
 * @author silas
 * @since 2026-11-20
 */
public record Milestone(
    @TableId(type = IdType.INPUT) long id, long goalId, Long phaseId, String name, String description,
    LocalDate expectedDate,
    Status status, Long achievedAt, long version, long createdAt, long updatedAt) {
    /**
     * 业务对象的生命周期状态。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Status {
        /** 未达成。 */
        NOT_ACHIEVED,

        /** 已暂停。 */
        PAUSED,

        /** 已达成。 */
        ACHIEVED,

        /** 已取消。 */
        CANCELLED
    }
}
