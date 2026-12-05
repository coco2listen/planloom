package com.planloom.dayplan.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;

public record PlanItemChangeVO(
    @NotNull LocalDate businessDate,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String planItemId,
    @Valid DayPlanItemVO item) {
}
