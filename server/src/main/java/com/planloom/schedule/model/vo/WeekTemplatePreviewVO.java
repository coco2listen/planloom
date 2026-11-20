package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;

/**
 * 周模板的生效、时段变更、预算与覆盖预览。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({
    "budgetDeltas",
    "changes",
    "coverage",
    "effectiveFromDate",
    "firstEffectiveDates",
    "previewBasis",
    "totalDeltaMinutesByWeekday"
})
public record WeekTemplatePreviewVO(
    @NotNull @Pattern(regexp = "^pv1:[0-9a-f]{64}$") String previewBasis,
    @NotNull @Valid LocalDate effectiveFromDate,
    @NotNull List<@Valid WeekdayChangeVO> changes,
    @NotNull List<@Valid WeekdayDateVO> firstEffectiveDates,
    @NotNull List<@Valid BudgetDeltaVO> budgetDeltas,
    @NotNull @Size(min = 7, max = 7) List<Integer> totalDeltaMinutesByWeekday,
    @NotNull @Valid CoverageVO coverage) {
}
