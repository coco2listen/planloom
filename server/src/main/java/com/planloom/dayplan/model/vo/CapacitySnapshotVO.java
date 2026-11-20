package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.dayplan.model.enums.CapacityStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record CapacitySnapshotVO(
    @JsonInclude(JsonInclude.Include.ALWAYS) @Min(0) Integer allocatableMinutes,
    @JsonInclude(JsonInclude.Include.ALWAYS) Integer remainingMinutes,
    @NotNull @Min(0) Integer scheduledMinutes,
    @NotNull @Valid CapacityStatus status) {
}
