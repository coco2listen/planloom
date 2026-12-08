package com.planloom.goal.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.planloom.goal.model.enums.GoalNature;
import java.time.LocalDate;

public record Goal(
    @TableId(type = IdType.INPUT) Long id, String name, String description, String currentLevel, String expectedOutcome,
    String completionCriteria, LocalDate deadlineDate, String resourceLimits, Priority priority, Status status,
    Long archivedAt, long createdAt, long updatedAt, GoalNature nature,
    String progressNote,
    boolean recentFocus) {
    public enum Priority {
        HIGH,
        MEDIUM,
        LOW
    }

    public enum Status {
        ACTIVE,
        PAUSED,
        COMPLETED,
        CANCELLED;

        public boolean satisfiesPrecedence() {
            return this == COMPLETED || this == CANCELLED;
        }
    }
}
