package com.planloom.settings.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.settings.model.enums.BusinessDayChangeBlockReason;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.util.List;

/**
 * 日界或业务时区变更的生效预览。
 *
 * @author silas
 * @since 2026-11-20
 */
public record BusinessDayChangePreviewVO(
    @NotNull List<@Valid AffectedScheduleExceptionVO> affectedExceptions,
    @NotNull Boolean applicable,
    @NotNull List<BusinessDayChangeBlockReason> blockingReasons,
    @NotNull @Valid BusinessDayConfigVO current,
    @Valid BusinessDayChangeDelayVO delay,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Valid LocalDate effectiveFromDate,
    @NotNull @Pattern(regexp = "^pv1:[0-9a-f]{64}$") String previewBasis,
    @NotNull @Valid ProposedBusinessDayConfigVO proposed,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Valid BusinessDayIntervalVO transitionDay) {
}
