package com.planloom.goal.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.planloom.goal.model.enums.GoalNature;
import java.time.LocalDate;

/**
 * 已持久化的目标属性。
 *
 * @author silas
 * @since 2026-11-20
 */
public record Goal(
    @TableId(type = IdType.INPUT) long id, String name, String description, String currentLevel, String expectedOutcome,
    String completionCriteria, LocalDate deadlineDate, String resourceLimits, Priority priority, Status status,
    Long archivedAt, long version, long createdAt, long updatedAt, Long deletedAt, GoalNature nature,
    String progressNote,
    boolean recentFocus) {
    /**
     * 目标的优先级。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Priority {
        /** 高。 */
        HIGH,

        /** 中。 */
        MEDIUM,

        /** 低。 */
        LOW
    }

    /**
     * 业务对象的生命周期状态。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Status {
        /** 进行中。 */
        ACTIVE,

        /** 已暂停。 */
        PAUSED,

        /** 已完成。 */
        COMPLETED,

        /** 已取消。 */
        CANCELLED
    }
}
