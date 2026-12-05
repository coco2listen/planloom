package com.planloom.execution.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.execution.model.enums.QuickFeedbackKind;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;

/**
 * 计划执行的一键反馈及提交信息。
 *
 * @author silas
 * @since 2026-11-20
 */
public record QuickFeedbackVO(
    @NotNull @Valid QuickFeedbackKind kind,
    @Pattern(regexp = "^[0-9]{1,19}$") String planItemId,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}-(TIME_SHORT|TIME_LONG|NOT_NOW)$") String quickFeedbackId,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Min(1) Integer reasonableMinutes,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Valid LocalDate reconsiderDate,
    @NotNull @Min(0L) Long version,
    @NotNull Boolean voided,
    @Pattern(regexp = "^[0-9]{1,19}$") String unplannedActivityId) {
}
