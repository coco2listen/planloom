package com.planloom.dayplan.model.vo;

import com.planloom.common.model.enums.TimeRange;
import com.planloom.dayplan.model.enums.PlanVersionChangeKind;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

public record PlanVersionChangeVO(
    @Valid TimeRange after,
    @Valid TimeRange before,
    @NotNull Boolean inCurrentPlan,
    @NotNull @Valid PlanVersionChangeKind kind,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String planItemId,
    @NotNull String title) {
}
