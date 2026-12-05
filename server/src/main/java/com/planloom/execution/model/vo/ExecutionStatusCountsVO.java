package com.planloom.execution.model.vo;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record ExecutionStatusCountsVO(
    @NotNull @Min(0) Integer completed,
    @NotNull @Min(0) Integer inProgress,
    @NotNull @Min(0) Integer incomplete,
    @NotNull @Min(0) Integer lifeItemCount,
    @NotNull @Min(0) Integer notStarted,
    @NotNull @Min(0) Integer total) {
}
