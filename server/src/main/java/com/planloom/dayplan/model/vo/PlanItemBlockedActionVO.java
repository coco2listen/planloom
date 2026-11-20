package com.planloom.dayplan.model.vo;

import com.planloom.dayplan.model.enums.PlanItemAction;
import com.planloom.dayplan.model.enums.PlanItemBlockReason;
import com.planloom.execution.model.enums.ExecutionFact;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 正式计划项受限的操作及相关原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public record PlanItemBlockedActionVO(
    @NotNull @Valid PlanItemAction action,
    List<ExecutionFact> facts,
    @NotNull @Valid PlanItemBlockReason reason) {
}
