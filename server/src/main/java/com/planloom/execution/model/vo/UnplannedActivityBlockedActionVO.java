package com.planloom.execution.model.vo;

import com.planloom.execution.model.enums.UnplannedActivityAction;
import com.planloom.execution.model.enums.UnplannedActivityBlockReason;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * 计划外活动受限的操作与原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public record UnplannedActivityBlockedActionVO(
    @NotNull @Valid UnplannedActivityAction action,
    @NotNull @Valid UnplannedActivityBlockReason reason) {
}
