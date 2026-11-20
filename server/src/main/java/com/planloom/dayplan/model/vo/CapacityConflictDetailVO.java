package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * 容量冲突中可分配预算与已排程时长的比较。
 *
 * @author silas
 * @since 2026-11-20
 */
public record CapacityConflictDetailVO(
    @JsonInclude(JsonInclude.Include.ALWAYS) @Min(0) Integer allocatableMinutes,
    @NotNull Boolean scheduleNotConfigured,
    @NotNull @Min(0) Integer scheduledMinutes) {
}
