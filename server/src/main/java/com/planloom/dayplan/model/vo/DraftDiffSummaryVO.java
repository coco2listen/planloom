package com.planloom.dayplan.model.vo;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record DraftDiffSummaryVO(
    @NotNull @Min(0) Integer added,
    @NotNull @Min(0) Integer fieldChanged,
    @NotNull @Min(0) Integer moved,
    @NotNull @Min(0) Integer removed) {
}
