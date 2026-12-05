package com.planloom.dayplan.model.vo;

import jakarta.validation.constraints.NotNull;

public record PlanItemHintsVO(
    @NotNull Boolean overPlannedDuration,
    @NotNull Boolean reachedPlannedTime) {
}
