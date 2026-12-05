package com.planloom.dayplan.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public record CreateDayPlanVO(
    @NotNull @Valid FormalPlanSummaryVO formalPlan,
    @NotNull List<@Valid DayPlanItemVO> items) {
}
