package com.planloom.dayplan.model.vo;

import jakarta.validation.constraints.NotNull;

public record PlanVersionDraftOriginVO(
    @NotNull Boolean aiGenerated,
    @NotNull Boolean webEditedBeforePublish) {
}
