package com.planloom.execution.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.audit.model.enums.LastChange;
import com.planloom.execution.model.enums.ExecutionStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 计划项执行层的状态、有效时长、反馈及执行时段。
 *
 * @author silas
 * @since 2026-11-20
 */
public record PlanItemExecutionVO(
    @JsonInclude(JsonInclude.Include.ALWAYS) @Min(0) Integer actualSeconds,
    @Valid DispositionVO disposition,
    @Valid LastChange dispositionChange,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Min(0) @Max(100) Integer estimatedProgress,
    @JsonInclude(JsonInclude.Include.ALWAYS) String executionPosition,
    @JsonInclude(JsonInclude.Include.ALWAYS) String issue,
    @Valid ExecutionNoteVO note,
    @NotNull List<@Valid QuickFeedbackVO> quickFeedback,
    @NotNull List<@Valid ExecutionSegmentVO> segments,
    @NotNull @Valid ExecutionStatus status,
    @JsonInclude(JsonInclude.Include.NON_NULL) Boolean timerPaused,
    @NotNull @Min(0L) Long version) {
}
