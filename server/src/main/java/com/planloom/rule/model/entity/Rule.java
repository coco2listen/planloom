package com.planloom.rule.model.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import java.time.LocalDate;

public record Rule(@TableId(type = IdType.INPUT) Long id, String body,
    @TableField(updateStrategy = FieldStrategy.ALWAYS) LocalDate dateFrom,
    @TableField(updateStrategy = FieldStrategy.ALWAYS) LocalDate dateTo, Status status,
    @TableField(updateStrategy = FieldStrategy.ALWAYS) DisabledReason disabledReason,
    @TableField(updateStrategy = FieldStrategy.NEVER) long createdAt, long updatedAt) {
    public enum Status {
        ACTIVE,
        DISABLED
    }

    public enum DisabledReason {
        USER,
        GOAL_SCOPE_EMPTIED
    }
}
