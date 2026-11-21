package com.planloom.dayplan.model.vo;

import com.planloom.dayplan.model.enums.SchedulingConflictType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * 排程冲突的类型、涉及计划项和可用详情。
 *
 * @author silas
 * @since 2026-11-20
 */
public record SchedulingConflictVO(
    @NotNull @Valid OffsetDateTime anchorAt,
    @Valid CapacityConflictDetailVO capacity,
    @Valid OccupationConflictDetailVO occupation,
    @NotNull @Size(min = 1) List<@Pattern(regexp = "^[0-9]{1,19}$") String> planItemIds,
    @NotNull @Valid SchedulingConflictType type,
    @Valid DependencyConflictDetailVO dependency,
    @Valid NotSchedulableConflictDetailVO notSchedulable,
    @Valid MissingBreakConflictDetailVO missingBreak) {
    public SchedulingConflictVO(OffsetDateTime anchorAt, CapacityConflictDetailVO capacity,
        OccupationConflictDetailVO occupation, List<String> planItemIds, SchedulingConflictType type) {
        this(anchorAt, capacity, occupation, planItemIds, type, null, null, null);
    }
}
