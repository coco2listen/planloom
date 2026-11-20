package com.planloom.execution.model.vo;

import com.planloom.execution.model.enums.UnplannedActivityAction;
import com.planloom.execution.model.enums.UnplannedActivityBlockReason;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

public record UnplannedActivityBlockedActionVO(
    @NotNull @Valid UnplannedActivityAction action,
    @NotNull @Valid UnplannedActivityBlockReason reason) {
}
