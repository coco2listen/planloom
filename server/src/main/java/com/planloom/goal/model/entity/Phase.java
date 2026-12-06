package com.planloom.goal.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import java.time.LocalDate;
import com.baomidou.mybatisplus.annotation.TableId;

public record Phase(
    @TableId(type = IdType.INPUT) Long id, long goalId, String name, String description, LocalDate expectedDate,
    Status status,
    int displayOrder, long createdAt, long updatedAt) {
    public Status effectiveStatus(long completed, long total) {
        return status != Status.CANCELLED && total > 0 && completed == total ? Status.COMPLETED : status;
    }

    public enum Status {
        NOT_STARTED,

        IN_PROGRESS,

        COMPLETED,

        CANCELLED;

        public boolean satisfiesPrecedence() {
            return this == COMPLETED || this == CANCELLED;
        }
    }
}
