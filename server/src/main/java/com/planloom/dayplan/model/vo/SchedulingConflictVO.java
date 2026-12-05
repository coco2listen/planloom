package com.planloom.dayplan.model.vo;

import com.planloom.dayplan.model.enums.SchedulingConflictType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.OffsetDateTime;
import java.util.List;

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
