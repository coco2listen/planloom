package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.planloom.schedule.model.enums.CoverageIssueKind;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

/**
 * 作息覆盖问题的时间范围及归属日期。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({"businessDate", "end", "kind", "start", "weekday"})
public record CoverageIssueVO(
    @NotNull @Valid CoverageIssueKind kind,
    @NotNull String start,
    @NotNull String end,
    @Min(1) @Max(7) Integer weekday,
    @Valid LocalDate businessDate) {
}
