package com.planloom.dayplan.model.vo;

import com.planloom.dayplan.model.enums.PlanItemAction;
import com.planloom.dayplan.model.enums.PlanItemBlockReason;
import com.planloom.execution.model.enums.ExecutionFact;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public record PlanItemBlockedActionVO(
    @NotNull @Valid PlanItemAction action,
    List<ExecutionFact> facts,
    @NotNull @Valid PlanItemBlockReason reason) {
}
