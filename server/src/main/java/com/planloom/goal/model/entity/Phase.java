package com.planloom.goal.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import java.time.LocalDate;
import com.baomidou.mybatisplus.annotation.TableId;

/**
 * 目标路线的一个阶段。
 *
 * @author silas
 * @since 2026-11-20
 */
public record Phase(
    @TableId(type = IdType.INPUT) long id, long goalId, String name, String description, LocalDate expectedDate,
    Status status,
    int displayOrder, long createdAt, long updatedAt) {
    public Status effectiveStatus(long completed, long total) {
        return status != Status.CANCELLED && total > 0 && completed == total ? Status.COMPLETED : status;
    }

    /**
     * 业务对象的生命周期状态。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Status {
        /** 未开始。 */
        NOT_STARTED,

        /** 进行中。 */
        IN_PROGRESS,

        /** 已完成。 */
        COMPLETED,

        /** 已取消。 */
        CANCELLED;

        public boolean satisfiesPrecedence() {
            return this == COMPLETED || this == CANCELLED;
        }
    }
}
